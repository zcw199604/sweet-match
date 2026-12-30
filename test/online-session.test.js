import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, friendlyError, hasResume, isCode, normalizeCode, resolveServerUrl, shareUrl } from '../net-session.js';
import { ONLINE_GAMES, isOnlineGame } from '../online-games.js';
import { adapters } from '../server/adapters/index.js';

// ---- 假的 SDK：记录调用，由测试决定什么时候推消息、什么时候断线 ----
function fakeSdk({ failReconnect = 0 } = {}) {
  const log = { created: [], joined: [], reconnected: [], rooms: [] };
  let failures = failReconnect;
  class FakeRoom {
    constructor() {
      this.reconnectionToken = `tok-${log.rooms.length + 1}`;
      this.handlers = {}; this.dropHandlers = []; this.sent = []; this.leftWith = undefined;
      log.rooms.push(this);
    }
    onMessage(type, fn) { this.handlers[type] = fn; }
    onLeave(fn) { this.dropHandlers.push(fn); }
    send(type, message) { this.sent.push([type, message]); }
    async leave(consented) { this.leftWith = consented; }
    push(type, message) { this.handlers[type](message); }
    drop(code = 1006) { this.dropHandlers.forEach((fn) => fn(code)); }
  }
  class Client {
    constructor(url) { this.url = url; }
    async create(game, options) { log.created.push({ url: this.url, game, options }); return new FakeRoom(); }
    async join(game, options) { log.joined.push({ game, options }); return new FakeRoom(); }
    async reconnect(token) {
      log.reconnected.push(token);
      if (failures > 0) { failures -= 1; throw new Error('no'); }
      return new FakeRoom();
    }
  }
  return { sdk: { Client }, log };
}
const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
const make = (extra = {}, sdkOptions) => {
  const { sdk, log } = fakeSdk(sdkOptions);
  const storage = memory();
  const session = new Session({ sdk, url: 'ws://x', game: 'gomoku', storage, wait: async () => {}, ...extra });
  return { session, log, storage };
};
const statePayload = (extra = {}) => ({ game: 'gomoku', code: '123456', version: 0, seat: 0, seats: ['online', 'empty'], view: { turn: 1 }, result: { over: false, winner: null }, ...extra });

test('resolveServerUrl: 线上页面只连自己的域名；本机/局域网可以用 ?net= 或本机存储覆盖', () => {
  assert.equal(resolveServerUrl({ hostname: 'game.zcw.work' }), 'wss://game.zcw.work');
  assert.equal(resolveServerUrl({ hostname: 'game.zcw.work', search: '?net=wss://evil.example' }), 'wss://game.zcw.work', '线上页面不接受 ?net=');
  assert.equal(resolveServerUrl({ hostname: 'game.zcw.work', stored: 'wss://evil.example' }), 'wss://game.zcw.work');
  assert.equal(resolveServerUrl({ hostname: 'localhost' }), 'ws://localhost:2567');
  assert.equal(resolveServerUrl({ hostname: '192.168.1.8' }), 'ws://192.168.1.8:2567');
  assert.equal(resolveServerUrl({ hostname: '127.0.0.1', search: '?net=ws://127.0.0.1:3001' }), 'ws://127.0.0.1:3001');
  assert.equal(resolveServerUrl({ hostname: 'localhost', stored: 'wss://game.zcw.work' }), 'wss://game.zcw.work');
  assert.equal(resolveServerUrl({ hostname: 'localhost', search: '?net=javascript:alert(1)' }), 'ws://localhost:2567', '只认 ws/wss');
});

test('房间码：去掉空格和分隔符，只接受 6 位数字', () => {
  assert.equal(normalizeCode(' 123-456 '), '123456');
  assert.equal(normalizeCode(null), '');
  assert.equal(isCode('123456'), true);
  assert.equal(isCode('012345'), true);
  for (const bad of ['12345', '1234567', 'ABCDEF', '12345A', '']) assert.equal(isCode(bad), false, bad);
  assert.equal(shareUrl('https://game.zcw.work', 'xiangqi', '123456'), 'https://game.zcw.work/?game=xiangqi&room=123456');
});

test('ONLINE_GAMES：每个游戏都有座位称呼和挂载入口；选项有默认值', () => {
  assert.deepEqual(Object.keys(ONLINE_GAMES).sort(), ['aeroplane', 'doudizhu', 'draughts', 'g2048', 'gomoku', 'jungle', 'junqi', 'minesweeper', 'reversi', 'wallshot', 'xiangqi']);
  assert.deepEqual(Object.keys(ONLINE_GAMES).sort(), Object.keys(adapters).sort(), '客户端登记表和服务端适配器要一一对应');
  for (const [id, cfg] of Object.entries(ONLINE_GAMES)) {
    assert.equal(cfg.seats.length, adapters[id].seats, `${id} 的座位称呼数要和服务端最大座位数一致`);
    assert.equal(typeof cfg.load, 'function', id);
    assert.equal(typeof cfg.mount, 'string', id);
    for (const option of cfg.options ?? []) assert.ok(option.choices.some(([value]) => value === option.fallback), `${id}.${option.key} 的默认值要在选项里`);
  }
  assert.equal(isOnlineGame('gomoku'), true);
  assert.equal(isOnlineGame('toString'), false, '不能被原型链上的名字蒙混');
  assert.equal(isOnlineGame('pop2'), false);
});

test('选项的每个取值都会被服务端接受：座位数在登记的称呼数以内，多人局的选项能决定座位数', () => {
  for (const [id, cfg] of Object.entries(ONLINE_GAMES)) {
    for (const option of cfg.options ?? []) for (const [value] of option.choices) {
      const adapter = adapters[id], seats = adapter.seatCount?.({ [option.key]: value }) ?? adapter.seats;
      assert.ok(seats >= 2 && seats <= cfg.seats.length, `${id}.${option.key}=${value} → ${seats} 座`);
      assert.doesNotThrow(() => adapter.init({ [option.key]: value, seed: 1 }));
    }
  }
});

test('create：带上选项，注册完 handler 就发 sync，状态推进到 getter', async () => {
  const { session, log } = make();
  const events = [];
  session.on('state', (p) => events.push(p.version));
  await session.create({ target: 512 });
  assert.equal(log.created[0].game, 'gomoku');
  assert.deepEqual(log.created[0].options, { target: 512 });
  const room = log.rooms[0];
  assert.deepEqual(room.sent, [['sync', undefined]]);
  assert.equal(session.status, 'live');
  assert.equal(session.state, null, '服务端还没推状态之前没有状态');
  room.push('state', statePayload());
  room.push('state', statePayload({ version: 1, seats: ['online', 'online'] }));
  assert.deepEqual(events, [0, 1]);
  assert.deepEqual([session.seat, session.code, session.full, session.view], [0, '123456', true, { turn: 1 }]);
});

test('sendNet / net：实时合作房间的包原样发出、原样收到；重连期间发不出去也不报错', async () => {
  const { session, log } = make({ wait: () => new Promise(() => {}) });
  const got = [];
  session.on('net', (m) => got.push(m));
  await session.create();
  const room = log.rooms[0];
  session.sendNet({ type: 'hello' });
  assert.deepEqual(room.sent.at(-1), ['net', { type: 'hello' }]);
  room.push('net', { type: 'snapshot', state: { mode: 'pop2' } });
  assert.deepEqual(got, [{ type: 'snapshot', state: { mode: 'pop2' } }]);
  room.drop();
  session.sendNet({ type: 'hello' });
  assert.equal(room.sent.filter(([type]) => type === 'net').length, 1, '断线期间没有发出去');
});

test('join：房间码规整后再发', async () => {
  const { session, log } = make();
  await session.join(' 123 456 ');
  assert.deepEqual(log.joined[0], { game: 'gomoku', options: { code: '123456' } });
});

test('send：连通时发 action；断线重连期间告诉玩家而不是悄悄吞掉', async () => {
  const { session, log } = make({ wait: () => new Promise(() => {}) });   // 重连等待永不结束，停在 reconnecting
  const rejects = [];
  session.on('reject', (m) => rejects.push(m));
  await session.create();
  session.send({ to: 5 });
  assert.deepEqual(log.rooms[0].sent.at(-1), ['action', { to: 5 }]);
  log.rooms[0].drop();
  assert.equal(session.status, 'reconnecting');
  session.send({ to: 6 });
  assert.equal(log.rooms[0].sent.length, 2, '没有再发出去');
  assert.match(rejects[0], /重连/);
});

test('服务端的 reject 原样转给界面', async () => {
  const { session, log } = make();
  const rejects = [];
  session.on('reject', (m) => rejects.push(m));
  await session.create();
  log.rooms[0].push('reject', { message: '还没轮到你' });
  assert.deepEqual(rejects, ['还没轮到你']);
});

test('掉线后自动重连：用原来的令牌，换新的连接，重新 sync，之后的状态照常到', async () => {
  const { session, log } = make({}, { failReconnect: 2 });
  const states = [];
  const statuses = [];
  session.on('state', (p) => states.push(p.version));
  session.on('status', (s) => statuses.push(s));
  await session.create();
  log.rooms[0].push('state', statePayload());
  log.rooms[0].drop(1006);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(log.reconnected, ['tok-1', 'tok-1', 'tok-1'], '前两次失败，第三次成功，都用掉线那个连接的令牌');
  assert.deepEqual(statuses, ['live', 'reconnecting', 'live']);
  const fresh = log.rooms[1];
  assert.deepEqual(fresh.sent, [['sync', undefined]]);
  fresh.push('state', statePayload({ version: 4 }));
  assert.deepEqual(states, [0, 4]);
  fresh.drop(1006);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(log.reconnected.at(-1), 'tok-2', '第二次掉线用的是新连接的令牌');
});

test('latency：转自连接层，掉线就清空，重连后以新连接为准', async () => {
  const { session, log } = make(), seen = [];
  session.on('latency', (ms) => seen.push(ms));
  await session.create();
  assert.equal(session.latency, null);
  const old = log.rooms[0];
  old.onLatency(40); old.onLatency(40); old.onLatency(55);
  assert.deepEqual(seen, [40, 55]);
  old.drop();
  assert.equal(session.latency, null);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(session.status, 'live');
  old.onLatency(999);
  log.rooms[1].onLatency(60);
  assert.deepEqual(seen, [40, 55, null, 60]);
});

test('重连一直失败 → 关闭，原因是 lost，并清掉本机记录', async () => {
  const { session, log, storage } = make({}, { failReconnect: 99 });
  await session.create();
  assert.ok(storage.m.size === 1);
  log.rooms[0].drop(1006);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(log.reconnected.length, 6);
  assert.deepEqual([session.status, session.closeReason], ['closed', 'lost']);
  assert.equal(storage.m.size, 0);
});

test('服务端以「主动退出」关闭码断开 → 直接关闭，不重连', async () => {
  const { session, log } = make();
  await session.create();
  log.rooms[0].drop(4000);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(log.reconnected.length, 0);
  assert.deepEqual([session.status, session.closeReason], ['closed', 'left']);
});

test('同一局在另一个标签页打开（4002）→ 这边停下不重连，记录留着（刷新可以拿回座位）', async () => {
  const { session, log, storage } = make();
  await session.create();
  log.rooms[0].drop(4002);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(log.reconnected.length, 0);
  assert.deepEqual([session.status, session.closeReason], ['closed', 'taken']);
  assert.equal(storage.m.size, 1);
});

test('leave：以主动退出离开，清掉记录，之后即使收到断线通知也不重连', async () => {
  const { session, log, storage } = make();
  await session.create();
  await session.leave();
  assert.equal(log.rooms[0].leftWith, true);
  assert.equal(storage.m.size, 0);
  log.rooms[0].drop(1000);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(log.reconnected.length, 0);
  assert.deepEqual([session.status, session.closeReason], ['closed', 'left']);
});

test('suspend + resume：离开页面不放弃座位，回来用令牌接着玩；别的游戏的记录不会被误用', async () => {
  const first = make();
  await first.session.create();
  first.log.rooms[0].push('state', statePayload());
  await first.session.suspend();
  assert.equal(first.log.rooms[0].leftWith, false);
  assert.equal(hasResume(first.storage, 'gomoku'), true);
  assert.equal(hasResume(first.storage, 'xiangqi'), false);

  const { sdk, log } = fakeSdk();
  const back = new Session({ sdk, url: 'ws://x', game: 'gomoku', storage: first.storage, wait: async () => {} });
  assert.equal(await back.resume(), true);
  assert.deepEqual(log.reconnected, ['tok-1']);
  assert.equal(back.status, 'live');

  const other = new Session({ sdk, url: 'ws://x', game: 'xiangqi', storage: first.storage, wait: async () => {} });
  assert.equal(await other.resume(), false);
  assert.equal(log.reconnected.length, 1, '别的游戏根本不会去重连');
});

test('resume：座位已经没了（服务端拒绝）→ 返回 false，并清掉记录', async () => {
  const storage = memory();
  storage.setItem('pao-net-room', JSON.stringify({ game: 'gomoku', token: 'old' }));
  const { sdk } = fakeSdk({ failReconnect: 1 });
  const session = new Session({ sdk, url: 'ws://x', game: 'gomoku', storage, wait: async () => {} });
  assert.equal(await session.resume(), false);
  assert.equal(storage.m.size, 0);
  assert.equal(await session.resume(), false, '没有记录时也是 false');
});

test('存储坏了（隐私模式、被禁用）也不影响联机', async () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const { sdk } = fakeSdk();
  const session = new Session({ sdk, url: 'ws://x', game: 'gomoku', storage: broken, wait: async () => {} });
  await session.create();
  assert.equal(session.status, 'live');
  assert.equal(await session.resume(), false);
  assert.equal(hasResume(broken, 'gomoku'), false);
  await session.leave();
});

test('friendlyError：常见失败换成人话', () => {
  assert.match(friendlyError(new Error('房间不存在，或者已经满员。')), /核对房间码/);
  assert.match(friendlyError(new Error('timeout')), /连不上/);
  assert.match(friendlyError(new Error('closed unexpectedly')), /连不上/);
  assert.equal(friendlyError(new Error('别的错误')), '别的错误');
  assert.match(friendlyError(undefined), /联机失败/);
});

test('再来一局：提议/取消按协议发给服务端；round、rematch 取自最近一次状态；notice 事件转给界面', async () => {
  const { session, log } = make();
  const notices = [];
  session.on('notice', (text) => notices.push(text));
  await session.create();
  const room = log.rooms[0];
  assert.deepEqual([session.round, session.rematch], [0, null], '还没有状态时的默认值');

  room.push('state', statePayload({ round: 2, rematch: { seat: 1, swap: true } }));
  assert.deepEqual([session.round, session.rematch], [2, { seat: 1, swap: true }]);

  session.proposeRematch(true);
  session.proposeRematch();                // 不传参数 = 原座位
  session.proposeRematch('yes');           // 真值都按「换边」发出；服务端只认严格的 true
  session.clearRematch();
  assert.deepEqual(room.sent.slice(1), [
    ['rematch', { swap: true }], ['rematch', { swap: false }], ['rematch', { swap: true }], ['rematch-clear', undefined]
  ]);

  room.push('notice', { text: '对手拒绝了再来一局' });
  assert.deepEqual(notices, ['对手拒绝了再来一局']);
});

test('再来一局：连接中断时不会悄悄丢，而是告诉玩家', async () => {
  const { session, log } = make({ wait: () => new Promise(() => {}) });
  const rejects = [];
  session.on('reject', (m) => rejects.push(m));
  await session.create();
  log.rooms[0].drop();
  session.proposeRematch(false);
  session.clearRematch();                  // 取消是尽力而为，断线时静默即可
  assert.equal(log.rooms[0].sent.length, 1, '只有最初的 sync');
  assert.match(rejects[0], /重连/);
  assert.equal(rejects.length, 1);
});

test('重连请求还没回来时玩家离开：不把会话救活，新连接按离开的方式关掉', async () => {
  for (const [how, consented] of [['leave', true], ['suspend', false]]) {
    const { session, log, storage } = make();
    const statuses = [];
    session.on('status', (s) => statuses.push(s));
    await session.create();
    let arrive;
    const reconnect = session.sdk.Client.prototype.reconnect;
    session.sdk.Client.prototype.reconnect = async function (token) { await new Promise((r) => { arrive = r; }); return reconnect.call(this, token); };
    log.rooms[0].drop(1006);
    await new Promise((r) => setTimeout(r, 5));
    await session[how]();
    arrive();
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(statuses, ['live', 'reconnecting', 'closed'], how);
    assert.equal(log.rooms[1].leftWith, consented, how);
    assert.equal(storage.m.size, consented ? 0 : 1, how);
  }
});
