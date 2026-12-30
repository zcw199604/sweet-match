// AnonChat 的「老板键」全局状态在本站没有，留一个永远关着的替身，游戏源码不用改。
const state = { active: false, doubleEscEnabled: false }
type State = typeof state

export function useBossStore<T>(select: (s: State) => T): T { return select(state) }
useBossStore.getState = () => state
useBossStore.subscribe = (_listener: (next: State, prev: State) => void) => () => {}
