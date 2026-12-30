import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '../../net-client.js';
import { pair, play, startServer, until, watch } from './helpers.js';

test('gomoku room: two players play to a win, server rejects out-of-turn moves', async (t) => {
  const { url } = await startServer(t);

  const { a, b, seenA, seenB } = await pair(url, 'gomoku');
  assert.deepEqual(seenA.state.seats, ['online', 'online']);
  assert.equal(seenB.state.seat, 1);

  b.send('action', { to: 0 });              // 白方抢着走黑方的回合
  await until(() => seenB.rejects.length, { what: '白方抢步被拒绝' });
  assert.match(seenB.rejects.at(-1), /还没轮到你/);

  // 黑方走一列、白方走另一列，黑方先成五
  await play(seenA, [[a, { to: 0 }], [b, { to: 1 }], [a, { to: 15 }], [b, { to: 16 }], [a, { to: 30 }], [b, { to: 31 }], [a, { to: 45 }], [b, { to: 46 }], [a, { to: 60 }]]);
  await until(() => seenB.state.version === seenA.state.version, { what: '双方版本一致' });
  assert.equal(seenA.state.result.over, true);
  assert.equal(seenA.state.result.winner, 0);
});

test('gomoku room: dropped client reconnects and gets the current state', async (t) => {
  const { url } = await startServer(t);

  const { a, seenA, seenB } = await pair(url, 'gomoku');
  await play(seenA, [[a, { to: 112 }]]);

  const token = a.reconnectionToken;
  a.connection.close(4001);               // 非主动退出的断开（4000 是 leave() 用的 CONSENTED）
  await until(() => seenB.state.seats[0] === 'offline', { what: '对方看到我离线' });
  const a2 = await new Client(url).reconnect(token);
  const seenA2 = watch(a2);
  await until(() => seenA2.state && seenB.state.seats[0] === 'online', { what: '重连后恢复在线' });
  assert.equal(seenA2.state.seat, 0);
  assert.equal(seenA2.state.version, 1);
  assert.equal(seenA2.state.view.board[112].side, 1);
});

test('来源校验：只接受同域页面；没带 Origin 的、别的域名都拒绝；不是 WebSocket 的请求返回 426', async (t) => {
  const { originAllowed } = await import('../router.js');
  const from = (origin, url = 'https://game.example.com/api/room') => originAllowed(new Request(url, { headers: origin ? { origin } : {} }));
  assert.equal(from('https://game.example.com'), true);
  assert.equal(from('https://game.example.com.evil.com'), false);
  assert.equal(from('https://evil.com'), false);
  assert.equal(from('null'), false);
  assert.equal(from(null), false);

  const { host, url } = await startServer(t, { vars: { ALLOWED_ORIGINS: '' } });
  assert.equal((await fetch(`http://${host}/api/room?op=create&game=gomoku`)).status, 426);
  await assert.rejects(new Client(url).create('gomoku'), /closed unexpectedly/);
  const ws = new WebSocket(`${url}/api/room?op=create&game=gomoku`, { headers: { origin: `http://${host}` } });
  assert.equal(await new Promise((resolve) => { ws.onopen = () => { ws.close(); resolve('open'); }; ws.onerror = () => resolve('refused'); }), 'open');
});
