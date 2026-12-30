import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '../net-client.js';

// 假的 WebSocket + 假时钟：心跳什么时候发、延迟怎么算、多久没回应算断线。
class FakeSocket extends EventTarget {
  constructor() { super(); this.sent = []; this.closedWith = null; FakeSocket.last = this; }
  send(data) { this.sent.push(data); }
  close(code) { this.closedWith = code; }
  push(data) { this.dispatchEvent(Object.assign(new Event('message'), { data })); }
}
const useClock = (t) => t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
async function connect(t) {
  const Native = globalThis.WebSocket;
  globalThis.WebSocket = FakeSocket;
  t.after(() => { globalThis.WebSocket = Native; });
  const opening = new Client('ws://x').create('gomoku'), socket = FakeSocket.last;
  socket.push('["joined",{"token":"123456.t"}]');
  const room = await opening, seen = [], left = [];
  room.onLatency = (ms) => seen.push(ms);
  room.onLeave((code) => left.push(code));
  return { socket, seen, left, tick: (ms) => t.mock.timers.tick(ms), pings: () => socket.sent.filter((x) => x === 'ping').length };
}

test('延迟：连上就测一次，之后每 5 秒一次，取 ping 到 pong 的用时', async (t) => {
  useClock(t);
  const { socket, seen, tick, pings } = await connect(t);
  assert.equal(pings(), 1);
  tick(42); socket.push('pong');
  tick(5000 - 42);
  assert.equal(pings(), 2);
  tick(180); socket.push('pong');
  assert.deepEqual(seen, [42, 180]);
});

test('延迟：回应迟迟不来时先报已经等了多久，迟到的 pong 仍和自己那次 ping 配对', async (t) => {
  useClock(t);
  const { socket, seen, left, tick } = await connect(t);
  tick(5000);
  assert.deepEqual(seen, [5000]);
  tick(1000); socket.push('pong'); socket.push('pong');
  assert.deepEqual(seen, [5000, 6000, 1000]);
  assert.deepEqual(left, []);
});

test('心跳：发出后 10 秒没有任何回应当断线；有别的消息就不算', async (t) => {
  useClock(t);
  const { socket, left, tick } = await connect(t);
  for (let i = 0; i < 4; i += 1) { tick(5000); socket.push('["state",{}]'); }
  assert.deepEqual(left, []);
  tick(5000); tick(5000);                      // 这两次心跳没人回
  assert.deepEqual(left, []);
  tick(5000);
  assert.deepEqual(left, [4001]);
  assert.equal(socket.closedWith, 4001);
});

test('页面从后台恢复：不误判断线，排队里的旧 pong 也不算进延迟', async (t) => {
  let beat;
  t.mock.method(globalThis, 'setInterval', (fn) => { beat = fn; });   // 后台时定时器不跑，由测试决定什么时候跑
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const { socket, seen, left } = await connect(t);
  t.mock.timers.setTime(1_005_000); beat();
  t.mock.timers.setTime(1_065_000); beat();                            // 冻结了一分钟，两次心跳都还没处理到回应
  assert.deepEqual(left, []);
  assert.deepEqual(seen, [5000]);
  socket.push('pong'); socket.push('pong');
  assert.deepEqual(seen, [5000], '冻结前发的那两次不算');
  t.mock.timers.setTime(1_065_030); socket.push('pong');
  assert.deepEqual(seen, [5000, 30]);
});
