// 全球榜单的共享部分：榜单定义、输入校验、请求处理和存储。
// 浏览器（leaderboard.js）和 Worker（worker.js）都从这里取用，
// 测试用内存存储，线上用 D1。这里不碰 DOM，也不碰 localStorage。

const MAX_SCORE = 9_999_999;

// 每个「游戏 + 模式」一份榜。order 决定谁更好：desc 越大越好，asc 越小越好（抓大鹅经典按通关用时）。
// scale 是存储值与显示值的倍数：用时按 0.1 秒存成整数。min / max 是服务端的合理性范围，挡住明显的乱填。
export const BOARDS = {
  pop2: { game: 'pop2', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: MAX_SCORE },
  'pop3-classic': { game: 'pop3', label: '经典', order: 'desc', unit: '分', scale: 1, min: 1, max: MAX_SCORE },
  'pop3-endless': { game: 'pop3', label: '无尽', order: 'desc', unit: '分', scale: 1, min: 1, max: MAX_SCORE },
  surge: { game: 'surge', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: MAX_SCORE },
  blast: { game: 'blast', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: MAX_SCORE },
  // 99 件物品、每次凑三个，再快也不可能少于 15 秒。
  'goose-classic': { game: 'goose', label: '经典 · 用时', order: 'asc', unit: '秒', scale: 10, min: 150, max: 36_000 },
  'goose-endless': { game: 'goose', label: '无尽 · 消除', order: 'desc', unit: '件', scale: 1, min: 1, max: 999 },
  // 十关打满、每关速通也只有三万出头，十万封顶。
  quest: { game: 'quest', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 100_000 },
  // 三十关乘客共约 5900 人（每人 5 分）加关卡奖励 46500，合计不到 8 万，十五万封顶。
  park: { game: 'park', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 150_000 },
  // 五十关共 390 瓶（每瓶 10 分）加每关最多 300 分的星级奖励，满分 18900，两万封顶。
  pour: { game: 'pour', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 20_000 },
  // 4×4 的 2048 理论最高分约 393 万，四百万封顶。
  g2048: { game: 'g2048', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 4_000_000 },
  // 合成大西瓜：一局是落水果加合成，每次合成最多 66 分加最多 10 分连击，上限按「一局里不可能打到」来定，二十万封顶。
  suika: { game: 'suika', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 200_000 },
  // 俄罗斯方块按得分，三档难度各一份榜。分数没有天然上限，一千万封顶只用来挡住明显的乱填。
  // 空中大厨按一轮 30 关累计的金币，每过一关提交一次。满星一轮大约一万出头，十万封顶挡乱填。
  skychef: { game: 'skychef', label: '', order: 'desc', unit: '金币', scale: 1, min: 1, max: 100_000 },
  'tetris-easy': { game: 'tetris', label: '简单', order: 'desc', unit: '分', scale: 1, min: 1, max: 10_000_000 },
  'tetris-normal': { game: 'tetris', label: '普通', order: 'desc', unit: '分', scale: 1, min: 1, max: 10_000_000 },
  'tetris-hard': { game: 'tetris', label: '困难', order: 'desc', unit: '分', scale: 1, min: 1, max: 10_000_000 },
  // 数独按用时（0.1 秒存成整数）：只有没用提示的局才上榜。填满几十个空格再快也不会少于十几秒；三小时封顶。
  // ARCADE 23 起按关卡推进的新游戏：每过一关提交一次，记的是通过的最高关卡。
  arrows: { game: 'arrows', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  sheep: { game: 'sheep', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  // 数织按用时（0.1 秒存成整数），三档各一份榜，用过提示的不上榜。
  'nonogram-easy': { game: 'nonogram', label: '5×5', order: 'asc', unit: '秒', scale: 10, min: 30, max: 108_000 },
  'nonogram-normal': { game: 'nonogram', label: '10×10', order: 'asc', unit: '秒', scale: 10, min: 100, max: 108_000 },
  'nonogram-hard': { game: 'nonogram', label: '15×15', order: 'asc', unit: '秒', scale: 10, min: 200, max: 108_000 },
  // 麻将连连看：经典（牌不动）和移动模式（消掉后牌往一个方向挤）各一份榜。
  mahjong: { game: 'mahjong', label: '经典', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  'mahjong-move': { game: 'mahjong', label: '移动模式', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  // 纸牌接龙按通关用时（0.1 秒存成整数），抽一张、抽三张各一份榜。
  'solitaire-1': { game: 'solitaire', label: '抽一张', order: 'asc', unit: '秒', scale: 10, min: 300, max: 360_000 },
  'solitaire-3': { game: 'solitaire', label: '抽三张', order: 'asc', unit: '秒', scale: 10, min: 300, max: 360_000 },
  hexsort: { game: 'hexsort', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  sokoban: { game: 'sokoban', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 50 },
  screw: { game: 'screw', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  yarn: { game: 'yarn', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  sand: { game: 'sand', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 9_999 },
  'sudoku-easy': { game: 'sudoku', label: '简单', order: 'asc', unit: '秒', scale: 10, min: 100, max: 108_000 },
  'sudoku-normal': { game: 'sudoku', label: '普通', order: 'asc', unit: '秒', scale: 10, min: 150, max: 108_000 },
  'sudoku-hard': { game: 'sudoku', label: '困难', order: 'asc', unit: '秒', scale: 10, min: 200, max: 108_000 },
  // 华容道：39 个经典布局，按最少步数排。榜单记通过的最高关卡。
  klotski: { game: 'klotski', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 39 },
  // 贪吃蛇：30 关，记通过的最高关卡。
  snake: { game: 'snake', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 30 },
  // 打砖块：一局 12 关的累计分数，十万级封顶挡乱填。
  breakout: { game: 'breakout', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 500_000 },
  // 泡泡龙：24 关，记通过的最高关卡。
  bubble: { game: 'bubble', label: '最高关卡', order: 'desc', unit: '关', scale: 1, min: 1, max: 24 },
  // 数独鸭：三档随机题，按用时排（单位 0.1 秒）。
  // 手指灵敏度训练器、防误伤审核科：单局得分，上限只用来挡乱填。
  quicktap: { game: 'quicktap', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 50_000 },
  wordcheck: { game: 'wordcheck', label: '', order: 'desc', unit: '分', scale: 1, min: 1, max: 10_000 },
  'duck-easy': { game: 'duck', label: '6×6', order: 'asc', unit: '秒', scale: 10, min: 30, max: 108_000 },
  'duck-normal': { game: 'duck', label: '8×8', order: 'asc', unit: '秒', scale: 10, min: 50, max: 108_000 },
  'duck-hard': { game: 'duck', label: '10×10', order: 'asc', unit: '秒', scale: 10, min: 80, max: 108_000 }
};
export const GAMES = [
  { id: 'pop2', title: '泡噗 2' },
  { id: 'pop3', title: '泡噗 3' },
  { id: 'surge', title: '山山兔' },
  { id: 'blast', title: '方块爆破' },
  { id: 'goose', title: '抓大鹅' },
  { id: 'quest', title: '三消勇者团' },
  { id: 'park', title: '挪车接客' },
  { id: 'pour', title: '倒水排序' },
  { id: 'g2048', title: '2048' },
  { id: 'suika', title: '合成西瓜' },
  { id: 'tetris', title: '俄罗斯方块' },
  { id: 'skychef', title: '空中大厨' },
  { id: 'sudoku', title: '数独' },
  { id: 'arrows', title: '箭头消除' },
  { id: 'sheep', title: '叠叠消' },
  { id: 'nonogram', title: '数织' },
  { id: 'mahjong', title: '麻将连连看' },
  { id: 'solitaire', title: '纸牌接龙' },
  { id: 'hexsort', title: '六角排序' },
  { id: 'sokoban', title: '推箱子' },
  { id: 'screw', title: '拧螺丝' },
  { id: 'yarn', title: '毛线三消' },
  { id: 'sand', title: '沙画消消' },
  { id: 'runfast', title: '跑得快' },
  { id: 'tiaoqi', title: '中国跳棋' },
  { id: 'weiqi', title: '围棋' },
  { id: 'minesweeper', title: '扫雷' },
  { id: 'doudizhu', title: '斗地主' },
  { id: 'junqi', title: '军棋' },
  { id: 'xiangqi', title: '象棋' },
  { id: 'gomoku', title: '五子棋' },
  { id: 'aeroplane', title: '飞行棋' },
  { id: 'reversi', title: '黑白棋' },
  { id: 'draughts', title: '国际跳棋' },
  { id: 'jungle', title: '斗兽棋' },
  { id: 'klotski', title: '华容道' },
  { id: 'snake', title: '贪吃蛇' },
  { id: 'breakout', title: '打砖块' },
  { id: 'bubble', title: '泡泡龙' },
  { id: 'quicktap', title: '手指灵敏度训练器' },
  { id: 'wordcheck', title: '防误伤审核科' },
  { id: 'officerun', title: '工位微练' },
  { id: 'duck', title: '数独鸭' },
  { id: 'wallshot', title: '隔墙狙击' },
  { id: 'soulforge', title: '灵魂锻炉' },
  { id: 'achroma', title: 'Achroma' }
];
export const boardsOf = (game) => Object.keys(BOARDS).filter((id) => BOARDS[id].game === game);

export const NAME_MAX = 12;
export const TOP_LIMIT = 20;
const BODY_LIMIT = 1024;

export const isBoard = (id) => typeof id === 'string' && Object.hasOwn(BOARDS, id);
export const formatValue = (board, value) => {
  const { scale, unit } = BOARDS[board];
  return `${scale === 1 ? value : (value / scale).toFixed(1)} ${unit}`;
};
// 用时越小越好，其余越大越好。
export const isBetter = (board, value, than) => (BOARDS[board].order === 'asc' ? value < than : value > than);

export function cleanName(raw) {
  const text = String(raw ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, NAME_MAX).join('') || '无名玩家';
}
export const isPlayerId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id);

// ---- 密码即身份 ----
// 玩家没有账号：pid 是「站点前缀 + 密码」的 SHA-256，同一个密码在任何浏览器里算出同一个 pid。
// 不用 crypto.subtle：局域网里的 http://192.168.x.x 不是安全上下文，那里没有 subtle。
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 32;
export const isPassword = (text) => typeof text === 'string' && /^[A-Za-z0-9]+$/.test(text) && text.length >= PASSWORD_MIN && text.length <= PASSWORD_MAX;

// 轮常量：前 64 个素数立方根的小数部分，取 32 位。
const K = (() => {
  const primes = [];
  for (let n = 2; primes.length < 64; n += 1) if (primes.every((p) => n % p)) primes.push(n);
  return Uint32Array.from(primes, (p) => Math.floor((Math.cbrt(p) % 1) * 2 ** 32));
})();
export function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((data.length * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  const h = Uint32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((value, i) => { h[i] = (h[i] + value) | 0; });
  }
  return [...h].map((value) => (value >>> 0).toString(16).padStart(8, '0')).join('');
}
export const derivePid = (password) => sha256Hex(`pao-arcade:${password}`);

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

// store 约定（都是 async）：
//   entry(board, pid) → { name, value } | null
//   put(board, pid, name, value, at)   —— 只在更好时才覆盖分数，昵称总是更新
//   top(board, limit) → [{ name, value, at }]，已按名次排好
//   rank(board, value) → 比 value 更好的人数 + 1
export async function handleScores(request, store, now = Date.now()) {
  const url = new URL(request.url);
  if (request.method === 'GET') {
    const board = url.searchParams.get('board');
    if (!isBoard(board)) return json(400, { error: '未知榜单' });
    const rows = await store.top(board, TOP_LIMIT);
    // 并列同名次（标准竞赛排名），与下面 rank() 的算法一致。
    const entries = [];
    rows.forEach((row, index) => {
      entries.push({ rank: index && row.value === rows[index - 1].value ? entries[index - 1].rank : index + 1, name: row.name, value: row.value, at: row.at });
    });
    const pid = url.searchParams.get('pid');
    let me = null;
    if (isPlayerId(pid)) {
      const mine = await store.entry(board, pid);
      if (mine) me = { rank: await store.rank(board, mine.value), name: mine.name, value: mine.value };
    }
    return json(200, { board, entries, me });
  }
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > BODY_LIMIT) return json(413, { error: '请求太大' });
    let body;
    try { body = JSON.parse(text); } catch { return json(400, { error: '请求格式不对' }); }
    const { board, pid, value } = body ?? {};
    if (!isBoard(board)) return json(400, { error: '未知榜单' });
    if (!isPlayerId(pid)) return json(400, { error: '玩家标识无效' });
    const rule = BOARDS[board];
    if (!Number.isInteger(value) || value < rule.min || value > rule.max) return json(400, { error: '成绩不在合理范围内' });
    const name = cleanName(body.name);
    const previous = await store.entry(board, pid);
    const improved = !previous || isBetter(board, value, previous.value);
    await store.put(board, pid, name, value, now);
    const best = improved ? value : previous.value;
    return json(200, { board, improved, best, rank: await store.rank(board, best) });
  }
  return json(405, { error: '不支持的请求方式' });
}

// 身份接口（/api/player）：
//   GET  ?pid=…           → { exists, name, boards }，登录前预览这个密码对应的身份
//   POST { pid, name }    → 把该 pid 在所有榜上的昵称一并改掉，返回 { name, boards }
// 另需要 store.profile(pid) → { name, boards } | null 和 store.rename(pid, name) → 改了几行。
export async function handlePlayer(request, store) {
  if (request.method === 'GET') {
    const pid = new URL(request.url).searchParams.get('pid');
    if (!isPlayerId(pid)) return json(400, { error: '玩家标识无效' });
    const profile = await store.profile(pid);
    return json(200, profile ? { exists: true, ...profile } : { exists: false, name: null, boards: 0 });
  }
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > BODY_LIMIT) return json(413, { error: '请求太大' });
    let body;
    try { body = JSON.parse(text); } catch { return json(400, { error: '请求格式不对' }); }
    if (!isPlayerId(body?.pid)) return json(400, { error: '玩家标识无效' });
    const name = cleanName(body.name);
    return json(200, { name, boards: await store.rename(body.pid, name) });
  }
  return json(405, { error: '不支持的请求方式' });
}

export function memoryStore() {
  const rows = new Map(); // board → Map(pid → { name, value, at })
  const table = (board) => rows.get(board) ?? rows.set(board, new Map()).get(board);
  const ordered = (board) => [...table(board).values()].sort((a, b) => (BOARDS[board].order === 'asc' ? a.value - b.value : b.value - a.value) || a.at - b.at);
  return {
    async entry(board, pid) { return table(board).get(pid) ?? null; },
    async put(board, pid, name, value, at) {
      const mine = table(board).get(pid);
      if (!mine) table(board).set(pid, { name, value, at });
      else if (isBetter(board, value, mine.value)) Object.assign(mine, { name, value, at });
      else mine.name = name;
    },
    async top(board, limit) { return ordered(board).slice(0, limit).map(({ name, value, at }) => ({ name, value, at })); },
    async rank(board, value) { return 1 + [...table(board).values()].filter((row) => isBetter(board, row.value, value)).length; },
    async profile(pid) {
      const mine = [...rows.values()].map((t) => t.get(pid)).filter(Boolean).sort((a, b) => b.at - a.at);
      return mine.length ? { name: mine[0].name, boards: mine.length } : null;
    },
    async rename(pid, name) {
      let changed = 0;
      for (const t of rows.values()) if (t.has(pid)) { t.get(pid).name = name; changed += 1; }
      return changed;
    }
  };
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS scores (board TEXT NOT NULL, pid TEXT NOT NULL, name TEXT NOT NULL, value INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (board, pid))',
  'CREATE INDEX IF NOT EXISTS scores_by_value ON scores (board, value)',
  'CREATE INDEX IF NOT EXISTS scores_by_pid ON scores (pid)'
];
const prepared = new WeakMap();

// Cloudflare D1。第一次用到时自动建表，不需要单独跑迁移。
export function d1Store(db) {
  const ready = () => prepared.get(db) ?? prepared.set(db, db.batch(SCHEMA.map((sql) => db.prepare(sql)))).get(db);
  const query = async (sql, ...args) => { await ready(); return db.prepare(sql).bind(...args); };
  return {
    async entry(board, pid) {
      return (await query('SELECT name, value FROM scores WHERE board = ?1 AND pid = ?2', board, pid)).first();
    },
    async put(board, pid, name, value, at) {
      // 并发提交时由数据库保证只往更好的方向改。
      const better = BOARDS[board].order === 'asc' ? '<' : '>';
      await (await query(
        `INSERT INTO scores (board, pid, name, value, at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT (board, pid) DO UPDATE SET name = excluded.name,
           value = CASE WHEN excluded.value ${better} scores.value THEN excluded.value ELSE scores.value END,
           at = CASE WHEN excluded.value ${better} scores.value THEN excluded.at ELSE scores.at END`,
        board, pid, name, value, at
      )).run();
    },
    async top(board, limit) {
      const direction = BOARDS[board].order === 'asc' ? 'ASC' : 'DESC';
      const { results } = await (await query(`SELECT name, value, at FROM scores WHERE board = ?1 ORDER BY value ${direction}, at ASC LIMIT ?2`, board, limit)).all();
      return results;
    },
    async rank(board, value) {
      const better = BOARDS[board].order === 'asc' ? '<' : '>';
      const row = await (await query(`SELECT COUNT(*) AS n FROM scores WHERE board = ?1 AND value ${better} ?2`, board, value)).first();
      return row.n + 1;
    },
    async profile(pid) {
      const { results } = await (await query('SELECT name FROM scores WHERE pid = ?1 ORDER BY at DESC', pid)).all();
      return results.length ? { name: results[0].name, boards: results.length } : null;
    },
    async rename(pid, name) {
      const { results } = await (await query('SELECT COUNT(*) AS n FROM scores WHERE pid = ?1', pid)).all();
      await (await query('UPDATE scores SET name = ?2 WHERE pid = ?1', pid, name)).run();
      return results[0].n;
    }
  };
}
