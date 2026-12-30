import test from 'node:test';
import assert from 'node:assert/strict';
import { PeerLink } from '../net-p2p.js';
import { Session } from '../net-session.js';

// 假的 WebRTC：answer 设好后两条数据通道接通。net.blocked 模拟打不通，net.cut 模拟通了以后网络断掉（没有任何关闭事件）。
function fakeNet() {
  const net = { blocked: false, cut: false, peers: [] };
  class Channel {
    constructor() { this.open = false; this.other = null; }
    send(data) {
      if (!this.open) throw new Error('not open');
      if (!net.cut) queueMicrotask(() => { if (this.other?.open) this.other.onmessage?.({ data }); });
    }
    close() { if (!this.open) return; this.open = false; if (!net.cut) queueMicrotask(() => { this.other?.close(); this.other?.onclose?.(); }); }
  }
  net.RTC = class {
    constructor() { this.n = net.peers.push(this) - 1; this.iceSeen = []; this.closed = false; }
    createDataChannel() { return (this.channel = new Channel()); }
    async setLocalDescription() {
      this.localDescription = { type: this.remote ? 'answer' : 'offer', sdp: String(this.n) };
      this.onicecandidate?.({ candidate: { candidate: `c${this.n}` } });      // 描述还没交出去就冒出来的候选
      this.onicecandidate?.({ candidate: null });
    }
    async setRemoteDescription({ type, sdp }) {
      this.remote = net.peers[Number(sdp)];
      if (type !== 'answer' || net.blocked) return;
      const mine = this.channel, theirs = this.remote.channel = new Channel();
      Object.assign(mine, { other: theirs, open: true }); Object.assign(theirs, { other: mine, open: true });
      this.remote.ondatachannel({ channel: theirs });
      queueMicrotask(() => { mine.onopen(); theirs.onopen(); });
    }
    async addIceCandidate(ice) { assert.ok(this.remote, '候选地址要在对方描述之后加'); this.iceSeen.push(ice.candidate); }
    close() { this.closed = true; this.channel?.close(); }
  };
  return net;
}
const settle = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };
function pair(t, net = fakeNet()) {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
  const sides = [0, 1].map(() => ({ got: [], changes: [] }));
  sides.forEach((side, i) => {
    side.link = new PeerLink({
      RTC: net.RTC, signal: (m) => queueMicrotask(() => sides[1 - i].link.receive(JSON.parse(JSON.stringify(m)))),
      onData: (type, payload) => side.got.push([type, payload]), onChange: (ms) => side.changes.push(ms)
    });
  });
  const [host, guest] = sides;
  const tick = async (ms) => { for (let left = ms; left > 0; left -= 250) { t.mock.timers.tick(Math.min(250, left)); await settle(); } };
  const start = async () => { host.link.update({ ready: true, driver: false }); guest.link.update({ ready: true, driver: true }); await settle(); };
  return { net, host, guest, tick, start };
}

test('直连：由 driver 发起，通了两边都能收发；候选地址都在描述之后送到', async (t) => {
  const { net, host, guest, start } = pair(t);
  assert.equal(guest.link.send('net', 1), false, '还没通就让调用方走服务端');
  await start();
  assert.equal(net.peers.length, 2);
  assert.deepEqual([host.link.open, guest.link.open], [true, true]);
  assert.deepEqual(net.peers.map((p) => p.iceSeen), [['c1'], ['c0']]);
  assert.equal(host.link.send('net', { a: 1 }), true);
  guest.link.send('peer', 2);
  await settle();
  assert.deepEqual([guest.got, host.got], [[['net', { a: 1 }]], [['peer', 2]]]);
});

test('直连：打不通就按间隔再试两次，然后停；对方重新上线才再试', async (t) => {
  const { net, guest, tick, start } = pair(t);
  net.blocked = true;
  await start();
  await tick(12_000 + 3_000 + 12_000 + 15_000 + 12_000);
  const tried = net.peers.length;
  assert.equal(tried, 6, '三次，每次两边各一个');
  await tick(120_000);
  assert.equal(net.peers.length, tried);
  assert.deepEqual(guest.changes, [], '从来没通过，界面上不该有动静');
  assert.ok(net.peers.every((p) => p.closed));
  net.blocked = false;
  guest.link.update({ ready: false, driver: true });
  guest.link.update({ ready: true, driver: true });
  await settle();
  assert.equal(guest.link.open, true);
});

test('直连：中途断网（没有关闭事件）约两秒内两边都改走服务端，恢复后自己连回来', async (t) => {
  const { net, host, guest, tick, start } = pair(t);
  await start();
  await tick(5_000);
  assert.equal(guest.link.open, true);
  net.cut = true;
  await tick(3_000);
  assert.deepEqual([host.link.open, guest.link.open], [false, false]);
  assert.deepEqual([host.changes.at(-1), guest.changes.at(-1)], [null, null]);
  net.cut = false;
  await tick(4_000);
  assert.deepEqual([host.link.open, guest.link.open], [true, true]);
});

test('直连：一边关掉，另一边马上知道；乱来的信令和数据不影响', async (t) => {
  const { net, host, guest, start } = pair(t);
  await start();
  for (const bad of [null, 1, {}, { id: 'x', ice: {} }, { id: 'x', sdp: { type: 'answer', sdp: '0' } }]) host.link.receive(bad);
  for (const bad of ['{', 'null', '1', '[]']) net.peers[0].channel.send(bad);
  await settle();
  assert.equal(host.link.open, true);
  guest.link.close();
  await settle();
  assert.equal(host.link.open, false);
});

test('直连：浏览器没有 WebRTC 就当没这回事', () => {
  const link = new PeerLink({ RTC: undefined, signal: () => assert.fail('不该发信令'), onData() {}, onChange() {} });
  link.RTC = undefined;
  link.update({ ready: true, driver: true });
  link.receive({ id: 'a', sdp: { type: 'offer', sdp: '0' } });
  assert.equal(link.send('net', {}), false);
  link.close();
});

// ---- 接到 Session 上 ----
function sessions(net) {
  const rooms = [];
  const make = (seat) => {
    const room = { handlers: {}, sent: [], onMessage(type, fn) { this.handlers[type] = fn; }, onLeave() {}, async leave() {} };
    room.send = (type, message) => { room.sent.push([type, message]); if (type === 'rtc') queueMicrotask(() => rooms[1 - seat].handlers.rtc(JSON.parse(JSON.stringify(message)))); };
    rooms[seat] = room;
    const session = new Session({ sdk: { Client: class { async create() { return room; } } }, url: 'ws://x', game: 'coop', p2p: { RTC: net.RTC } });
    session.seen = [];
    session.on('net', (m) => session.seen.push(m));
    return session;
  };
  const host = make(0), guest = make(1);
  const seats = (...value) => rooms.forEach((room, seat) => room.handlers.state({ code: '123456', seat, seats: value }));
  return { host, guest, rooms, seats, relayed: (seat) => rooms[seat].sent.filter(([type]) => type === 'net').map(([, m]) => m) };
}

test('Session：对方在线才打洞；通了 sendNet 改走直连，断了回到服务端', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
  const net = fakeNet(), { host, guest, seats, relayed } = sessions(net);
  await host.create(); await guest.create();
  seats('offline', 'online'); await settle();
  assert.equal(net.peers.length, 0);
  host.sendNet({ type: 'snapshot', state: 1 });
  assert.deepEqual(relayed(0), [{ type: 'snapshot', state: 1, n: 1 }]);
  seats('online', 'online'); await settle();
  assert.equal(guest.direct, 1);
  host.sendNet({ type: 'snapshot', state: 2 }); await settle();
  assert.equal(relayed(0).length, 1, '直连通了就不再经过服务端');
  assert.deepEqual(guest.seen, [{ type: 'snapshot', state: 2, n: 2 }]);
  await guest.leave(); await settle();
  assert.equal(host.direct, null);
  host.sendNet({ type: 'snapshot', state: 3 });
  assert.equal(relayed(0).at(-1).n, 3);
});

test('Session：换路时后到的旧快照丢掉；没有编号的（旧页面）照收；动作不受影响', async () => {
  const { guest, rooms } = sessions(fakeNet());
  await guest.create();
  const push = rooms[1].handlers.net;
  for (const m of [{ type: 'snapshot', n: 5 }, { type: 'snapshot', n: 4 }, { type: 'snapshot' }, { type: 'action' }, { type: 'snapshot', n: 6 }]) push(m);
  assert.deepEqual(guest.seen.map((m) => m.n ?? m.type), [5, 'snapshot', 'action', 6]);
});
