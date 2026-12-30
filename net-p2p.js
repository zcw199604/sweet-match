// 两个浏览器之间的直连（WebRTC 数据通道）。联机总是先走服务端（net-client.js），这里在后台打洞：通了多一条更近的路，
// 打不通、中途断了都只是没有这条路，调用方照旧走服务端。交换连接信息（信令）也靠服务端转：房间的 'rtc' 消息，见 server/room.js。
// 不碰 DOM，RTCPeerConnection 可以注入，所以 Node 里就能测。
//
// 由一方（driver）发起，另一方只应答，免得两边同时发起撞车。每次尝试有自己的 id，过时的信令按 id 丢掉。
const STUN = ['stun:stun.miwifi.com:3478', 'stun:stun.chat.bilibili.com:3478', 'stun:stun.cloudflare.com:3478'];   // 前两个国内近，最后一个兜底
const OPEN_TIMEOUT_MS = 12_000;    // 这么久还没通就算这次打洞失败
const RETRY_MS = [3_000, 15_000];  // 失败后隔多久再试；试完就不试了，直到对方重新上线
const STEADY_MS = 30_000;          // 通了这么久才断的，重试次数重新算
const PING_MS = 500;
const DEAD_MS = 2_000;             // 这么久没有 pong 就当断了，马上改走服务端（浏览器自己发现要慢得多）
const MAX_CHARS = 64 * 1024;

export class PeerLink {
  // signal(msg)：把信令交给服务端转给对方；onData(type, payload)：对方直接发来的；onChange(ms)：往返毫秒数，null 表示没有直连
  constructor({ signal, onData, onChange, RTC = globalThis.RTCPeerConnection }) {
    Object.assign(this, { signal, onData, onChange, RTC });
    this.ready = false;            // 自己连着服务端、对方也在线，可以交换信令
    this.driver = false;
    this.attempt = null;           // 当前这次，字段见 #begin
    this.failures = 0;
    this.retryTimer = null;
    this.rtt = null;
  }

  get open() { return this.rtt !== null; }

  update({ ready, driver }) {
    if (ready && !this.ready) {    // 刚连上，或者对方刚回来：从头再试
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.failures = 0;
    }
    Object.assign(this, { ready, driver });
    if (ready && driver && !this.attempt && !this.retryTimer && !this.failures) this.#offer();
  }

  // 直连没通返回 false，由调用方改走服务端。
  send(type, payload) {
    if (!this.open) return false;
    try { this.attempt.channel.send(JSON.stringify([type, payload])); return true; } catch { return false; }
  }

  // 断开并回到初始状态（对方走了、自己离开）。之后 update 还能再连。
  close() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.ready = false;
    this.failures = 0;
    this.#drop();
  }

  // 服务端转来的信令：{ id, sdp } 或 { id, ice }。对方发来的东西不可信，出错就当这次没连上。
  receive(message) {
    if (!this.RTC || !message || typeof message.id !== 'string') return;
    if (message.sdp?.type === 'offer') this.#begin(message.id);
    const attempt = this.attempt;
    if (attempt?.id !== message.id) return;
    // 排队处理：候选地址必须等对方的描述设好之后才能加
    attempt.queue = attempt.queue.then(async () => {
      if (this.attempt !== attempt) return;
      if (message.ice) return void await attempt.pc.addIceCandidate(message.ice).catch(() => {});   // 个别地址用不了不影响别的
      await attempt.pc.setRemoteDescription(message.sdp);
      if (message.sdp.type === 'offer') await this.#describe(attempt);
    }).catch(() => this.#fail(attempt));
  }

  #offer() {
    if (!this.RTC) return;
    const attempt = this.#begin(Math.random().toString(36).slice(2));
    if (!attempt) return;
    this.#wire(attempt, attempt.pc.createDataChannel('pao'));
    attempt.queue = this.#describe(attempt).catch(() => this.#fail(attempt));
  }

  #begin(id) {
    this.#drop();
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    let pc;
    try { pc = new this.RTC({ iceServers: [{ urls: STUN }] }); } catch { this.RTC = null; return null; }   // 浏览器禁用了 WebRTC
    const attempt = this.attempt = { id, pc, channel: null, queue: Promise.resolve(), described: false, held: [], timer: null, beat: null, openedAt: 0, pongAt: 0, beatAt: 0 };
    attempt.timer = setTimeout(() => this.#fail(attempt), OPEN_TIMEOUT_MS);
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || this.attempt !== attempt) return;
      if (attempt.described) this.signal({ id, ice: candidate });
      else attempt.held.push(candidate);       // 描述还没发出去，先攒着
    };
    pc.ondatachannel = ({ channel }) => this.#wire(attempt, channel);
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.#fail(attempt); };
    return attempt;
  }

  async #describe(attempt) {
    const { pc, id } = attempt;
    await pc.setLocalDescription();
    if (this.attempt !== attempt) return;
    this.signal({ id, sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
    attempt.described = true;
    for (const ice of attempt.held.splice(0)) this.signal({ id, ice });
  }

  #wire(attempt, channel) {
    attempt.channel = channel;
    channel.onopen = () => {
      if (this.attempt !== attempt) return;
      attempt.openedAt = attempt.pongAt = attempt.beatAt = Date.now();
      attempt.beat = setInterval(() => this.#beat(attempt), PING_MS);
      this.#ping(attempt);
    };
    channel.onclose = () => this.#fail(attempt);
    channel.onmessage = ({ data }) => {
      if (this.attempt !== attempt || typeof data !== 'string' || data.length > MAX_CHARS) return;
      let type, payload;
      try { [type, payload] = JSON.parse(data); } catch { return; }
      if (type === 'ping') { try { channel.send(JSON.stringify(['pong', payload])); } catch { /* 正在断开 */ } }
      else if (type === 'pong') this.#pong(attempt, payload);
      else this.onData(type, payload);
    };
  }

  #ping(attempt) { try { attempt.channel.send(JSON.stringify(['ping', Date.now()])); } catch { this.#fail(attempt); } }
  // 收到第一个 pong 才算通：这时来回两个方向都确认能用了。
  #pong(attempt, sentAt) {
    if (!Number.isFinite(sentAt)) return;
    clearTimeout(attempt.timer);
    attempt.pongAt = Date.now();
    this.#report(Math.max(1, Math.round(attempt.pongAt - sentAt)));
  }
  #beat(attempt) {
    const now = Date.now();
    if (now - attempt.beatAt > DEAD_MS) attempt.pongAt = now;   // 页面刚从后台恢复：回应可能还排在队里，先重新问一次
    attempt.beatAt = now;
    if (now - attempt.pongAt > DEAD_MS) return this.#fail(attempt);
    this.#ping(attempt);
  }

  #report(ms) {
    if (ms === this.rtt) return;
    this.rtt = ms;
    this.onChange(ms);
  }
  #drop() {
    const attempt = this.attempt;
    if (!attempt) return;
    this.attempt = null;                       // 先摘掉，下面关闭时触发的事件就不会再算数
    clearTimeout(attempt.timer);
    clearInterval(attempt.beat);
    attempt.pc.close();
    this.#report(null);
  }
  #fail(attempt) {
    if (this.attempt !== attempt) return;
    if (attempt.openedAt && Date.now() - attempt.openedAt >= STEADY_MS) this.failures = 0;
    this.#drop();
    const delay = RETRY_MS[this.failures];
    this.failures += 1;
    if (delay === undefined) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.ready && this.driver && !this.attempt) this.#offer();
    }, delay);
  }
}
