import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { legacySave } = await import('../arcade/legacy.js');
const any = (data) => data;

test('没有旧存档、旧存档坏了或认不得的游戏都当没有', () => {
  store.clear();
  for (const game of ['mahjong', 'klotski', 'tilematch', 'nonogram', 'solitaire', 'duck', 'sudoku', 'suika', 'nope']) assert.equal(legacySave(game, any), null, game);
  store.set('pao-klotski', '{oops');
  assert.equal(legacySave('klotski', any), null);
});

test('麻将的两种玩法各接各的关卡，最好成绩不会高过当前关', () => {
  store.clear();
  store.set('pao-mahjong', JSON.stringify({ mode: 'move', classic: { level: 4, best: 9 }, move: { level: 2, best: 1 } }));
  assert.deepEqual(legacySave('mahjong', any), { mode: 'move', classic: { level: 4, best: 3 }, move: { level: 2, best: 1 } });
});

test('叠叠消接着原来的关卡，用时从秒换成毫秒的游戏换算正确', () => {
  store.clear();
  store.set('pao-sheep', JSON.stringify({ level: 7, best: 6 }));
  const stack = legacySave('tilematch', any);
  assert.equal(stack.state.level, 7);
  assert.equal(stack.best, 6);
  store.set('pao-solitaire', JSON.stringify({ draw: 3, elapsed: 61.5, game: {} }));
  assert.equal(legacySave('solitaire', any).elapsed, 61500);
});

test('合成西瓜：没打完的局过不了校验时，至少保住最好成绩；旧键不删', () => {
  store.clear();
  store.set('pao-suika-best', '4321');
  store.set('pao-suika-save', JSON.stringify({ broken: true }));
  assert.deepEqual(legacySave('suika', (data) => (data.game ? null : data)), { best: 4321, game: null });
  assert.equal(store.has('pao-suika-save'), true);
});
