import { Room } from './room.js';

const SEAT_HOST = 0;
// 只转发前端联机逻辑会发的几种包；snapshot 是房主整盘状态（实测 1～3KB），32KB 已经很宽松，超了当作异常丢掉。
const TYPES = new Set(['hello', 'action', 'snapshot']);
const MAX_BYTES = 32 * 1024;
const RATE_PER_SECOND = 80, RATE_BURST = 160;

// 实时合作游戏（泡噗 2、泡噗 3、山山兔）的中继房间：游戏本体仍然跑在房主的浏览器里（和局域网版一样，房主出快照、
// 客人发操作），服务器只负责房间码、座位、断线重连，把一方的包转给另一方。所以它不认识任何游戏，也不保存游戏状态。
export class CoopRoom extends Room {
  constructor(io, saved) {
    super(io, saved);
    this.seatCount = 2;                    // 0 房主（创建者）/ 1 客人
    this.buckets = new Map();
  }

  leave(player) {
    super.leave(player);
    this.buckets.delete(player.token);
    if (player.seat === SEAT_HOST) {       // 游戏在房主那里，房主走了房间就没有意义了
      for (const other of this.players) this.io.send(other, 'net', { type: 'closed' });
      this.closed = true;
    } else this.pushAll();                 // 客人走了：房间保持开放，房主可以等下一位
  }

  message(player, type, payload) {
    if (type === 'net') this.relay(player, payload);
    else super.message(player, type);
  }

  allow({ token }) {
    const now = Date.now(), bucket = this.buckets.get(token) ?? { tokens: RATE_BURST, at: now };
    bucket.tokens = Math.min(RATE_BURST, bucket.tokens + (now - bucket.at) / 1000 * RATE_PER_SECOND);
    bucket.at = now;
    this.buckets.set(token, bucket);
    if (bucket.tokens < 1) return false;
    bucket.tokens -= 1;
    return true;
  }

  relay(player, message) {
    if (!message || typeof message !== 'object' || !TYPES.has(message.type) || !this.allow(player)) return;
    if (JSON.stringify(message).length > MAX_BYTES) return;
    const peer = this.playerAt(1 - player.seat);
    if (peer) this.io.send(peer, 'net', message);   // 对方不在线就丢掉：重连后由客户端重新要快照
  }

  stateFor({ seat }) {
    return {
      game: 'coop', code: this.code, version: 0, round: 0, rematch: null, seat, seats: this.seatStates(),
      view: null, result: { over: false, winner: null }
    };
  }
}
