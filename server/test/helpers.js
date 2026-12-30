import { Client } from '../../net-client.js';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 轮询直到 check() 为真。固定 sleep 在慢机器（CI）上会偶发失败，所以断言前一律等条件而不是等时间。
export async function until(check, { timeout = 5000, interval = 10, what = '条件' } = {}) {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - start > timeout) throw new Error(`等了 ${timeout}ms，${what}还是没有成立`);
    await wait(interval);
  }
}

// 记录一个座位最近一次收到的 state、所有 reject 和 notice
export function watch(room) {
  const box = { state: null, rejects: [], notices: [] };
  room.onMessage('state', (m) => { box.state = m; });
  room.onMessage('reject', (m) => box.rejects.push(m.message));
  room.onMessage('notice', (m) => box.notices.push(m.text));
  room.send('sync');
  return box;
}

// 创建者建房，读到服务端生成的房间码；对方凭房间码加入；等到双方都看到「两个座位都在线」。
export async function pair(url, game, options = {}) {
  const a = await new Client(url).create(game, options);
  const seenA = watch(a);
  await until(() => seenA.state?.code, { what: '创建者拿到房间码' });
  const code = seenA.state.code;
  const b = await new Client(url).join(game, { code });
  const seenB = watch(b);
  await until(() => seenA.state.seats.join() === 'online,online' && seenB.state?.seats.join() === 'online,online', { what: '双方入座' });
  return { a, b, seenA, seenB, code };
}

// 依次走几步，每一步都等服务端确认（版本号 +1）再走下一步
export async function play(seen, steps) {
  for (const [room, action] of steps) {
    const before = seen.state.version;
    room.send('action', action);
    await until(() => seen.state.version > before, { what: `走子 ${JSON.stringify(action)} 被确认` });
  }
}

// 把 Worker 打成一个包，用 Miniflare（和线上同一个 workerd 运行时）跑起来，端口由系统分配。
// vars 是环境变量；persist 给一个目录就把存储落盘，关掉再用同一个目录起，等于线上对象被重启。
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
let bundle = null;
const bundled = () => (bundle ??= build({
  entryPoints: [new URL('../../worker.js', import.meta.url).pathname], bundle: true, format: 'esm', write: false, external: ['cloudflare:*', 'node:*']
}).then((result) => result.outputFiles[0].text));

export async function startServer(t, { vars = {}, persist } = {}) {
  const server = new Miniflare({ ...convertV4MiniflareOptions({
    modules: true, script: await bundled(), compatibilityDate: '2026-12-01', compatibilityFlags: ['nodejs_compat'],
    durableObjects: { ROOMS: { className: 'GameRoom', useSQLite: true } },
    bindings: { ALLOWED_ORIGINS: '*', ...vars }
  }), ...(persist ? { resourcePersistencePath: persist } : {}) });
  const stop = () => server.dispose();
  t.after(() => stop().catch(() => {}));   // 测试里可能已经自己关过一次
  const { host } = await server.ready;
  return { server, stop, url: `ws://${host}`, host };
}
