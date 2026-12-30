import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '../../net-client.js';
import { pair, play, startServer, until, wait, watch } from './helpers.js';

test('服务重启（部署新版本）：对局、座位、房间码都还在，两人重连后接着下', async (t) => {
  const persist = await mkdtemp(join(tmpdir(), 'rooms-'));
  t.after(() => rm(persist, { recursive: true, force: true }));
  const first = await startServer(t, { persist });
  const { a, b, seenA, code } = await pair(first.url, 'gomoku');
  await play(seenA, [[a, { to: 112 }], [b, { to: 113 }]]);
  await wait(1300);                                           // 落子合并存盘，最多晚一秒
  await first.stop();

  const second = await startServer(t, { persist });
  const a2 = await new Client(second.url).reconnect(a.reconnectionToken), seenA2 = watch(a2);
  await until(() => seenA2.state, { what: 'A 回来' });
  assert.deepEqual([seenA2.state.code, seenA2.state.version, seenA2.state.seat], [code, 2, 0]);
  assert.equal(seenA2.state.seats[1], 'offline', '没回来的人显示离线，而不是还在线');
  const b2 = await new Client(second.url).reconnect(b.reconnectionToken), seenB2 = watch(b2);
  await until(() => seenB2.state && seenA2.state.seats.join() === 'online,online', { what: '双方都回来' });
  await play(seenA2, [[a2, { to: 97 }]]);
  await until(() => seenB2.state.view.board[97]?.side === 1, { what: 'B 看到新的一步' });
});

test('掉线超时没回来：判对方获胜，座位收回，凭证失效', async (t) => {
  const { url } = await startServer(t, { vars: { RECONNECT_MS: '300' } });
  const { a, seenB } = await pair(url, 'gomoku');
  a.connection.close(4001);
  await until(() => seenB.state.seats[0] === 'offline', { what: '先显示离线' });
  assert.equal(seenB.state.result.over, false);
  await until(() => seenB.state.result.reason === 'forfeit', { what: '超时判负' });
  assert.deepEqual([seenB.state.result.winner, seenB.state.seats[0]], [1, 'empty']);
  await assert.rejects(new Client(url).reconnect(a.reconnectionToken), /座位/);
});

test('人都走光后房间销毁：房间码作废，凭证也回不来', async (t) => {
  const { url } = await startServer(t);
  const { a, b, code } = await pair(url, 'gomoku');
  await a.leave(true);
  await b.leave(true);
  await assert.rejects(new Client(url).reconnect(b.reconnectionToken));
  await assert.rejects(new Client(url).join('gomoku', { code }), /房间不存在/);
});

test('旧连接还没断就用凭证重连（手机切换网络）：新连接顶替旧的，对方不会看到离线，旧连接也动不了棋', async (t) => {
  const { url } = await startServer(t);
  const { a, seenA, seenB } = await pair(url, 'gomoku');
  const seats = [], codes = [];
  a.onLeave((code) => codes.push(code));
  const a2 = await new Client(url).reconnect(a.reconnectionToken), seenA2 = watch(a2);
  seats.push(seenB.state.seats[0]);
  await until(() => a.gone, { what: '旧连接被关掉' });
  await wait(100);
  seats.push(seenB.state.seats[0]);
  assert.deepEqual(seats, ['online', 'online']);
  assert.deepEqual(codes, [4002], '专门的关闭码：旧页面看到它就不再重连');
  await until(() => seenA2.state, { what: '新连接拿到状态' });
  await play(seenA2, [[a2, { to: 5 }]]);
  assert.equal(seenA.state.version, 0, '旧连接不再收到更新');
});

test('心跳有回应；超大的包、不是 JSON 的包直接丢掉，不影响房间', async (t) => {
  const { url } = await startServer(t);
  const { a, seenA } = await pair(url, 'gomoku');
  const pong = new Promise((resolve) => a.connection.addEventListener('message', ({ data }) => data === 'pong' && resolve(data)));
  a.connection.send('ping');
  assert.equal(await pong, 'pong');
  a.connection.send('{oops');
  a.connection.send('null');
  a.send('action', { to: 'x'.repeat(70 * 1024) });
  await play(seenA, [[a, { to: 1 }]]);
  assert.equal(seenA.rejects.length, 0);
});

test('连接悄悄断了（没有心跳也没有关闭事件）：定时检查把它当掉线处理，之后还能重连', async (t) => {
  const { url } = await startServer(t, { vars: { SWEEP_MS: '100', STALE_MS: '600' } });
  const { a, b, seenB } = await pair(url, 'gomoku');
  const beat = setInterval(() => b.connection.send('ping'), 100);   // B 一直有心跳，A 没有
  t.after(() => clearInterval(beat));
  await until(() => seenB.state.seats.join() === 'offline,online', { what: 'A 被判掉线，B 不受影响' });
  await until(() => a.gone, { what: '失效的连接被关掉' });
  const seenA2 = watch(await new Client(url).reconnect(a.reconnectionToken));
  await until(() => seenA2.state?.seats.join() === 'online,online', { what: 'A 回来' });
});

test('象棋：服务重启后还能接着走（引擎不在状态里，要能重建）', async (t) => {
  const persist = await mkdtemp(join(tmpdir(), 'rooms-'));
  t.after(() => rm(persist, { recursive: true, force: true }));
  const first = await startServer(t, { persist });
  const { a, b, seenA } = await pair(first.url, 'xiangqi');
  await play(seenA, [[a, { from: 'a0', to: 'a1' }], [b, { from: 'a9', to: 'a8' }]]);
  await wait(1300);
  await first.stop();
  const second = await startServer(t, { persist });
  const a2 = await new Client(second.url).reconnect(a.reconnectionToken), seenA2 = watch(a2);
  const b2 = await new Client(second.url).reconnect(b.reconnectionToken);
  await until(() => seenA2.state?.seats.join() === 'online,online', { what: '双方都回来' });
  await play(seenA2, [[a2, { from: 'a1', to: 'b1' }], [b2, { from: 'a8', to: 'b8' }]]);
  assert.equal(seenA2.state.view.plies, 4);
});
