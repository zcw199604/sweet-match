import { DurableObject } from 'cloudflare:workers';
import { adapters } from './adapters/index.js';
import { ArcadeRoom } from './arcade-room.js';
import { CoopRoom } from './coop-room.js';

const LEFT = 4000;                 // 主动退出（客户端 leave(true)），或者房间关闭；客户端收到它不会重连
const LOST = 4001;                 // 连接已失效，客户端可以重连
const TAKEN = 4002;                // 同一个座位在别处（比如复制出来的标签页）连上了；客户端收到它不能重连，否则两边会互相顶
const REFUSED = 4003;              // 进不去房间
const MAX_MESSAGE = 64 * 1024;
const SAVE_DELAY_MS = 1000;        // 瞄准、移动这类包一秒十几个，合并着存，不每条都写一行
const SWEEP_MS = 30_000;           // 多久检查一次「看着在线、其实已经断了」的连接
const STALE_MS = 90_000;           // 这么久没有心跳就当断线；页面在后台时浏览器会把定时器压到一分钟一次，所以不能更短

// 测试里用环境变量把时间调短
const setting = (value, fallback) => Number(value ?? fallback);
const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
const hasGame = (game) => game === 'coop' || Object.hasOwn(adapters, game);
function parse(text) { try { return JSON.parse(text); } catch { return null; } }

// 一个房间 = 一个 Durable Object，用房间码寻址（见 router.js）。这里只管连接、存盘和定时，玩法都在 ArcadeRoom / CoopRoom 里。
// 没有消息时对象会休眠：WebSocket 不断，内存清空，下次有消息再从存储恢复。所以座位和对局都要存盘，
// 连接属于谁记在 WebSocket 的 attachment 里（{ token, at }；null 表示这条连接已经作废）。
export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.grace = setting(env.RECONNECT_MS, 60_000);   // 掉线后座位保留多久
    this.sweep = setting(env.SWEEP_MS, SWEEP_MS);
    this.stale = setting(env.STALE_MS, STALE_MS);
    this.saveTimer = null;
    this.room = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));   // 心跳由运行时代答，不会唤醒对象
    const saved = ctx.storage.kv.get('room');
    if (!saved) return;
    this.room = this.build(saved);
    // 对象被强制重启过（比如部署新版本）时，连接已经没了但座位还记着在线：从现在起算掉线。
    const lost = this.room.players.filter((p) => p.offlineAt === null && !this.socketOf(p));
    for (const player of lost) this.room.drop(player, Date.now());
    if (lost.length) this.settle();
    this.room.resume();
  }

  build(saved) {
    const io = {
      send: (player, type, payload) => {
        try { this.socketOf(player)?.send(JSON.stringify([type, payload])); } catch { /* 正在断开，等 close 事件处理 */ }
      },
      save: () => { this.saveTimer ??= setTimeout(() => this.saveNow(), SAVE_DELAY_MS); }
    };
    return saved.game === 'coop' ? new CoopRoom(io, saved) : new ArcadeRoom(io, saved);
  }

  socketOf({ token }) {
    return this.ctx.getWebSockets().find((ws) => ws.deserializeAttachment()?.token === token);
  }
  // 这条连接作废：之后它的消息和关闭事件都不再算数。
  retire(ws, code) {
    ws.serializeAttachment(null);
    try { ws.close(code); } catch { /* 已经关了 */ }
  }

  async fetch(request) {
    const query = new URL(request.url).searchParams, op = query.get('op');
    if (op === 'create' && this.room) return new Response(null, { status: 409 });   // 房间码撞了，router 换一个再来
    const { 0: client, 1: server } = new WebSocketPair();
    const response = new Response(null, { status: 101, webSocket: client });
    const refuse = (message) => {
      // 升级失败时浏览器看不到原因，所以先接上、说明原因再关
      server.accept();
      server.send(JSON.stringify(['error', { message }]));
      server.close(REFUSED);
      return response;
    };

    if (op === 'resume') {
      const player = this.room?.players.find((p) => p.token === query.get('token'));
      if (!player) return refuse('座位已经没有了');
      const old = this.socketOf(player);
      if (old) this.retire(old, TAKEN);
      this.accept(server, player);
      this.room.back(player);
    } else {
      const game = query.get('game') ?? '';
      if (op === 'create') {
        if (!hasGame(game)) return refuse('没有这个游戏');
        const options = parse(query.get('options'));
        this.room = this.build({ code: query.get('code'), game, options: options && typeof options === 'object' && !Array.isArray(options) ? options : {} });
      } else if (this.room?.game !== game || !this.room.canJoin) return refuse('房间不存在，或者已经满员。请核对房间码。');
      this.accept(server, this.room.join(newToken()));
      this.room.joined();
    }
    this.settle();
    return response;
  }

  accept(ws, player) {
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ token: player.token, at: Date.now() });
    ws.send(JSON.stringify(['joined', { token: `${this.room.code}.${player.token}` }]));
  }

  webSocketMessage(ws, raw) {
    const player = this.playerOf(ws);
    if (!player || typeof raw !== 'string' || raw.length > MAX_MESSAGE) return;
    const message = parse(raw);
    if (Array.isArray(message)) this.room.message(player, message[0], message[1]);
  }
  webSocketClose(ws, code) { this.gone(ws, code); }
  webSocketError(ws) { this.gone(ws, LOST); }

  playerOf(ws) {
    const token = ws.deserializeAttachment()?.token;
    return token && this.room?.players.find((p) => p.token === token);
  }
  gone(ws, code) {
    const player = this.playerOf(ws);
    if (!player) return;
    this.retire(ws, code === LEFT ? LEFT : LOST);
    if (code === LEFT) this.room.leave(player);
    else this.room.drop(player, Date.now());
    this.settle();
  }

  // 定时检查：掉线超时的按离开处理，长时间没有心跳的连接按掉线处理。
  alarm() {
    if (!this.room) return;
    const now = Date.now();
    for (const player of [...this.room.players]) {
      if (player.offlineAt !== null) {
        if (now - player.offlineAt >= this.grace) this.room.leave(player);
        continue;
      }
      const ws = this.socketOf(player);
      const seen = ws ? Math.max(ws.deserializeAttachment().at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0) : 0;
      if (now - seen < this.stale) continue;
      if (ws) this.retire(ws, LOST);
      this.room.drop(player, now);
    }
    this.settle();
  }

  // 座位有变化之后：没人了就销毁，否则立刻存盘并排下一次检查。
  settle() {
    if (this.room.closed || !this.room.players.length) return this.destroy();
    this.saveNow();
    const due = this.room.players.map((p) => (p.offlineAt === null ? Date.now() + this.sweep : p.offlineAt + this.grace));
    this.ctx.storage.setAlarm(Math.min(...due));
  }
  saveNow() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.room) this.ctx.storage.kv.put('room', this.room.toJSON());
  }
  destroy() {
    clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.room.dispose();
    this.room = null;
    for (const ws of this.ctx.getWebSockets()) if (ws.deserializeAttachment()) this.retire(ws, LEFT);
    this.ctx.storage.deleteAll();   // 连同 alarm 一起清掉，对象不再占存储，房间码可以重新用
  }
}
