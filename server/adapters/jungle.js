import * as core from '../../jungle-core.js';
import { boardGame } from './board.js';

// 核心把局面重复的历史挂成不可枚举属性，存盘时会丢；这里改成可枚举，和棋局一起存。客户端用不到，视图里不发。
const storable = (state) => Object.defineProperty(state, 'history', { enumerable: true });
const { init, apply, ...game } = boardGame('jungle', core, { view: ({ history, ...rest }) => rest });
export default {
  ...game,
  init: () => storable(init()),
  apply: (...args) => {
    const result = apply(...args);
    if (result.ok) storable(result.state);
    return result;
  }
};
