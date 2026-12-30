import { adapters as raw } from '../adapters/index.js';

// 线上房间随时会休眠：状态存盘、内存清空、下次再取出来。所以测试里每推进一步都让状态过一遍存取，
// 靠对象引用、不可枚举属性、函数保存东西的适配器在这里就会露馅。
const stored = (result) => (result?.state ? { ...result, state: structuredClone(result.state) } : result);
export const adapters = Object.fromEntries(Object.entries(raw).map(([id, a]) => [id, {
  ...a,
  init: (...args) => structuredClone(a.init(...args)),
  apply: (...args) => stored(a.apply(...args)),
  ...(a.auto ? { auto: (...args) => stored(a.auto(...args)) } : {}),
  ...(a.tick ? { tick: (...args) => stored(a.tick(...args)) } : {})
}]));
