import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '../../net-client.js';
import { until, watch, pair, startServer } from './helpers.js';

const boot = async (t) => (await startServer(t)).url;
const fails = async (promise) => { try { await promise; return null; } catch (e) { return e.message || String(e); } };

test('房间码：服务端生成 6 位数字，创建者读得到', async (t) => {
  const url = await boot(t);
  const { seenA } = await pair(url, 'gomoku');
  assert.match(seenA.state.code, /^\d{6}$/);
});

test('房间码：同时开很多房间，码都不重复', async (t) => {
  const url = await boot(t);
  const codes = new Set();
  for (let i = 0; i < 25; i++) {
    const room = await new Client(url).create('gomoku');
    const seen = watch(room);
    await until(() => seen.state?.code, { what: '拿到房间码' });
    codes.add(seen.state.code);
  }
  assert.equal(codes.size, 25);
});

test('加入：带对房间码能进；没有码、码不对都进不去', async (t) => {
  const url = await boot(t);
  const { code } = await pair(url, 'xiangqi');      // 这个房间已满，另开一个等人的
  const host = await new Client(url).create('xiangqi');
  const seen = watch(host);
  const waiting = (await until(() => seen.state?.code, { what: '拿到房间码' }));
  assert.notEqual(waiting, code);

  assert.ok(await fails(new Client(url).join('xiangqi', {})), '不带码应当失败');
  assert.ok(await fails(new Client(url).join('xiangqi', { code: '000000' })), '错码应当失败');
  const guest = await new Client(url).join('xiangqi', { code: waiting });
  const seenGuest = watch(guest);
  await until(() => seenGuest.state && seen.state.seats.join() === 'online,online', { what: '客人入座' });
  assert.equal(seenGuest.state.seat, 1);
});

test('没有这个游戏就建不了房间，选项乱传也不会弄崩', async (t) => {
  const url = await boot(t);
  assert.match(await fails(new Client(url).create('nope')) ?? '', /没有这个游戏/);
  assert.match(await fails(new Client(url).create('toString')) ?? '', /没有这个游戏/);
  for (const options of [null, [1], 'x', 5]) assert.equal(await fails(new Client(url).create('gomoku', options)), null);
});

test('房间已满：第三个人带着对的房间码也进不去', async (t) => {
  const url = await boot(t);
  const { code } = await pair(url, 'reversi');
  assert.ok(await fails(new Client(url).join('reversi', { code })));
});

test('房间码只对它所在的游戏有效', async (t) => {
  const url = await boot(t);
  const host = await new Client(url).create('gomoku');
  const seen = watch(host);
  await until(() => seen.state?.code, { what: '拿到房间码' });
  assert.ok(await fails(new Client(url).join('xiangqi', { code: seen.state.code })));
});

test('座位凭证：不会出现在发给任何人的状态里；编一个或拿别的房间的都回不去', async (t) => {
  const url = await boot(t);
  const { a, b, seenA, seenB, code } = await pair(url, 'gomoku');
  const secret = a.reconnectionToken.split('.')[1];
  assert.ok(secret.length >= 32);
  assert.equal(JSON.stringify([seenA.state, seenB.state]).includes(secret), false);
  assert.notEqual(a.reconnectionToken, b.reconnectionToken);
  assert.ok(await fails(new Client(url).reconnect(`${code}.nope`)));
  assert.ok(await fails(new Client(url).reconnect(code)));
  const other = await pair(url, 'gomoku');
  assert.ok(await fails(new Client(url).reconnect(`${other.code}.${secret}`)));
});
