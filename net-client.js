// 联机的连接层：一条 WebSocket 对应一个座位。协议是 JSON 数组 [类型, 内容]，服务端见 server/room-object.js。
// 只管连上、收发、发现断线；重连、续玩、状态都在 net-session.js。
const CONSENTED = 4000;            // 主动退出；其他关闭码服务端都当掉线，座位保留 60 秒
const AWAY = 4001;
const OPEN_TIMEOUT_MS = 10_000;
const PING_MS = 10_000;            // 每隔这么久发一次心跳；到下一次还没收到任何回应就当断线（切换网络时浏览器自己往往很久才发现）

class Connection {
  constructor(socket, token) {
    this.connection = socket;
    this.reconnectionToken = token;
    this.handlers = {};
    this.leaveHandlers = [];
    this.gone = false;
    this.waiting = false;
    this.beatAt = Date.now();
    socket.addEventListener('message', ({ data }) => {
      this.waiting = false;
      if (data === 'pong') return;
      const [type, payload] = JSON.parse(data);
      this.handlers[type]?.(payload);
    });
    socket.addEventListener('close', ({ code }) => this.#drop(code));
    this.timer = setInterval(() => this.#beat(), PING_MS);
  }
  #beat() {
    const late = Date.now() - this.beatAt > 2 * PING_MS;   // 页面刚从后台恢复：回应可能还排在队里，先重新问一次
    this.beatAt = Date.now();
    if (this.waiting && !late) { this.connection.close(AWAY); return this.#drop(AWAY); }   // 断了的连接等不到 close 事件，自己先认定
    this.waiting = true;
    this.connection.send('ping');
  }
  #drop(code) {
    if (this.gone) return;
    this.gone = true;
    clearInterval(this.timer);
    for (const fn of this.leaveHandlers) fn(code);
  }

  onMessage(type, fn) { this.handlers[type] = fn; }
  onLeave(fn) { this.leaveHandlers.push(fn); }
  send(type, payload) { this.connection.send(JSON.stringify([type, payload])); }
  // consented：true 放弃座位，false 只是断开。等到真的关闭（最多一秒）。
  leave(consented) {
    if (this.gone) return Promise.resolve();
    return new Promise((resolve) => {
      this.onLeave(resolve);
      this.connection.close(consented ? CONSENTED : AWAY);
      setTimeout(() => this.#drop(AWAY), 1000);
    });
  }
}

function open(base, params) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${base}/api/room?${new URLSearchParams(params)}`);
    const abort = new AbortController(), { signal } = abort;
    const finish = (fn, value) => { clearTimeout(timer); abort.abort(); fn(value); };
    const timer = setTimeout(() => { finish(reject, new Error('timeout')); socket.close(params.op === 'resume' ? AWAY : CONSENTED); }, OPEN_TIMEOUT_MS);
    // 超时放弃时：开房、加入可能其实已经入座了，要说明是主动退出，否则会被自己占住的座位挡 60 秒
    // 第一条消息不是 joined（带着这个座位的重连凭证）就是 error（进不去的原因）
    socket.addEventListener('message', ({ data }) => {
      const [type, payload] = JSON.parse(data);
      if (type === 'joined') finish(resolve, new Connection(socket, payload.token));
      else finish(reject, new Error(payload?.message ?? '联机失败，请重试。'));
    }, { signal });
    // 握手被拒时浏览器 error、close 都会触发，有的 Node 版本只有 error
    for (const type of ['error', 'close']) socket.addEventListener(type, () => finish(reject, new Error('closed unexpectedly')), { signal });
  });
}

export class Client {
  constructor(url) { this.url = url; }
  create(game, options = {}) { return open(this.url, { op: 'create', game, options: JSON.stringify(options) }); }
  join(game, { code = '' } = {}) { return open(this.url, { op: 'join', game, code }); }
  reconnect(token) {
    const [code, secret = ''] = String(token).split('.');
    return open(this.url, { op: 'resume', code, token: secret });
  }
}
