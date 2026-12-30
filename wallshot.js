// 隔墙狙击（ARCADE 41）的画面：训练场里两个木头人，一个躲在墙后，一个端着狙击镜隔墙打。
// 规则都在 wallshot-core.js，美术（场景、墙、木头人）在 wallshot-art.js，这里管布局、输入、HUD 和特效。
// 单机时规则和电脑都在这台浏览器里跑；联机时（online 是 Session）只收服务端裁剪过的视图、发动作。
// 狙击的人在室外看墙的正面，躲的人在室内看墙的背面，并且看得见对方准星在哪、刚才怎么移动的。
import { BOT_LEVELS, MAPS, POSES, POSE_NAMES, RULES, SPEED, WALL, act, bodyParts, createBot, createMatch, exposedParts, tick, viewFor } from './wallshot-core.js';
import { SEATS, THEMES, drawDummy, hash, paintExterior, paintInterior, paintLamps, paintOpenings, roomBehind, wallFront } from './wallshot-art.js';
import { calm, canvasGame, inRect, roundRect, store, text } from './kit.js';

const SAVE = store('pao-wallshot');
const LEVEL_IDS = Object.keys(BOT_LEVELS);
const ZOOM = 2.1;
const SEND_EVERY = 70;              // 联机时移动 / 瞄准的上报间隔（毫秒）
const PEER_EVERY = 30;               // 有直连时给对方看的画面多久发一次
const TRAIL_MS = 1800;              // 准星轨迹留多久
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const phaseMs = { hide: RULES.HIDE_MS, aim: RULES.AIM_MS, reveal: RULES.REVEAL_MS };

// ---- 布局：竖屏上面看墙、下面按键；横屏整屏都是场景，按键压在四角 ----
export function pickSize({ full, w, h, vw = window.innerWidth, vh = window.innerHeight }) {
  if (full && w > 0 && h > 0) {
    return w > h ? { width: Math.round(clamp(400 * w / h, 660, 900)), height: 400 } : { width: 360, height: Math.round(clamp(360 * h / w, 560, 800)) };
  }
  if (vw > vh && vw >= 600) return { width: vh <= 600 ? Math.round(clamp(400 * (vw - 24) / (vh - 58), 660, 900)) : 720, height: 400 };
  return { width: 360, height: Math.round(clamp(360 * (vh - 150) / Math.min(vw - 8, 480), 560, 680)) };
}
export function makeLayout(W, H) {
  if (W > H) {
    const s = Math.min(1.5, (W - 150) / WALL.W), ox = (W - WALL.W * s) / 2, gy = 338;
    return {
      wide: true, W, H, s, ox, gy, view: { x: 0, y: 0, w: W, h: H }, scope: 88,
      hudW: Math.min(250, W / 2 - 60), mute: { x: W - 42, y: 58, w: 30, h: 30 },
      fire: { x: W - 50, y: H - 54, r: 40 }, pad: null,
      poses: POSES.map((pose, i) => { const w = (W - 226) / 6; return { pose, x: 100 + i * (w + 5), y: H - 55, w, h: 47 }; }),
      moves: [{ dir: -1, x: 12, y: H - 92, w: 76, h: 80 }, { dir: 1, x: W - 88, y: H - 92, w: 76, h: 80 }]
    };
  }
  const panel = Math.round(H - 240 - Math.max(0, H - 640) * 0.45), gy = panel - 34, py = panel + 14;
  const poseH = 48, moveY = py + poseH * 2 + 17, bottom = H - 26;
  return {
    wide: false, W, H, s: 1, ox: 0, gy, panel, view: { x: 0, y: 0, w: W, h: panel }, scope: 64,
    hudW: 146, mute: { x: W - 40, y: 60, w: 28, h: 28 },
    fire: { x: W - 74, y: (py + bottom) / 2, r: 56 }, pad: { x: 14, y: py, w: 194, h: bottom - py },
    poses: POSES.map((pose, i) => ({ pose, x: 14 + (i % 3) * 112.5, y: py + Math.floor(i / 3) * (poseH + 7), w: 107, h: poseH })),
    moves: [{ dir: -1, x: 14, y: moveY, w: 162, h: bottom - moveY }, { dir: 1, x: 184, y: moveY, w: 162, h: bottom - moveY }]
  };
}

// ---- 声音：Web Audio 现场合成（枪声、命中、打钢板、换姿势），第一次点画布时才建 ----
function makeSound() {
  let ac = null, out = null, noise = null, on = SAVE.get({}).sound !== false;
  const unlock = () => {
    if (!on) return;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ac = new AC(); } catch { return; }
      out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  };
  const burst = (at, { dur, from, to, gain, type = 'lowpass' }) => {
    const src = ac.createBufferSource(); src.buffer = noise;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(out); src.start(at); src.stop(at + dur + 0.02);
  };
  const tone = (at, { f0, f1, dur, gain, type = 'sine' }) => {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.02);
  };
  const play = (fn) => { if (on && ac && ac.state === 'running') { try { fn(ac.currentTime); } catch { /* 声音出错不影响游戏 */ } } };
  return {
    unlock,
    get on() { return on; },
    toggle() { on = !on; SAVE.set({ ...SAVE.get({}), sound: on }); if (on) unlock(); return on; },
    shot: (far = false) => play((t) => { burst(t, { dur: far ? 0.35 : 0.5, from: far ? 2400 : 5200, to: 160, gain: far ? 0.35 : 0.9 }); tone(t, { f0: 140, f1: 40, dur: 0.22, gain: far ? 0.2 : 0.5, type: 'triangle' }); }),
    hit: (head) => play((t) => { tone(t + 0.04, { f0: head ? 520 : 240, f1: head ? 180 : 90, dur: 0.18, gain: 0.45, type: 'square' }); burst(t + 0.04, { dur: 0.12, from: 900, to: 300, gain: 0.4, type: 'bandpass' }); }),
    clank: () => play((t) => { tone(t + 0.03, { f0: 1900, f1: 1500, dur: 0.35, gain: 0.25, type: 'triangle' }); tone(t + 0.03, { f0: 2700, f1: 2300, dur: 0.25, gain: 0.12 }); }),
    thud: () => play((t) => burst(t + 0.03, { dur: 0.16, from: 1400, to: 200, gain: 0.35 })),
    click: () => play((t) => tone(t, { f0: 900, f1: 600, dur: 0.05, gain: 0.12, type: 'square' })),
    beep: (hi) => play((t) => tone(t, { f0: hi ? 1320 : 880, f1: hi ? 1320 : 880, dur: 0.09, gain: 0.12 }))
  };
}

export function mountWallshot(wrap, { onHud = () => {}, onButtons = () => {}, online = null } = {}) {
  const shell = canvasGame(wrap, { label: '隔墙狙击游戏画布', game: 'wallshot', responsive: pickSize });
  let L = makeLayout(shell.W, shell.H);
  const syncLayout = () => { L = makeLayout(shell.W, shell.H); wrap.dataset.layout = L.wide ? 'wide' : 'tall'; };
  shell.onResize = syncLayout;
  syncLayout();
  const sound = makeSound();
  const saved = SAVE.get({});
  const touchy = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  let level = LEVEL_IDS.includes(saved.level) ? saved.level : 'normal';
  let stats = saved.stats ?? {};
  let driver = null;
  let last = 0;
  // 本地即时反馈：躲的人自己的位置先在本地走（联机时服务端再确认），准星也在本地。
  let me = null;
  let aim = { x: WALL.W / 2, y: 60 };
  let rivalAim = null;            // 躲的人看到的对方准星（平滑跟随）
  let trail = [];                 // 对方准星走过的路：{ x, y, t }
  const keys = new Set();
  const holds = new Map();        // pointerId → 移动方向（按住 ◀ ▶）
  let drag = null;                // { id, mode: 'aim' | 'walk', last }
  let walkTo = null;
  let wantPose = null;
  let sentAt = 0;
  let sentKey = '';
  let lastShotN = 0;
  let lastTurn = -1;
  let lastFireAt = 0;
  let turnBanner = null;
  let fx = [];
  let flashUntil = 0;
  let recoil = 0;
  let shake = 0;
  let hitFlash = 0;
  let downAt = 0;                 // 血打光 / 爆头：木头人倒下的起点
  let gait = 0;                   // 走路相位
  let moving = 0;
  let shownX = null;
  let seenX = null;
  let inside = null;              // 现在画的是室内还是室外，切换时压一下黑
  let cut = 0;
  let ended = false;
  let wallCache = { key: '', canvas: null };
  const backdrops = new Map();
  let lastBeep = -1;
  let peerSeen = null;            // 联机直连时对方最近一次直接发来的画面
  const sx = (x) => L.ox + x * L.s;
  const sy = (y) => L.gy - y * L.s;

  // ---- 对局来源：单机 / 联机 ----
  function localDriver() {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
    const state = createMatch(seed);
    const bot = createBot(level, seed ^ 0x5bd1e995);
    const now0 = performance.now();
    act(state, 0, { type: 'ready' }, now0);
    act(state, 1, { type: 'ready' }, now0);
    return {
      local: true, seat: 0, state, level,
      view: (now) => viewFor(state, 0, now),
      send: (action, now) => act(state, 0, action, now),
      paused: false,
      update(now) {
        tick(state, now);
        if (!this.paused) for (const a of bot.step(state, 1, now)) act(state, 1, a, now);
      }
    };
  }
  function onlineDriver() {
    let recvAt = performance.now();
    let sent = { key: '', at: 0 };
    return {
      local: false,
      get seat() { return online.seat; },
      view(now) {
        const v = online.view;
        return v ? fresher({ ...v, left: Math.max(0, v.left - (now - recvAt)) }) : null;
      },
      // 有直连时，把对方本来就看得见的东西直接发过去：准星，或者从洞口、窗口露出来的身体。藏好了就只说「看不见」，位置不出这台浏览器。
      show(v, seen, now) {
        if (online.direct === null) { sent.key = ''; return; }
        const message = { round: online.round, turn: v.turn, shots: v.shotCount, ...seen }, key = JSON.stringify(message);
        if (key === sent.key || now - sent.at < PEER_EVERY) return;
        sent = { key, at: now };
        online.sendPeer(message);
      },
      send: (action) => online.send(action),
      update() {},
      received() { recvAt = performance.now(); }
    };
  }

  // 对方直接发来的画面比服务端转的新，盖在服务端的视图上。只影响画面：打没打中、什么时候换边仍然只听服务端的。
  function fresher(v) {
    const p = peerSeen;
    if (!p || p.round !== online.round || p.turn !== v.turn || (v.phase !== 'hide' && v.phase !== 'aim')) return v;
    if (v.seat !== v.sniper) return p.aim ? { ...v, aim: p.aim } : v;
    return p.shots === v.shotCount && p.body !== undefined ? { ...v, body: p.body } : v;   // 墙上刚多了个洞、对方还没按新的洞算过，先用服务端的
  }
  function onPeer(m) {
    const num = Number.isFinite, body = m?.body, aimed = m?.aim;
    if (!m || !num(m.turn)) return;
    peerSeen = {
      round: m.round, turn: m.turn, shots: m.shots,
      aim: aimed && num(aimed.x) && num(aimed.y) ? { x: clamp(aimed.x, 0, WALL.W), y: clamp(aimed.y, 0, WALL.H) } : null,
      body: body === null ? null : body && num(body.x) && POSES.includes(body.pose) ? { x: clamp(body.x, RULES.EDGE, WALL.W - RULES.EDGE), pose: body.pose, face: body.face === -1 ? -1 : 1, cool: 0 } : undefined
    };
    shell.poke();
  }

  const roleOf = (v) => (v.seat === v.sniper ? 'sniper' : 'hider');
  const rivalName = () => (online ? '对手' : `电脑·${BOT_LEVELS[level].label}`);
  const labels = () => onButtons({ level: online ? null : `电脑：${BOT_LEVELS[level].label}` });

  function hud(v) {
    if (!v) return;
    const mine = v.hp[v.seat], theirs = v.hp[1 - v.seat];
    const rec = stats[level];
    onHud(`你 ${mine} 血 · ${rivalName()} ${theirs} 血 · 第 ${Math.max(1, v.turn)}/${v.turns} 回合${!online && rec ? ` · 战绩 ${rec.w} 胜 ${rec.l} 负` : ''}`);
  }

  function resetView() {
    me = null; aim = { x: WALL.W / 2, y: 60 }; rivalAim = null; trail = []; walkTo = null; wantPose = null;
    lastShotN = 0; lastTurn = -1; fx = []; ended = false; turnBanner = null; hitFlash = 0; shake = 0; downAt = 0; shownX = null; inside = null;
    wallCache = { key: '', canvas: null };
    holds.clear(); drag = null;
  }
  function begin() {
    shell.closeCard();
    resetView();
    driver = online ? onlineDriver() : localDriver();
    last = performance.now();
    labels();
    shell.poke();
  }

  // ---- 输入 ----
  function pressFire(now) {
    const v = driver.view(now);
    if (!v || roleOf(v) !== 'sniper' || v.phase !== 'aim' || v.bullets <= 0 || now - lastFireAt < 320) return false;
    lastFireAt = now;
    flashUntil = now + 90;
    recoil = 1;
    sound.shot();
    driver.send({ type: 'shoot', x: aim.x, y: aim.y }, now);
    return true;
  }
  const toWorld = (p) => ({ x: clamp((p.x - L.ox) / L.s, 0, WALL.W), y: clamp((L.gy - p.y) / L.s, 0, WALL.H) });
  const standX = (p) => clamp((p.x - L.ox) / L.s, RULES.EDGE, WALL.W - RULES.EDGE);
  const inScene = (p) => p.y >= L.gy - (WALL.H + 20) * L.s && p.y <= L.gy + 14 * L.s;
  const grab = (event) => { try { shell.canvas.setPointerCapture?.(event.pointerId); } catch { /* 指针已经抬起 */ } };
  shell.on('pointerdown', (event) => {
    if (shell.cardOpen || !driver) return;
    event.preventDefault();
    shell.canvas.focus?.({ preventScroll: true });
    sound.unlock();
    const p = shell.point(event), now = performance.now(), v = driver.view(now);
    if (inRect(p, L.mute)) { sound.toggle(); shell.poke(); return; }
    if (!v || v.status !== 'playing') return;
    const mouse = event.pointerType === 'mouse';
    if (roleOf(v) === 'sniper') {
      if (Math.hypot(p.x - L.fire.x, p.y - L.fire.y) <= L.fire.r + 8) { pressFire(now); return; }
      if (mouse && inScene(p)) { aim = toWorld(p); pressFire(now); return; }
      const pad = L.pad && inRect(p, L.pad);
      if (pad || inScene(p) || L.wide) { drag = { id: event.pointerId, mode: 'aim', last: p, gain: (pad ? 0.8 : 0.6) }; grab(event); }
      return;
    }
    const pose = L.poses.find((b) => inRect(p, b));
    if (pose) { wantPose = pose.pose; return; }
    const move = L.moves.find((b) => inRect(p, b));
    if (move) { holds.set(event.pointerId, move.dir); walkTo = null; grab(event); return; }
    if (inScene(p)) { drag = { id: event.pointerId, mode: 'walk', last: p }; walkTo = standX(p); grab(event); }
  });
  shell.on('pointermove', (event) => {
    if (shell.cardOpen || !driver) return;
    const p = shell.point(event);
    if (drag && drag.id === event.pointerId) {
      event.preventDefault();
      if (drag.mode === 'aim') {
        const k = drag.gain / L.s;
        aim = { x: clamp(aim.x + (p.x - drag.last.x) * k, 0, WALL.W), y: clamp(aim.y - (p.y - drag.last.y) * k, 0, WALL.H) };
      } else walkTo = standX(p);
      drag.last = p;
      return;
    }
    if (event.pointerType === 'mouse' && inScene(p)) {
      const v = driver.view(performance.now());
      if (v && roleOf(v) === 'sniper') aim = toWorld(p);
    }
  });
  const release = (event) => {
    holds.delete(event.pointerId);
    if (drag && drag.id === event.pointerId) { if (drag.mode === 'walk') walkTo = null; drag = null; }
  };
  shell.on('pointerup', release);
  shell.on('pointercancel', release);
  shell.on('keydown', (event) => {
    if (!driver || shell.cardOpen || event.target?.tagName === 'INPUT') return;
    const k = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'a', 'd', 'w', 's', '1', '2', '3', '4', '5', '6'].includes(k)) event.preventDefault();
    sound.unlock();
    keys.add(k);
    if (k === ' ') pressFire(performance.now());
    if (k >= '1' && k <= '6') wantPose = POSES[Number(k) - 1];
    // 躲的时候 ↑ ↓ 一级一级换姿势（狙的时候 ↑ ↓ 是移动准星，在每帧里处理）
    const v = driver.view(performance.now());
    if (v && roleOf(v) === 'hider' && me && !event.repeat && ['arrowup', 'w', 'arrowdown', 's'].includes(k)) {
      const i = POSES.indexOf(wantPose ?? me.pose) + (k === 'arrowup' || k === 'w' ? -1 : 1);
      wantPose = POSES[clamp(i, 0, POSES.length - 1)];
    }
  }, window);
  shell.on('keyup', (event) => keys.delete(event.key.toLowerCase()), window);
  shell.on('blur', () => { keys.clear(); holds.clear(); }, window);

  // 躲的人看对方的准星：平滑跟随，同时记下走过的路
  function trackAim(v, role, now, dt) {
    if (role !== 'hider' || !v.aim || (v.phase !== 'hide' && v.phase !== 'aim')) { rivalAim = null; trail = []; return; }
    if (!rivalAim) { rivalAim = { ...v.aim }; trail = [{ ...rivalAim, t: now }]; return; }
    const k = driver.local ? 1 : Math.min(1, dt * 16);
    rivalAim = { x: rivalAim.x + (v.aim.x - rivalAim.x) * k, y: rivalAim.y + (v.aim.y - rivalAim.y) * k };
    const tip = trail.at(-1);
    if (!tip || Math.hypot(rivalAim.x - tip.x, rivalAim.y - tip.y) > 1.2) trail.push({ ...rivalAim, t: now });
    while (trail.length && (now - trail[0].t > TRAIL_MS || trail.length > 240)) trail.shift();
  }

  // ---- 每帧：推进规则、处理输入、上报 ----
  function step(now, dt, v) {
    driver.update(now);
    // 联机时对手离开（服务端判了胜负）后就别再发动作了，否则每一下都会弹「本局已结束」
    const role = roleOf(v), live = v.status === 'playing' && (v.phase === 'hide' || v.phase === 'aim') && !online?.result.over;
    if (v.turn !== lastTurn) {
      lastTurn = v.turn;
      if (v.turn > 0) turnBanner = { text: role === 'sniper' ? '你来狙！' : '你来躲！', sub: role === 'sniper' ? '对手看得见你的准星，可以声东击西' : '盯住红色准星，别让它对上你', at: now };
      me = role === 'hider' && v.body ? { ...v.body } : null;
      sentKey = '';
      aim = { x: WALL.W / 2, y: 60 };
      rivalAim = null; trail = []; downAt = 0; shownX = null;
      walkTo = null; wantPose = null; holds.clear(); drag = null;
    }
    if (role === 'hider' && live && me) {
      let dir = 0;
      if (keys.has('arrowleft') || keys.has('a')) dir -= 1;
      if (keys.has('arrowright') || keys.has('d')) dir += 1;
      for (const d of holds.values()) dir += d;
      dir = Math.sign(dir);
      if (!dir && walkTo !== null && Math.abs(walkTo - me.x) > 1.5) dir = Math.sign(walkTo - me.x);
      if (dir) {
        let nx = me.x + dir * SPEED[me.pose] * dt;
        if (walkTo !== null && !holds.size && Math.sign(walkTo - nx) !== dir) nx = walkTo;
        me.x = clamp(nx, RULES.EDGE, WALL.W - RULES.EDGE);
        me.face = dir;
      }
      if (wantPose && wantPose !== me.pose && (me.cool ?? 0) <= 0) { me.pose = wantPose; me.cool = RULES.POSE_COOLDOWN; sound.click(); }
      wantPose = null;
      me.cool = Math.max(0, (me.cool ?? 0) - dt * 1000);
      const key = `${me.x.toFixed(1)}|${me.pose}`;
      let truth = driver.view(now).body;
      // 联机时服务端可能因为换姿势冷却没认：过一会儿再报一次
      const stale = truth && truth.pose !== me.pose && now - sentAt > 250;
      if ((key !== sentKey || stale) && (driver.local || now - sentAt >= SEND_EVERY || !sentKey.endsWith(me.pose) || stale)) {
        sentKey = key; sentAt = now;
        driver.send({ type: 'move', x: me.x, pose: me.pose }, now);
        truth = driver.view(now).body;
      }
      // 单机：规则就在本地，直接以它为准；联机：差得多（被服务端截断）才拉回来
      if (truth && driver.local) { me.x = truth.x; me.pose = truth.pose; }
      else if (truth && Math.abs(truth.x - me.x) > 24) me.x = truth.x;
    }
    if (role === 'sniper' && live) {
      const speed = 140 * dt;
      if (keys.has('arrowleft') || keys.has('a')) aim.x -= speed;
      if (keys.has('arrowright') || keys.has('d')) aim.x += speed;
      if (keys.has('arrowup') || keys.has('w')) aim.y += speed;
      if (keys.has('arrowdown') || keys.has('s')) aim.y -= speed;
      aim = { x: clamp(aim.x, 0, WALL.W), y: clamp(aim.y, 0, WALL.H) };
      const key = `${aim.x.toFixed(1)}|${aim.y.toFixed(1)}`;
      if (key !== sentKey && (driver.local || now - sentAt >= SEND_EVERY)) { sentKey = key; sentAt = now; driver.send({ type: 'aim', x: aim.x, y: aim.y }, now); }
    }
    if (live) {
      if (role === 'sniper') driver.show?.(v, { aim: { x: Math.round(aim.x * 10) / 10, y: Math.round(aim.y * 10) / 10 } }, now);
      else if (me) driver.show?.(v, { body: exposedParts(me, v.holes, MAPS[v.map]).length ? { x: Math.round(me.x * 10) / 10, pose: me.pose, face: me.face } : null }, now);
    }
    trackAim(v, role, now, dt);
    // 新的一枪：洞口碎屑、命中飘字、声音
    if (v.shotCount < lastShotN) lastShotN = 0;
    if (v.shotCount > lastShotN) {
      for (const s of v.shots.filter((q) => q.n > lastShotN)) {
        if (role === 'hider') sound.shot(true);
        const label = s.steel ? '铛！' : s.part === 'head' ? '爆头！' : s.part ? `-${s.damage}` : '';
        if (s.steel) sound.clank(); else if (s.part) sound.hit(s.part === 'head'); else sound.thud();
        for (let i = 0; i < (s.steel ? 10 : 14); i += 1) {
          const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 90;
          fx.push({ kind: s.steel ? 'spark' : 'chip', x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 40, r: 1 + Math.random() * 2, turn: a, at: now, life: 500 + Math.random() * 400 });
        }
        fx.push({ kind: 'ring', x: s.x, y: s.y, at: now, life: 260 });
        if (!s.steel) for (let i = 0; i < 4; i += 1) fx.push({ kind: 'smoke', x: s.x, y: s.y, vx: (Math.random() - 0.5) * 24, vy: 8 + Math.random() * 16, r: 6 + Math.random() * 7, at: now, life: 700 + Math.random() * 500 });
        if (label) fx.push({ kind: 'label', text: label, big: s.part === 'head', x: clamp(s.x, 30, WALL.W - 30), y: s.y + 14, at: now, life: 1300, color: s.steel ? '#ffe27a' : '#ff6474' });
        if (role === 'sniper') fx.push({ kind: 'shell', x: 0, y: 0, vx: 90 + Math.random() * 40, vy: 150, at: now, life: 900 });
        if (s.part) { hitFlash = 1; shake = s.part === 'head' ? 1 : 0.6; if (v.hp[v.hider] <= 0 || s.part === 'head') downAt = now + 160; }
        else shake = Math.max(shake, role === 'sniper' ? 0.25 : 0.35);
      }
      lastShotN = v.shotCount;
    }
    if (live && v.phase === 'hide') {
      const sec = Math.ceil(v.left / 1000);
      if (sec !== lastBeep && sec <= 3 && sec > 0) { lastBeep = sec; sound.beep(false); }
    } else lastBeep = -1;
  }

  // ---- 画面：场景 ----
  function wallImage(v) {
    const key = `${v.map}|${v.holes.length}|${v.holes.at(-1)?.x ?? ''}|${v.hider}`;
    if (wallCache.key !== key) wallCache = { key, canvas: wallFront(MAPS[v.map], v.holes) };
    return wallCache.canvas;
  }
  // 整景底图按当前布局和清晰度画一次存起来
  function backdrop(kind, map) {
    const unit = shell.unit, key = `${kind}|${map.id}|${L.W}x${L.H}|${unit.toFixed(2)}`;
    if (!backdrops.has(key)) {
      if (backdrops.size >= 2) backdrops.delete(backdrops.keys().next().value);
      const c = document.createElement('canvas');
      c.width = Math.round(L.W * unit); c.height = Math.round(L.view.h * unit);
      const g = c.getContext('2d'); g.scale(unit, unit);
      (kind === 'in' ? paintInterior : paintExterior)(g, { ...L, H: L.view.h }, map);
      backdrops.set(key, c);
    }
    return backdrops.get(key);
  }
  function drawBody(ctx, v, now) {
    const own = v.seat === v.hider && me && v.phase !== 'reveal' && v.phase !== 'over';
    if (!own && !v.body) { seenX = null; return null; }
    // 联机时对方的位置一格一格地来：透过洞口看到的人平滑跟过去，不一跳一跳
    if (!own) { const x = v.body.x; seenX = seenX === null || driver.local || Math.abs(x - seenX) > 40 ? x : seenX + (x - seenX) * 0.25; }
    const body = own ? me : { ...v.body, x: seenX };
    const fall = downAt && now > downAt ? Math.min(1, (now - downAt) / 480) ** 2 : 0;
    ctx.save();
    ctx.translate(sx(body.x), L.gy); ctx.scale(L.s, L.s);
    drawDummy(ctx, body, v.hider === v.seat ? SEATS.me : SEATS.rival, { step: gait, moving: moving > 0, flash: hitFlash, squash: hitFlash * 0.6, fall, scared: hitFlash > 0 || fall > 0 || threatened(body) || exposedParts(body, v.holes, MAPS[v.map]).length > 0 });
    ctx.restore();
    return body;
  }
  const topOf = (body) => Math.max(...bodyParts(body).map((p) => p.y + (p.r ?? p.h)));
  const threatened = (body) => Boolean(rivalAim && body && bodyParts(body).some((p) => {
    const cx = p.kind === 'circle' ? p.x : clamp(rivalAim.x, p.x, p.x + p.w), cy = p.kind === 'circle' ? p.y : clamp(rivalAim.y, p.y, p.y + p.h);
    return Math.hypot(rivalAim.x - cx, rivalAim.y - cy) < (p.r ?? 0) + 16;
  }));
  function drawOutside(ctx, v, now, showBody) {
    const map = MAPS[v.map], top = L.gy - WALL.H * L.s, w = WALL.W * L.s, h = WALL.H * L.s;
    ctx.drawImage(backdrop('out', map), 0, 0, L.W, L.view.h);
    ctx.drawImage(roomBehind(map.style), L.ox, top, w, h);
    if (showBody) drawBody(ctx, v, now);
    ctx.drawImage(wallImage(v), L.ox, top, w, h);
    ctx.fillStyle = '#05030a66'; ctx.fillRect(L.ox, L.gy - 1.5 * L.s, w, 3 * L.s);
    paintLamps(ctx, L, map, 0.93 + Math.sin(now / 130) * 0.03 + Math.sin(now / 47) * 0.02);
    motes(ctx, now, THEMES[map.style].accent, top);
  }
  function motes(ctx, now, color, top) {
    if (calm()) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = color;
    for (let i = 0; i < 16; i += 1) {
      const x = (hash(i, 1) * L.W + now * (0.004 + hash(i, 2) * 0.008)) % L.W, y = top - 30 + hash(i, 3) * (L.view.h - top + 20) + Math.sin(now / 900 + i) * 8;
      ctx.globalAlpha = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(now / 420 + i * 2.1));
      ctx.beginPath(); ctx.arc(x, y, 0.8 + hash(i, 4) * 1.1, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawInside(ctx, v, now) {
    const map = MAPS[v.map];
    ctx.drawImage(backdrop('in', map), 0, 0, L.W, L.view.h);
    paintOpenings(ctx, L, map, v.holes, now);
    const body = drawBody(ctx, v, now);
    // 人挡住的洞口再描一圈：自己挡在哪个洞前面一眼就能看见
    if (body) {
      ctx.save(); ctx.strokeStyle = '#fff2b8b0'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
      for (const h of v.holes) if (Math.abs(h.x - body.x) < 60) { ctx.beginPath(); ctx.arc(sx(h.x), sy(h.y), h.r * L.s, 0, TAU); ctx.stroke(); }
      for (const w of map.windows) if (Math.abs(w.x + w.w / 2 - body.x) < 80) ctx.strokeRect(sx(w.x), sy(w.y + w.h), w.w * L.s, w.h * L.s);
      ctx.restore();
    }
  }
  // 对方的准星和刚才走过的路。躲藏阶段还不能开枪，用橙色；开枪阶段变红。
  function drawRivalAim(ctx, v, now) {
    if (!rivalAim) return;
    const hot = v.phase === 'aim', color = hot ? '#ff3350' : '#ffb03a', k = Math.sqrt(L.s);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = [...trail, { ...rivalAim, t: now }];
    for (const [width, alpha, tint] of [[11, 0.22, color], [4, 0.95, color], [1.3, 0.9, '#fff1e6']]) {
      ctx.strokeStyle = tint;
      for (let i = 1; i < path.length; i += 1) {
        const life = Math.max(0, 1 - (now - path[i].t) / TRAIL_MS);
        ctx.globalAlpha = alpha * life ** 1.3; ctx.lineWidth = width * k * (0.3 + 0.7 * life);
        ctx.beginPath(); ctx.moveTo(sx(path[i - 1].x), sy(path[i - 1].y)); ctx.lineTo(sx(path[i].x), sy(path[i].y)); ctx.stroke();
      }
    }
    const x = sx(rivalAim.x), y = sy(rivalAim.y), r = (13 + (hot ? Math.sin(now / 90) * 1.2 : 0)) * k;
    ctx.globalAlpha = 1;
    const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4); halo.addColorStop(0, `${color}99`); halo.addColorStop(1, `${color}00`);
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, TAU); ctx.fill();
    for (const [lw, c] of [[4.4, '#1a060caa'], [2, color]]) {
      ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * r * 0.55, y + dy * r * 0.55); ctx.lineTo(x + dx * r * 1.5, y + dy * r * 1.5); }
      ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2 * k, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 头顶提醒：从洞或窗口露出来了 / 被准星对上了
  function drawAlert(ctx, v, now) {
    if (!me) return;
    const shown = exposedParts(me, v.holes, MAPS[v.map]).length > 0, aimed = v.phase === 'aim' && threatened(me);
    if (!shown && !aimed) return;
    const label = aimed ? '被瞄准了！' : '露出来了', w = 78;
    const x = clamp(sx(me.x), w / 2 + 6, L.W - w / 2 - 6), y = Math.max(L.wide ? 98 : 104, sy(topOf(me) + 14) - Math.sin(now / 130) * 2);
    ctx.save(); ctx.shadowColor = '#000a'; ctx.shadowBlur = 8;
    ctx.fillStyle = aimed ? '#f12c48' : '#e8802a'; roundRect(ctx, x - w / 2, y - 12, w, 23, 7); ctx.fill();
    ctx.shadowBlur = 0; ctx.beginPath(); ctx.moveTo(x - 5, y + 10); ctx.lineTo(x + 5, y + 10); ctx.lineTo(x, y + 17); ctx.fill(); ctx.restore();
    text(ctx, label, x, y, { size: 12 });
  }
  function drawScope(ctx, v, now) {
    const ax = sx(aim.x), ay = sy(aim.y) - recoil * 12, R = L.scope;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, L.W, L.view.h); ctx.arc(ax, ay, R, 0, TAU, true);
    ctx.fillStyle = '#060914a8'; ctx.fill(); ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(ax, ay, R, 0, TAU); ctx.clip();
    ctx.translate(ax, ay); ctx.scale(ZOOM, ZOOM); ctx.translate(-sx(aim.x), -sy(aim.y));
    drawOutside(ctx, v, now, true);
    drawFx(ctx, now);
    ctx.restore();
    ctx.save();
    // 镜片：四周压暗、冷色边、一道反光
    let g = ctx.createRadialGradient(ax, ay, R * 0.55, ax, ay, R); g.addColorStop(0, '#02061000'); g.addColorStop(0.8, '#02061066'); g.addColorStop(1, '#020610ee');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, ay, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#9fe8ff30'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ax, ay, R * 0.88, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
    g = ctx.createLinearGradient(ax - R, ay - R, ax + R, ay + R); g.addColorStop(0, '#79839a'); g.addColorStop(0.3, '#262c3b'); g.addColorStop(0.7, '#0c0f18'); g.addColorStop(1, '#4b5468');
    ctx.strokeStyle = '#04060c'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(ax, ay, R + 4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(ax, ay, R + 4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(ax, ay, R + 7, 0, TAU); ctx.stroke();
    // 分划：先垫一层亮边，砖墙和夜空上都看得清
    for (const [c, extra] of [['#ffffff38', 1.6], ['#05070c', 0]]) {
      ctx.strokeStyle = c; ctx.lineWidth = 1 + extra; ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(ax + dx * 7, ay + dy * 7); ctx.lineTo(ax + dx * R, ay + dy * R);
        for (let k = 1; k <= 3; k += 1) { const d = k * R * 0.2 + 4; ctx.moveTo(ax + dx * d - dy * 4, ay + dy * d - dx * 4); ctx.lineTo(ax + dx * d + dy * 4, ay + dy * d + dx * 4); }
      }
      ctx.stroke();
      ctx.lineWidth = 3 + extra; ctx.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) { ctx.moveTo(ax + dx * R * 0.76, ay + dy * R * 0.76); ctx.lineTo(ax + dx * R, ay + dy * R); } ctx.stroke();
    }
    ctx.shadowColor = '#ff2b45'; ctx.shadowBlur = 7; ctx.fillStyle = '#ff4a5e'; ctx.beginPath(); ctx.arc(ax, ay, 2.1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function stepFx(now, dt) {
    fx = fx.filter((f) => now - f.at < f.life);
    for (const f of fx) {
      if (f.vx === undefined) continue;
      f.vy -= (f.kind === 'smoke' ? 0 : f.kind === 'shell' ? 420 : 260) * dt; f.x += f.vx * dt; f.y += f.vy * dt;
      if ((f.kind === 'chip' || f.kind === 'spark') && f.y < 0) { f.y = 0; f.vy *= -0.3; f.vx *= 0.6; }
    }
  }
  function drawFx(ctx, now) {
    for (const f of fx) {
      const t = (now - f.at) / f.life, x = sx(f.x), y = sy(f.y);
      ctx.save();
      if (f.kind === 'label') {
        const pop = 1 + Math.max(0, 0.18 - t) * 3; ctx.globalAlpha = Math.min(1, (1 - t) * 3);
        ctx.translate(x, y - t * 26 * L.s); ctx.scale(pop, pop); ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `900 ${f.big ? 30 : 21}px Manrope, system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = '#1a0710'; ctx.strokeText(f.text, 0, 0); ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0);
      } else if (f.kind === 'smoke') {
        const r = f.r * L.s * (0.6 + t * 1.6), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#d8cbc0'); g.addColorStop(1, '#d8cbc000');
        ctx.globalAlpha = 0.42 * (1 - t); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      } else if (f.kind === 'ring') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - t; const r = (6 + t * 26) * L.s, g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#fff3c0'); g.addColorStop(0.4, '#ff9d3d99'); g.addColorStop(1, '#ff6a2a00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      } else if (f.kind !== 'shell') {
        ctx.globalAlpha = 1 - t * t; ctx.translate(x, y); ctx.rotate(f.turn + t * 9); const r = f.r * L.s;
        if (f.kind === 'spark') { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffd96a'; ctx.fillRect(-r * 2, -0.6, r * 4, 1.2); } else { ctx.fillStyle = f.r > 2 ? '#c78a62' : '#7c4d38'; ctx.fillRect(-r, -r * 0.7, r * 2, r * 1.4); }
      }
      ctx.restore();
    }
  }
  // 抛出的弹壳：在画面坐标里，从开火键旁边蹦出来
  function drawShells(ctx, now) {
    for (const f of fx) if (f.kind === 'shell') {
      const t = (now - f.at) / f.life; ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 4);
      ctx.translate((L.wide ? L.W - 130 : L.W * 0.62) - f.x, (L.wide ? L.H - 40 : L.gy + 6) - f.y); ctx.rotate(t * 14); cartridge(ctx, -3, -8, 1, false); ctx.restore();
    }
  }

  // ---- 画面：HUD 和按键 ----
  const FACE = 'Manrope, system-ui, sans-serif';
  function glass(ctx, x, y, w, h, r, { fill = '#0b1122d9', line = '#ffffff24' } = {}) {
    roundRect(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.stroke();
  }
  // 子弹：弹头 + 弹壳，打掉的只剩轮廓
  function cartridge(ctx, x, y, k = 1, tip = true, on = true) {
    ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, 6); if (tip) ctx.quadraticCurveTo(0.4, 1.5, 3, 0); else ctx.lineTo(0, 5); ctx[tip ? 'quadraticCurveTo' : 'lineTo'](...(tip ? [5.6, 1.5, 6, 6] : [6, 5])); ctx.lineTo(6, 16); ctx.closePath();
    if (!on) { ctx.strokeStyle = '#ffffff40'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore(); return; }
    const g = ctx.createLinearGradient(0, 0, 6, 0); g.addColorStop(0, '#a86a1c'); g.addColorStop(0.35, '#ffe39a'); g.addColorStop(1, '#a4651a'); ctx.fillStyle = g; ctx.fill();
    if (tip) { ctx.fillStyle = '#c65a34'; ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(0.4, 1.5, 3, 0); ctx.quadraticCurveTo(5.6, 1.5, 6, 6); ctx.fill(); }
    ctx.fillStyle = '#0005'; ctx.fillRect(0, 14, 6, 0.9); ctx.restore();
  }
  function fighter(ctx, v, seat, right) {
    const w = L.hudW, h = 44, y = 9, x = right ? L.W - w - 9 : 9, mine = seat === v.seat, pal = mine ? SEATS.me : SEATS.rival, hp = v.hp[seat];
    const sniping = seat === v.sniper;
    glass(ctx, x, y, w, h, 12, { line: `${pal.base}88` });
    const cx = right ? x + w - 23 : x + 23, cy = y + h / 2;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 17, 0, TAU); const bg = ctx.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, pal.dark); bg.addColorStop(1, '#0a0e1a'); ctx.fillStyle = bg; ctx.fill(); ctx.clip();
    ctx.translate(cx, cy + 108 * 1.25 + 3); ctx.scale(1.25, 1.25); drawDummy(ctx, { x: 0, pose: 'stand', face: right ? -1 : 1 }, pal, { scared: hp <= 30 }); ctx.restore();
    ctx.strokeStyle = pal.base; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, TAU); ctx.stroke();
    const bx = right ? x + 10 : x + 47, bw = w - 57, name = mine ? '你' : online ? '对手' : L.wide ? `电脑·${BOT_LEVELS[level].label}` : '电脑';
    text(ctx, name, right ? bx + bw : bx, y + 14, { size: 12, align: right ? 'right' : 'left', font: FACE });
    ctx.font = `800 12px ${FACE}`; const nw = ctx.measureText(name).width + 6, tag = sniping ? '狙' : '躲';
    const tx = right ? bx + bw - nw - 17 : bx + nw; roundRect(ctx, tx, y + 7, 17, 14, 4); ctx.fillStyle = sniping ? '#e23c50' : '#2c7f97'; ctx.fill(); text(ctx, tag, tx + 8.5, y + 14.5, { size: 9.5 });
    text(ctx, `${hp}`, right ? bx : bx + bw, y + 14, { size: 15, weight: 900, color: hp <= 30 ? '#ff7a86' : '#fff', align: right ? 'left' : 'right' });
    // 十格血条，每格 10 点
    const gap = 2, cw = (bw - gap * 9) / 10;
    for (let i = 0; i < 10; i += 1) {
      const k = right ? 9 - i : i, full = hp > i * 10; roundRect(ctx, bx + k * (cw + gap), y + 26, cw, 9, 2);
      if (full) { const g = ctx.createLinearGradient(0, y + 26, 0, y + 35); g.addColorStop(0, hp <= 30 ? '#ffb0a6' : pal.light); g.addColorStop(0.45, hp <= 30 ? '#f2384e' : pal.base); g.addColorStop(1, hp <= 30 ? '#8f1c30' : pal.dark); ctx.fillStyle = g; } else ctx.fillStyle = '#ffffff17';
      ctx.fill();
    }
  }
  function drawHud(ctx, v) {
    const role = roleOf(v), cx = L.W / 2, cy = 31, R = L.wide ? 26 : 23, sec = Math.ceil(v.left / 1000), timed = v.phase === 'hide' || v.phase === 'aim';
    const shade = ctx.createLinearGradient(0, 0, 0, 110); shade.addColorStop(0, '#050814cc'); shade.addColorStop(1, '#05081400'); ctx.fillStyle = shade; ctx.fillRect(0, 0, L.W, 110);
    fighter(ctx, v, v.seat, false); fighter(ctx, v, 1 - v.seat, true);
    // 中间的倒计时环
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fillStyle = '#0b1122f0'; ctx.fill(); ctx.strokeStyle = '#ffffff1f'; ctx.lineWidth = 4; ctx.stroke();
    const urgent = timed && sec <= 3, tone = urgent ? '#ff4358' : v.phase === 'aim' ? '#ff9f43' : '#5fe0ee';
    if (timed) { ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(v.left / phaseMs[v.phase], 0, 1)); ctx.strokeStyle = tone; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt'; }
    text(ctx, timed ? `${sec}` : '—', cx, cy - 3, { size: 20, weight: 900, color: urgent ? '#ff7a88' : '#fff' });
    text(ctx, `${Math.max(1, v.turn)}/${v.turns}`, cx, cy + 13, { size: 8.5, color: '#a9b4d0' });
    let line = '';
    if (v.phase === 'ready') line = '等待开局……';
    else if (v.phase === 'hide') line = role === 'sniper' ? (v.body ? '看到人了，记住位置！' : '对手正在藏，盯住窗口和破洞') : '快藏好！盯住对方的准星';
    else if (v.phase === 'aim') line = role === 'sniper' ? '开枪！' : '躲开红色准星';
    else if (v.phase === 'reveal') line = lastLine(v);
    else line = v.winner === null ? '平局' : v.winner === v.seat ? '你赢了！' : `${rivalName()}赢了`;
    // 状态条：身份 + 提示 + 子弹
    const ammo = role === 'sniper' && timed;
    ctx.font = `800 12px ${FACE}`;
    const w = ctx.measureText(line).width + 24 + (ammo ? 44 : 0), y = 61, x = L.wide ? cx - w / 2 : 10;
    glass(ctx, x, y, w, 26, 13, { fill: role === 'sniper' ? '#3a1224e0' : '#0d3140e0', line: role === 'sniper' ? '#ff6a7c66' : '#5fe0ee66' });
    text(ctx, line, x + 12, y + 13.5, { size: 12, align: 'left' });
    if (ammo) for (let i = 0; i < RULES.BULLETS; i += 1) cartridge(ctx, x + w - 44 + i * 12, y + 5, 1, true, i < v.bullets);
    speaker(ctx);
  }
  function speaker(ctx) {
    const { x, y, w, h } = L.mute; glass(ctx, x, y, w, h, 9);
    ctx.save(); ctx.translate(x + w / 2 - 1, y + h / 2); ctx.fillStyle = ctx.strokeStyle = sound.on ? '#e9f0ff' : '#8b95b0'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -3); ctx.lineTo(-4.5, -3); ctx.lineTo(0, -7); ctx.lineTo(0, 7); ctx.lineTo(-4.5, 3); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); if (sound.on) { ctx.arc(1, 0, 4.4, -0.9, 0.9); ctx.moveTo(6.2, -6); ctx.arc(1, 0, 8, -0.85, 0.85); } else { ctx.moveTo(4, -3.5); ctx.lineTo(10, 3.5); ctx.moveTo(10, -3.5); ctx.lineTo(4, 3.5); } ctx.stroke(); ctx.restore();
  }
  function lastLine(v) {
    const l = v.last;
    if (!l) return '';
    const mine = l.sniper === v.seat;
    if (l.reason === 'hit') return mine ? `打中了！对手 -${l.damage}` : `被打中了 -${l.damage}`;
    if (l.reason === 'miss') return mine ? '三枪都没中，换边' : '躲过去了！换边';
    return mine ? '时间到，换边' : '对手没开枪，换边';
  }
  function drawControls(ctx, v) {
    const role = roleOf(v), live = v.status === 'playing' && (v.phase === 'hide' || v.phase === 'aim');
    if (!L.wide) {
      const g = ctx.createLinearGradient(0, L.panel, 0, L.H); g.addColorStop(0, '#1b2440'); g.addColorStop(1, '#0a0e1c'); ctx.fillStyle = g; ctx.fillRect(0, L.panel, L.W, L.H - L.panel);
      ctx.fillStyle = THEMES[MAPS[v.map].style].accent; ctx.globalAlpha = 0.75; ctx.fillRect(0, L.panel, L.W, 2); ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff14'; ctx.fillRect(0, L.panel + 2, L.W, 1);
    } else { const g = ctx.createLinearGradient(0, L.H - 90, 0, L.H); g.addColorStop(0, '#05081400'); g.addColorStop(1, '#050814d0'); ctx.fillStyle = g; ctx.fillRect(0, L.H - 90, L.W, 90); }
    ctx.save();
    ctx.globalAlpha = live ? 1 : 0.4;
    if (role === 'sniper') drawTrigger(ctx, v); else drawMoves(ctx);
    ctx.restore();
    const where = `${MAPS[v.map].name} · ${online ? '联机对战' : `对电脑（${BOT_LEVELS[level].label}）`}`;
    if (L.wide) text(ctx, where, 14, 68, { size: 11, color: '#e4eaff', align: 'left', shadow: '#000c' });
    else text(ctx, where, L.W / 2, L.H - 11, { size: 10.5, color: '#8b97b8' });
  }
  function drawTrigger(ctx, v) {
    const { x, y, r } = L.fire, ready = v.phase === 'aim' && v.bullets > 0, down = recoil * 4;
    if (L.pad) {
      const p = L.pad, touch = drag?.mode === 'aim';
      glass(ctx, p.x, p.y, p.w, p.h, 18, { fill: '#070b18', line: touch ? '#5fe0ee' : '#ffffff24' });
      ctx.save(); roundRect(ctx, p.x, p.y, p.w, p.h, 18); ctx.clip(); ctx.strokeStyle = '#5fe0ee1f'; ctx.lineWidth = 1;
      for (let i = p.x + p.w / 2 % 22; i < p.x + p.w; i += 22) { ctx.beginPath(); ctx.moveTo(i, p.y); ctx.lineTo(i, p.y + p.h); ctx.stroke(); }
      for (let i = p.y + p.h / 2 % 22; i < p.y + p.h; i += 22) { ctx.beginPath(); ctx.moveTo(p.x, i); ctx.lineTo(p.x + p.w, i); ctx.stroke(); }
      // 雷达式的小地图：准星现在在墙上哪个位置
      const mx = p.x + 12 + aim.x / WALL.W * (p.w - 24), my = p.y + p.h - 12 - aim.y / WALL.H * (p.h - 24);
      ctx.strokeStyle = '#5fe0ee66'; ctx.beginPath(); ctx.moveTo(mx, p.y); ctx.lineTo(mx, p.y + p.h); ctx.moveTo(p.x, my); ctx.lineTo(p.x + p.w, my); ctx.stroke();
      ctx.strokeStyle = '#8ff0f7'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 9, 0, TAU); ctx.stroke(); ctx.restore();
      if (!touch) { text(ctx, '按住拖动瞄准', p.x + p.w / 2, p.y + p.h - 16, { size: 13, color: '#dfe8ffd0' }); }
    }
    ctx.beginPath(); ctx.arc(x, y + 5, r, 0, TAU); ctx.fillStyle = ready ? '#5e0f1e' : '#1a2032'; ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4 + down, r * 0.1, x, y + down, r); g.addColorStop(0, ready ? '#ff9a92' : '#66708a'); g.addColorStop(0.5, ready ? '#e8354c' : '#3c465f'); g.addColorStop(1, ready ? '#a3172f' : '#252d42');
    ctx.beginPath(); ctx.arc(x, y + down, r, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = ready ? '#ffc2b8' : '#ffffff30'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = '#ffffff30'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(x, y + down, r * 0.8, 0, TAU); ctx.stroke();
    text(ctx, '开火', x, y + down - r * 0.1, { size: r * 0.42, weight: 900, shadow: '#0007' });
    text(ctx, ready ? `剩 ${v.bullets} 发` : v.phase === 'hide' ? '等待' : '空仓', x, y + down + r * 0.36, { size: Math.max(9.5, r * 0.2), color: '#ffffffd8' });
    if (L.wide) text(ctx, touchy ? '按住画面拖动瞄准' : '鼠标瞄准、点击开火 · 方向键微调、空格开火', L.W / 2, L.H - 22, { size: 11, color: '#c7d1ecb8' });
  }
  function drawMoves(ctx) {
    const cool = me?.cool ?? 0;
    for (const b of L.poses) {
      const on = me?.pose === b.pose;
      const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h); g.addColorStop(0, on ? '#36c9de' : '#2a3556'); g.addColorStop(1, on ? '#13788f' : '#161e37');
      roundRect(ctx, b.x, b.y, b.w, b.h, 13); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = on ? '#b3f7ff' : '#ffffff24'; ctx.lineWidth = on ? 1.6 : 1; ctx.stroke();
      // 图标就是缩小的木头人，按各姿势的外框居中
      const parts = bodyParts({ x: 0, pose: b.pose }), x0 = Math.min(...parts.map((p) => p.x - (p.r ?? 0))), x1 = Math.max(...parts.map((p) => p.x + (p.r ?? p.w))), room = b.w * 0.5;
      const k = Math.min((b.h - 8) / topOf({ x: 0, pose: b.pose }), room / (x1 - x0), 0.72);
      ctx.save(); ctx.translate(b.x + 4 + room / 2 - (x0 + x1) / 2 * k, b.y + b.h / 2 + topOf({ x: 0, pose: b.pose }) * k / 2); ctx.scale(k, k); drawDummy(ctx, { x: 0, pose: b.pose, face: 1 }, SEATS.me); ctx.restore();
      const tx = b.x + b.w * 0.75;
      text(ctx, POSE_NAMES[b.pose], tx, b.y + b.h * 0.38, { size: L.wide ? 14 : 15.5, weight: 900 });
      text(ctx, { stand: '跑得快', side: '身形窄', bend: '头前探', crouch: '矮一截', curl: '最小', prone: '贴地爬' }[b.pose], tx, b.y + b.h * 0.74, { size: L.wide ? 8.5 : 9.5, color: on ? '#e2fbff' : '#9aa6c8' });
      if (cool > 0 && !on) { ctx.save(); roundRect(ctx, b.x, b.y, b.w, b.h, 13); ctx.clip(); ctx.fillStyle = '#060914a0'; ctx.fillRect(b.x, b.y, b.w * Math.min(1, cool / RULES.POSE_COOLDOWN), b.h); ctx.restore(); }
    }
    for (const b of L.moves) {
      const held = [...holds.values()].includes(b.dir) || (b.dir < 0 ? keys.has('arrowleft') || keys.has('a') : keys.has('arrowright') || keys.has('d'));
      roundRect(ctx, b.x, b.y + 4, b.w, b.h - 4, 18); ctx.fillStyle = '#070b17'; ctx.fill();
      const y = b.y + (held ? 3 : 0), h = b.h - 5, g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, held ? '#36c9de' : '#33406a'); g.addColorStop(1, held ? '#13788f' : '#1a2342');
      roundRect(ctx, b.x, y, b.w, h, 18); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = held ? '#b3f7ff' : '#ffffff2e'; ctx.lineWidth = 1.2; ctx.stroke();
      const cx = b.x + b.w / 2, cy = y + h / 2, k = Math.min(1, h / 80);
      ctx.strokeStyle = held ? '#fff' : '#8ff0f7'; ctx.lineWidth = 7 * k; ctx.lineCap = ctx.lineJoin = 'round';
      for (const d of [-9, 7]) { ctx.globalAlpha *= d < 0 ? 0.5 : 2; ctx.beginPath(); ctx.moveTo(cx + b.dir * (d - 6) * k, cy - 15 * k); ctx.lineTo(cx + b.dir * (d + 8) * k, cy); ctx.lineTo(cx + b.dir * (d - 6) * k, cy + 15 * k); ctx.stroke(); }
    }
  }
  function drawBanner(ctx, v, now) {
    if (!turnBanner || now - turnBanner.at > 1700) return;
    const t = (now - turnBanner.at) / 1700, a = t < 0.12 ? t / 0.12 : t > 0.82 ? (1 - t) / 0.18 : 1, cy = Math.max(L.wide ? 124 : 128, L.gy - 200 * L.s), slide = (1 - Math.min(1, t / 0.12)) * 40;
    const role = roleOf(v), color = role === 'sniper' ? '#ff5068' : '#4fd9ea';
    ctx.save(); ctx.globalAlpha = a;
    const g = ctx.createLinearGradient(0, 0, L.W, 0); g.addColorStop(0, '#070b1800'); g.addColorStop(0.2, '#070b18ee'); g.addColorStop(0.8, '#070b18ee'); g.addColorStop(1, '#070b1800');
    ctx.fillStyle = g; ctx.fillRect(0, cy - 32, L.W, 64); ctx.fillStyle = color; ctx.globalAlpha = a * 0.8; ctx.fillRect(L.W * 0.2, cy - 32, L.W * 0.6, 1.6); ctx.fillRect(L.W * 0.2, cy + 30.4, L.W * 0.6, 1.6); ctx.globalAlpha = a;
    text(ctx, turnBanner.text, L.W / 2 - slide, cy - 8, { size: 26, weight: 900, color, shadow: '#000a' });
    text(ctx, turnBanner.sub, L.W / 2 + slide, cy + 17, { size: 12, color: '#dfe6fa' });
    ctx.restore();
  }

  function endCard(v, forfeit = false) {
    if (ended) return;
    ended = true;
    const won = forfeit ? online.result.winner === v.seat : v.winner === v.seat, draw = !forfeit && v.winner === null;
    const why = forfeit ? (won ? '对手离开了房间' : '你离开了这一局') : v.reason === 'head' ? (won ? '一枪爆头！' : '被一枪爆头了') : v.reason === 'hp' ? (won ? '把对手的血打光了' : '血被打光了')
      : v.reason === 'draw' ? `${RULES.TURNS} 回合打完，血量一样` : `${RULES.TURNS} 回合打完，${won ? '你' : '对手'}剩的血多`;
    const lines = [why];
    if (!online) {
      const rec = stats[level] ?? { w: 0, l: 0, d: 0 };
      if (draw) rec.d += 1; else if (won) rec.w += 1; else rec.l += 1;
      stats = { ...stats, [level]: rec };
      SAVE.set({ ...SAVE.get({}), level, stats });
      lines.push(`对${BOT_LEVELS[level].label}电脑：${rec.w} 胜 ${rec.l} 负${rec.d ? ` ${rec.d} 平` : ''}`);
    }
    const buttons = online ? [{ label: '看看墙', ghost: true, action: () => shell.closeCard() }]
      : [{ label: '再来一局', action: () => begin() }, { label: '看看墙', ghost: true, action: () => shell.closeCard() }];
    setTimeout(() => {
      if (!shell.alive) return;
      shell.card({ title: draw ? '平局' : won ? '你赢了！' : online ? '对手获胜' : '电脑赢了', lines, buttons, tone: won ? 'won' : draw ? '' : 'lost' });
    }, 900);
    hud(v);
  }

  shell.render = (ctx, now) => {
    if (!driver) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let v = driver.view(now);
    if (!v) { ctx.fillStyle = '#0a0e1c'; ctx.fillRect(0, 0, L.W, L.H); text(ctx, '正在同步……', L.W / 2, L.H / 2, { size: 14, color: '#a9b4d0' }); shell.poke(200); return; }
    step(now, dt, v);
    v = driver.view(now);
    const role = roleOf(v);
    recoil = Math.max(0, recoil - dt * 6);
    hitFlash = Math.max(0, hitFlash - dt * 2.5);
    shake = Math.max(0, shake - dt * 3);
    cut = Math.max(0, cut - dt * 4);
    stepFx(now, dt);
    // 走路动画：位置在变就迈步
    const px = role === 'hider' && me ? me.x : v.body?.x ?? null;
    if (px !== null && shownX !== null && Math.abs(px - shownX) > 0.05) { gait += Math.abs(px - shownX) * 0.16; moving = 0.12; }
    moving = Math.max(0, moving - dt); shownX = px;
    const reveal = v.phase === 'reveal' || v.phase === 'over', indoors = role === 'hider' || reveal;
    if (inside !== null && inside !== indoors) cut = 1;
    inside = indoors;
    // 瞄准阶段狙击的人：镜外压暗、不画人，人只在瞄准镜里出现
    const scoped = role === 'sniper' && v.phase === 'aim' && v.status === 'playing';
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, L.W, L.view.h); ctx.clip();
    if (shake > 0 && !calm()) ctx.translate((Math.random() - 0.5) * 8 * shake, (Math.random() - 0.5) * 6 * shake);
    if (indoors) drawInside(ctx, v, now); else drawOutside(ctx, v, now, !scoped);
    if (role === 'hider' && (v.phase === 'hide' || v.phase === 'aim')) { drawRivalAim(ctx, v, now); drawAlert(ctx, v, now); }
    if (scoped) drawScope(ctx, v, now);
    else {
      if (role === 'sniper' && v.phase === 'hide') {
        const ax = sx(aim.x), ay = sy(aim.y);
        for (const [lw, c] of [[4, '#0008'], [1.8, '#ffb03a']]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(ax, ay, 12, 0, TAU); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(ax + dx * 7, ay + dy * 7); ctx.lineTo(ax + dx * 19, ay + dy * 19); } ctx.stroke(); }
      }
      drawFx(ctx, now);
    }
    if (cut > 0) { ctx.fillStyle = `rgba(4,6,14,${cut * 0.9})`; ctx.fillRect(-10, -10, L.W + 20, L.view.h + 20); }
    if (now < flashUntil && !calm()) { ctx.fillStyle = '#fff2cc80'; ctx.fillRect(-10, -10, L.W + 20, L.view.h + 20); }
    drawBanner(ctx, v, now);
    ctx.restore();
    drawControls(ctx, v);
    drawHud(ctx, v);
    drawShells(ctx, now);
    if (v.status === 'over') endCard(v);
    else if (online?.result.over) endCard(v, true);
    else if (Math.floor(now / 500) !== Math.floor((now - dt * 1000) / 500)) hud(v);
    shell.poke((v.status === 'over' || online?.result.over) && !fx.length && (!downAt || now - downAt > 700) ? 0 : 100);
  };

  // ---- 联机 ----
  let round = online?.round ?? 0;
  const offs = [];
  function onlineSync() {
    driver?.received?.();
    if (online.round !== round) { round = online.round; shell.closeCard(); resetView(); }
    const v = online.view;
    if (v && v.phase === 'ready' && !v.ready[online.seat]) online.send({ type: 'ready' });
    shell.poke();
  }
  if (online) offs.push(online.on('state', onlineSync), online.on('peer', onPeer), online.on('direct', (ms) => { if (ms === null) peerSeen = null; }));

  begin();
  if (online) onlineSync();

  return {
    get state() { return driver?.state ?? null; },
    get view() { return driver?.view(performance.now()) ?? null; },
    get aim() { return { ...aim }; },
    // 躲的人的头现在在哪（自己看得见时才有；单机直接读规则状态，测试用）
    get headSpot() { const b = driver?.state?.hider ?? this.view?.body; if (!b) return null; const { x, y } = bodyParts(b)[0]; return { x, y }; },
    // 躲的人屏幕上画着的：对方准星现在在哪、刚才走过哪些点
    get rivalAim() { return rivalAim ? { ...rivalAim } : null; },
    get trail() { return trail.map(({ x, y }) => ({ x, y })); },
    restart() { if (!online) begin(); },
    level() {
      if (online) return;
      level = LEVEL_IDS[(LEVEL_IDS.indexOf(level) + 1) % LEVEL_IDS.length];
      SAVE.set({ ...SAVE.get({}), level });
      begin();
      shell.toast(`电脑难度：${BOT_LEVELS[level].label}`, 1200, L.gy - 20);
    },
    // 测试用：某个控件或墙上某点在页面上的位置；瞄到某处开一枪；把当前阶段快进到下一阶段（只在单机有效）。
    locate(name) {
      const b = name === 'fire' ? { x: L.fire.x, y: L.fire.y, w: 0, h: 0 } : name === 'mute' ? L.mute : name === 'left' ? L.moves[0] : name === 'right' ? L.moves[1] : L.poses.find((p) => p.pose === name);
      return b ? shell.page(b.x + b.w / 2, b.y + b.h / 2) : null;
    },
    spot(x, y) { return shell.page(sx(x), sy(y)); },
    fireAt(x, y) { aim = { x, y }; lastFireAt = 0; return pressFire(performance.now()); },
    pauseBot(on = true) { if (driver?.local) driver.paused = on; },
    skip() { if (driver?.local) { const s = driver.state; s.phaseEnds = performance.now(); tick(s, performance.now()); shell.poke(); } },
    destroy() { offs.forEach((off) => off()); delete wrap.dataset.layout; shell.destroy(); }
  };
}
