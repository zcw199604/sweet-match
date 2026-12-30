// 联机客户端：连接、房间码、断线重连、刷新后接着玩。不碰 DOM，连接层和存储都可以注入，所以 Node 里就能测。
// 服务端见 server/（Cloudflare Durable Objects，每个房间一份权威状态），连接层是 net-client.js。
import * as netClient from './net-client.js';
import { PeerLink } from './net-p2p.js';

export const SERVER_PORT = 2567;
const STORE_KEY = 'pao-net-room';
const CONSENTED = 4000;                       // room.leave(true) 的关闭码，服务端据此判断是主动退出
const TAKEN = 4002;                           // 同一个座位在别处连上了（见 server/room-object.js）
const RETRY_MS = [500, 1000, 2000, 3000, 5000, 8000];

// 和 server/router.js 一致：6 位数字。
export const normalizeCode = (text) => String(text ?? '').replace(/\D/g, '');
export const isCode = (code) => /^\d{6}$/.test(code);

const isLocalHost = (hostname) => /^(localhost|127\.0\.0\.1|\[::1\]|\d{1,3}(\.\d{1,3}){3}|[^.]+\.local)$/.test(hostname);
const isSocketUrl = (value) => typeof value === 'string' && /^wss?:\/\/[^\s/]+/.test(value);

// 线上页面只连自己域名下的 /api/room；?net= 和本机存储的覆盖只在 localhost / 局域网地址下生效，
// 免得有人发个带 ?net= 的链接，把别人的对局引到他自己的服务器。
export function resolveServerUrl({ search = '', stored = null, hostname = '' } = {}) {
  if (!isLocalHost(hostname)) return `wss://${hostname}`;
  const fromQuery = new URLSearchParams(search).get('net');
  if (isSocketUrl(fromQuery)) return fromQuery;
  if (isSocketUrl(stored)) return stored;
  return `ws://${hostname}:${SERVER_PORT}`;
}

export const shareUrl = (origin, game, code) => `${origin}/?game=${encodeURIComponent(game)}&room=${encodeURIComponent(code)}`;

// 把连接层抛出的英文/内部错误换成玩家看得懂的话。
export function friendlyError(error) {
  const text = String(error?.message ?? error ?? '');
  if (/房间不存在/.test(text)) return '房间不存在，或者已经满员。请核对房间码。';
  if (/closed unexpectedly|timeout/.test(text)) return '连不上联机服务器，请稍后重试。';
  return text || '联机失败，请重试。';
}

const readSaved = (storage) => { try { return JSON.parse(storage?.getItem(STORE_KEY) ?? 'null'); } catch { return null; } };

// 刷新页面后，这个游戏还有一局可以接着玩吗？
export function hasResume(storage, game) {
  const saved = readSaved(storage);
  return Boolean(saved && saved.game === game && saved.token);
}

export class Session {
  // p2p：两人房可以开。先走服务端，同时在后台打洞，通了就多一条直连；怎么用见 sendNet 和 sendPeer。测试可以传 { RTC } 换掉浏览器的实现。
  constructor({ sdk = netClient, url, game, storage = null, p2p = false, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
    Object.assign(this, { sdk, url, game, storage, wait });
    this.room = null;
    this.payload = null;        // 服务端最近一次推来的 state 消息
    this.status = 'idle';       // idle | live | reconnecting | closed
    this.latency = null;        // 到服务端的往返毫秒数；没连上或还没测到是 null
    this.direct = null;         // 和对方直连的往返毫秒数；没有直连是 null
    this.snapSent = 0;          // 快照编号：换路时旧快照可能后到，按编号丢掉
    this.snapSeen = 0;
    this.closeReason = null;    // 'left' | 'lost' | 'taken'
    this.closing = false;       // 正在离开：'left' 放弃座位 | 'away' 只是断开
    this.listeners = { state: new Set(), reject: new Set(), notice: new Set(), status: new Set(), net: new Set(), latency: new Set(), direct: new Set(), peer: new Set() };
    this.link = !p2p ? null : new PeerLink({
      ...(typeof p2p === 'object' ? p2p : {}),
      signal: (message) => { if (this.status === 'live') this.room.send('rtc', message); },
      onData: (type, payload) => { if (type === 'net') this.#net(payload); else if (type === 'peer') this.#emit('peer', payload); },
      onChange: (ms) => { this.direct = ms; this.#emit('direct', ms); }
    });
  }

  on(type, fn) {
    this.listeners[type].add(fn);
    return () => this.listeners[type].delete(fn);
  }
  #emit(type, value) { for (const fn of [...this.listeners[type]]) fn(value); }
  #setStatus(status) {
    if (status === this.status) return;
    this.status = status;
    if (status !== 'live') this.#setLatency(null);
    this.#updateLink();
    this.#emit('status', status);
  }
  #setLatency(ms) { if (ms !== this.latency) { this.latency = ms; this.#emit('latency', ms); } }

  // 自己或对方暂时掉线时，已经通了的直连留着（好坏由它自己的心跳判断）；对方离开、自己离开才断。
  #updateLink() {
    if (!this.link) return;
    const peer = this.seats[1 - this.seat];
    if (this.status === 'closed' || this.closing || peer === 'empty') return this.link.close();
    this.link.update({ ready: this.status === 'live' && peer === 'online', driver: this.seat === 1 });
  }

  get state() { return this.payload; }
  get view() { return this.payload?.view ?? null; }
  get seat() { return this.payload?.seat ?? null; }
  get seats() { return this.payload?.seats ?? []; }
  get code() { return this.payload?.code ?? null; }
  get result() { return this.payload?.result ?? { over: false, winner: null }; }
  get round() { return this.payload?.round ?? 0; }
  get rematch() { return this.payload?.rematch ?? null; }   // 再来一局的提议 { seat, swap } 或 null
  get full() { return this.seats.length > 0 && !this.seats.includes('empty'); }

  async create(options = {}) {
    const client = new this.sdk.Client(this.url);
    this.#attach(await client.create(this.game, options));
  }
  async join(code) {
    const client = new this.sdk.Client(this.url);
    this.#attach(await client.join(this.game, { code: normalizeCode(code) }));
  }
  // 刷新页面后接着玩：服务端会替掉线的人留座位 60 秒。
  async resume() {
    const saved = readSaved(this.storage);
    if (!saved || saved.game !== this.game) return false;
    try {
      this.#attach(await new this.sdk.Client(this.url).reconnect(saved.token));
      return true;
    } catch {
      this.#forget();
      return false;
    }
  }

  send(action) {
    if (this.status !== 'live') return this.#emit('reject', '连接中断，正在重连……');
    this.room.send('action', action);
  }

  // 实时合作游戏（coop 房间）：游戏跑在房主的浏览器里，这里只是把包交给对方：有直连走直连，没有就由服务端转。收到的包从 'net' 事件出来。
  sendNet(message) {
    const packet = message.type === 'snapshot' ? { ...message, n: this.snapSent += 1 } : message;
    if (this.link?.send('net', packet)) return;
    if (this.status === 'live') this.room.send('net', packet);
  }
  #net(message) {
    if (message?.type === 'snapshot' && Number.isInteger(message.n)) {   // 旧版页面发来的没有编号，照收
      if (message.n <= this.snapSeen) return;
      this.snapSeen = message.n;
    }
    this.#emit('net', message);
  }

  // 只走直连、没有直连就不发的包，从对方的 'peer' 事件出来。给服务端权威的游戏提前显示画面用，不能拿来定输赢。
  sendPeer(message) { this.link?.send('peer', message); }

  // 再来一局：对局结束后一方提议、另一方同意才开始；swap=true 表示交换先后手。对方已经提议时再发同样的参数就是同意。
  proposeRematch(swap = false) {
    if (this.status !== 'live') return this.#emit('reject', '连接中断，正在重连……');
    this.room.send('rematch', { swap: Boolean(swap) });
  }
  // 取消自己的提议，或者拒绝对方的提议。
  clearRematch() {
    if (this.status === 'live') this.room.send('rematch-clear');
  }

  // 主动退出：服务端会把没打完的对局判给对方，所以要先问过玩家。
  async leave() {
    this.closing = 'left';
    this.link?.close();
    this.#forget();
    try { await this.room?.leave(true); } catch { /* 连接已经断了 */ }
    this.closeReason = 'left';
    this.#setStatus('closed');
  }
  // 只是离开这个页面（回大厅、切回本地）：断开连接但保留座位，回来还能接着玩。
  async suspend() {
    this.closing = 'away';
    this.link?.close();
    try { await this.room?.leave(false); } catch { /* 连接已经断了 */ }
    this.#setStatus('closed');
  }

  #attach(room) {
    this.room = room;
    room.onMessage('state', (payload) => { this.payload = payload; this.#save(); this.#updateLink(); this.#emit('state', payload); });
    room.onMessage('reject', (m) => this.#emit('reject', m?.message ?? '操作被拒绝'));
    room.onMessage('notice', (m) => this.#emit('notice', m?.text ?? ''));
    room.onMessage('net', (m) => this.#net(m));
    room.onMessage('rtc', (m) => { if (!this.closing) this.link?.receive(m); });
    room.onLatency = (ms) => { if (this.room === room && this.status === 'live') this.#setLatency(ms); };
    room.onLeave((code) => this.#dropped(code));
    this.#setStatus('live');
    this.#save();
    room.send('sync');   // 服务端在加入/重连时推的消息会赶在这里的 handler 注册之前，所以主动要一次
  }

  async #dropped(code) {
    if (this.closing) return;
    if (code === CONSENTED) return this.#close('left');
    if (code === TAKEN) {        // 复制标签页会带着同一份凭证。不重连（会互相顶）；记录留着，刷新这一页可以把座位拿回来
      this.closeReason = 'taken';
      return this.#setStatus('closed');
    }
    const token = this.room.reconnectionToken;
    this.#setStatus('reconnecting');
    for (const delay of RETRY_MS) {
      await this.wait(delay);
      if (this.closing) return;
      try {
        const room = await new this.sdk.Client(this.url).reconnect(token);
        if (this.closing) room.leave(this.closing === 'left');   // 等重连的时候玩家已经离开了，别把会话救活
        else this.#attach(room);
        return;
      } catch { /* 再试 */ }
    }
    this.#close('lost');
  }

  #close(reason) {
    this.#forget();
    this.closeReason = reason;
    this.#setStatus('closed');
  }
  #save() {
    try { this.storage?.setItem(STORE_KEY, JSON.stringify({ game: this.game, token: this.room?.reconnectionToken })); } catch { /* 隐私模式 */ }
  }
  #forget() {
    try { this.storage?.removeItem(STORE_KEY); } catch { /* 隐私模式 */ }
  }
}
