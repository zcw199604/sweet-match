// 隔墙狙击（ARCADE 41）的美术：四张地图各有室外（狙击的人看）和室内（躲的人看）两景，全部画布手绘。
// 光照用「光照图」：先铺环境色，再把灯光加上去，整张正片叠底盖到画面上，所以墙、地、道具的明暗是一致的。
// 这里只管画，不管规则和输入。世界坐标同 wallshot-core.js：x 往右，y 从地面往上。
import { WALL, bodyParts } from './wallshot-core.js';

export const hash = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const TAU = Math.PI * 2;
const TEX = 6;                       // 墙面贴图：每个世界单位多少像素（瞄准镜放大后仍然清楚）
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const disc = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
const vgrad = (g, y0, y1, stops) => { const l = g.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => (Array.isArray(c) ? l.addColorStop(c[0], c[1]) : l.addColorStop(i / (stops.length - 1), c))); return l; };
const glow = (g, x, y, r, color, mid = 0.35) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, color); l.addColorStop(mid, `${color.slice(0, 7)}55`); l.addColorStop(1, `${color.slice(0, 7)}00`); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); };

export const THEMES = {
  brick: {
    sky: ['#070b24', '#1c2058', '#5a3a86', '#c4617f'], haze: '#d9708a', far: '#2b2760', mid: '#1b1b46', near: '#101130',
    ground: ['#2a2c4a', '#12132a'], ambient: '#6a6ba6', lamp: '#ffc98a', accent: '#ff5f8f', room: ['#141a30', '#4c6390'], inner: '#8d6a55'
  },
  plank: {
    sky: ['#2a1a4a', '#87386a', '#ee7a55', '#ffd08a'], haze: '#ffb873', far: '#8a3f62', mid: '#54284d', near: '#2c1733',
    ground: ['#5c4a36', '#221a1c'], ambient: '#a8788a', lamp: '#ffd590', accent: '#ffb14a', room: ['#161a30', '#566a96'], inner: '#8a5c34'
  },
  concrete: {
    sky: ['#0a2138', '#1f5674', '#6fa3a4', '#f5c08c'], haze: '#ffd2a0', far: '#3f7187', mid: '#24495f', near: '#122a3b',
    ground: ['#5b5347', '#211f22'], ambient: '#7f97ab', lamp: '#ffe2ac', accent: '#ffc531', room: ['#101b28', '#4f7086'], inner: '#8b8c88'
  },
  bamboo: {
    sky: ['#04161f', '#0b3a48', '#2c7a80', '#a9dcc4'], haze: '#b6e8cf', far: '#2f6f74', mid: '#174a50', near: '#0a2a30',
    ground: ['#33513f', '#0f1f1c'], ambient: '#66a095', lamp: '#ffab66', accent: '#8ff0b4', room: ['#0d1f26', '#417a78'], inner: '#7c8a4a'
  }
};

// 光照图：region 是要盖的矩形；lights = [{ x, y, r, color, sx }]
function light(g, { x, y, w, h }, ambient, lights) {
  const k = 0.25, c = canvasOf(w * k, h * k), l = c.getContext('2d');
  l.fillStyle = ambient; l.fillRect(0, 0, c.width, c.height);
  l.globalCompositeOperation = 'lighter';
  for (const p of lights) {
    l.save();
    l.translate((p.x - x) * k, (p.y - y) * k); l.scale(p.sx ?? 1, p.sy ?? 1);
    const q = l.createRadialGradient(0, 0, 0, 0, 0, p.r * k);
    q.addColorStop(0, p.color); q.addColorStop(0.45, `${p.color.slice(0, 7)}77`); q.addColorStop(1, `${p.color.slice(0, 7)}00`);
    l.fillStyle = q; disc(l, 0, 0, p.r * k); l.fill();
    l.restore();
  }
  g.save(); g.globalCompositeOperation = 'multiply'; g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h); g.restore();
}
let grainTile = null;
function grain(g, x, y, w, h, alpha) {
  if (!grainTile) {
    grainTile = canvasOf(160, 160);
    const n = grainTile.getContext('2d'), d = n.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) { const v = hash(i, 1) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    n.putImageData(d, 0, 0);
  }
  g.save(); g.globalAlpha *= alpha; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(grainTile, 'repeat');
  g.translate(x, y); g.scale(0.5, 0.5); g.fillRect(0, 0, w * 2, h * 2); g.restore();
}

// ---- 墙面材质（世界单位，y 往下）----
const MATERIAL = {
  brick(g, w, h, x0 = 0) {
    g.fillStyle = '#5d4a47'; g.fillRect(x0, 0, w, h);
    for (let row = 0, y = 0; y < h; row += 1, y += 10) for (let x = x0 - (row % 2 ? 12 : 0), i = 0; x < x0 + w; x += 24, i += 1) {
      const t = hash(row + 3, i + x0), u = hash(i, row * 7 + 1);
      g.fillStyle = `hsl(${8 + t * 12}, ${38 + u * 18}%, ${35 + t * 17}%)`; rr(g, x + 0.7, y + 0.7, 22.6, 8.6, 1.1); g.fill();
      g.fillStyle = '#ffd9b52e'; g.fillRect(x + 1.4, y + 0.9, 21, 1); g.fillStyle = '#1a081038'; g.fillRect(x + 1.2, y + 7.7, 21.6, 1.4);
      if (u > 0.86) { g.fillStyle = '#20101833'; rr(g, x + 0.7, y + 0.7, 22.6, 8.6, 1.1); g.fill(); }
      if (t > 0.93) { g.fillStyle = '#d3a68a40'; g.fillRect(x + 4 + u * 8, y + 3, 7, 3); }
    }
    // 掉了墙皮露出来的旧灰泥、褪色的靶子涂鸦
    for (const [cx, cy, s] of [[62, 26, 1.1], [318, 132, 0.9], [206, 158, 0.8]]) {
      g.beginPath(); for (let a = 0; a < 14; a += 1) { const r = (12 + hash(a, cx) * 12) * s; g.lineTo(cx + Math.cos(a / 14 * TAU) * r * 1.7, cy + Math.sin(a / 14 * TAU) * r * 0.8); }
      g.closePath(); g.fillStyle = '#b79c8a66'; g.fill(); g.strokeStyle = '#38212266'; g.lineWidth = 0.8; g.stroke();
    }
    g.save(); g.globalAlpha = 0.3; g.strokeStyle = '#fff0e2'; g.lineWidth = 3.4;
    for (const r of [12, 24, 36]) { disc(g, 180, 80, r); g.stroke(); }
    g.beginPath(); g.moveTo(180, 34); g.lineTo(180, 126); g.moveTo(134, 80); g.lineTo(226, 80); g.lineWidth = 1.6; g.stroke(); g.restore();
  },
  plank(g, w, h, x0 = 0) {
    for (let i = 0, x = x0; x < x0 + w; i += 1, x += 18) {
      const t = hash(i + x0, 3);
      g.fillStyle = `hsl(${22 + t * 9}, ${40 + t * 12}%, ${31 + hash(i, 8) * 13}%)`; g.fillRect(x, 0, 18, h);
      g.lineWidth = 0.55;
      for (let k = 0; k < 6; k += 1) {
        const px = x + 2 + k * 2.8 + hash(i, k) * 1.5, b = (hash(k, i) - 0.5) * 5;
        g.strokeStyle = k % 2 ? '#1c0c0438' : '#ffd29a20'; g.beginPath(); g.moveTo(px, 0); g.bezierCurveTo(px + b, h * 0.3, px - b, h * 0.65, px + b * 0.4, h); g.stroke();
      }
      if (t > 0.45) { const ky = 20 + hash(i, 5) * (h - 40); for (const [r, c] of [[3.4, '#2a130866'], [2.1, '#5a301866'], [1, '#1a0a04aa']]) { g.beginPath(); g.ellipse(x + 9, ky, r * 0.8, r * 1.5, 0, 0, TAU); g.fillStyle = c; g.fill(); } }
      g.fillStyle = '#14070499'; g.fillRect(x - 0.6, 0, 1.4, h); g.fillStyle = '#ffdca52b'; g.fillRect(x + 1, 0, 0.8, h);
    }
    for (const y of [22, h - 26]) {
      g.fillStyle = '#0c040266'; g.fillRect(x0, y + 10, w, 3);
      g.fillStyle = vgrad(g, y, y + 11, ['#a06a3a', '#74471f']); g.fillRect(x0, y, w, 11); g.fillStyle = '#ffe0a83d'; g.fillRect(x0, y, w, 1);
      for (let x = x0 + 9; x < x0 + w; x += 18) { disc(g, x, y + 5.5, 1.1); g.fillStyle = '#28242c'; g.fill(); disc(g, x - 0.3, y + 5.1, 0.4); g.fillStyle = '#c8c4d0'; g.fill(); }
    }
  },
  concrete(g, w, h, x0 = 0) {
    g.fillStyle = vgrad(g, 0, h, ['#b4b3ad', '#8f8d88']); g.fillRect(x0, 0, w, h);
    for (let i = 0; i < w * 1.1; i += 1) { const r = hash(i, x0 + 2) * 8 + 1; g.fillStyle = hash(i, 9) > 0.5 ? '#2a2a3010' : '#ffffff12'; g.beginPath(); g.ellipse(x0 + hash(i, 1) * w, hash(i, 2) * h, r * 1.6, r, 0, 0, TAU); g.fill(); }
    for (let i = 0; i < w * 0.8; i += 1) { disc(g, x0 + hash(i, 11) * w, hash(i, 12) * h, 0.3 + hash(i, 13) * 0.6); g.fillStyle = '#3a393a55'; g.fill(); }
    for (let x = x0; x <= x0 + w; x += 60) { g.fillStyle = '#4c4b4d'; g.fillRect(x - 0.7, 0, 1.4, h); g.fillStyle = '#ffffff30'; g.fillRect(x + 0.7, 0, 0.7, h); }
    g.fillStyle = '#4c4b4d'; g.fillRect(x0, 84, w, 1.3); g.fillStyle = '#ffffff30'; g.fillRect(x0, 85.3, w, 0.7);
    for (let x = x0 + 15; x < x0 + w; x += 30) for (const y of [18, 66, 104, 146]) { disc(g, x, y, 1.9); g.fillStyle = '#55534f'; g.fill(); disc(g, x + 0.4, y + 0.5, 1.3); g.fillStyle = '#2f2e30'; g.fill(); }
    for (let i = 0; i < w / 22; i += 1) { const x = x0 + hash(i, 21) * w, len = 20 + hash(i, 22) * 50; g.fillStyle = vgrad(g, 0, len, ['#4b372a55', '#4b372a00']); g.fillRect(x, 0, 2 + hash(i, 23) * 5, len); }
    g.save(); g.beginPath(); g.rect(x0, h - 11, w, 11); g.clip(); g.fillStyle = '#e8b122'; g.fillRect(x0, h - 11, w, 11); g.fillStyle = '#23232b';
    for (let x = x0 - 16; x < x0 + w; x += 18) { g.beginPath(); g.moveTo(x + 11, h - 11); g.lineTo(x + 20, h - 11); g.lineTo(x + 9, h); g.lineTo(x, h); g.fill(); } g.restore();
    g.save(); g.globalAlpha = 0.42; g.font = '900 34px Manrope, Impact, sans-serif'; g.fillStyle = '#2f3c4c'; g.textAlign = 'center'; g.fillText('B-07', 110, 66); g.restore();
  },
  bamboo(g, w, h, x0 = 0) {
    g.fillStyle = '#16301b'; g.fillRect(x0, 0, w, h);
    for (let i = 0, x = x0; x < x0 + w; i += 1, x += 12) {
      const t = hash(i + x0, 7), l = g.createLinearGradient(x, 0, x + 12, 0), hue = 74 + t * 22;
      l.addColorStop(0, `hsl(${hue}, 42%, 20%)`); l.addColorStop(0.32, `hsl(${hue}, 46%, ${50 + t * 10}%)`); l.addColorStop(0.55, `hsl(${hue}, 45%, 40%)`); l.addColorStop(1, `hsl(${hue + 8}, 45%, 16%)`);
      g.fillStyle = l; rr(g, x + 0.3, -3, 11.4, h + 6, 3); g.fill();
      for (let y = 8 + hash(i, 2) * 26; y < h; y += 28 + hash(i, 4) * 8) { g.fillStyle = '#10210e99'; g.fillRect(x + 0.4, y, 11.2, 1.5); g.fillStyle = '#eaffb055'; g.fillRect(x + 1, y + 1.5, 10, 0.8); }
      if (t > 0.72) { g.fillStyle = '#6e592680'; g.fillRect(x + 1, 0, 10, h); }
    }
    for (const y of [32, 126]) {
      g.fillStyle = '#07140a77'; g.fillRect(x0, y + 7, w, 3); g.fillStyle = vgrad(g, y, y + 8, ['#d6b06c', '#8a6330']); g.fillRect(x0, y, w, 8);
      g.strokeStyle = '#4a321499'; g.lineWidth = 0.7; for (let x = x0; x < x0 + w; x += 2.6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 8); g.stroke(); }
      for (let x = x0 + 30; x < x0 + w; x += 60) { g.strokeStyle = '#6b4a1e'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x - 5, y - 3); g.lineTo(x + 5, y + 11); g.moveTo(x + 5, y - 3); g.lineTo(x - 5, y + 11); g.stroke(); }
    }
  }
};
const LAMPS = [{ x: 66, y: 172 }, { x: 294, y: 172 }];      // 墙头两盏灯（世界坐标）
const wallCache = new Map();
function litWall(style) {
  if (wallCache.has(style)) return wallCache.get(style);
  const T = THEMES[style], c = canvasOf(WALL.W * TEX, WALL.H * TEX), g = c.getContext('2d');
  g.scale(TEX, TEX);
  MATERIAL[style](g, WALL.W, WALL.H);
  grain(g, 0, 0, WALL.W, WALL.H, 0.16);
  g.fillStyle = vgrad(g, 0, WALL.H, [[0, '#00000055'], [0.07, '#00000000'], [0.8, '#00000000'], [1, '#05030a88']]); g.fillRect(0, 0, WALL.W, WALL.H);
  light(g, { x: 0, y: 0, w: WALL.W, h: WALL.H }, T.ambient, LAMPS.map((l) => ({ x: l.x, y: 6, r: 150, color: T.lamp, sx: 0.85 })));
  wallCache.set(style, c);
  return c;
}

const Y = (y) => WALL.H - y;
const FLESH = { brick: ['#e09a76', '#5a2a20'], plank: ['#e8b676', '#4a2510'], concrete: ['#dcdad2', '#4c4b50'], bamboo: ['#e6d48c', '#3c3a16'] };
function crater(g, h, style, lit = 1) {
  const cx = h.x, cy = Y(h.y), [pale, dark] = FLESH[style];
  const burn = g.createRadialGradient(cx, cy, h.r * 0.7, cx, cy, h.r * 2.4);
  burn.addColorStop(0, '#140b0add'); burn.addColorStop(0.4, '#140b0a66'); burn.addColorStop(1, '#140b0a00');
  g.fillStyle = burn; disc(g, cx, cy, h.r * 2.4); g.fill();
  if (!h.pre) for (let k = 0; k < 6; k += 1) {
    const a = hash(h.x, h.y + k) * TAU, len = h.r * (1.3 + hash(h.y, k) * 1.6);
    g.strokeStyle = '#0e0708cc'; g.lineWidth = 0.75; g.beginPath(); g.moveTo(cx + Math.cos(a) * h.r, cy + Math.sin(a) * h.r);
    g.lineTo(cx + Math.cos(a + 0.22) * (h.r + len * 0.45), cy + Math.sin(a + 0.22) * (h.r + len * 0.45)); g.lineTo(cx + Math.cos(a - 0.08) * (h.r + len), cy + Math.sin(a - 0.08) * (h.r + len)); g.stroke();
  }
  // 崩开的边：外圈露出材料本色，内圈是墙的厚度
  g.beginPath(); for (let k = 0; k < 16; k += 1) { const r = h.r * (1.16 + hash(k, h.x) * 0.3), a = k / 16 * TAU; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath();
  g.save(); g.globalAlpha = 0.85 * lit; g.fillStyle = pale; g.fill(); g.restore();
  const rim = g.createLinearGradient(cx, cy - h.r, cx, cy + h.r); rim.addColorStop(0, '#0a0406'); rim.addColorStop(1, dark);
  disc(g, cx, cy, h.r * 1.08); g.fillStyle = rim; g.fill();
}
function windowFrame(g, w, style) {
  const x = w.x, y = Y(w.y + w.h), wood = style === 'concrete' ? ['#7a838d', '#3b424c'] : ['#a8743f', '#4a2a14'];
  g.fillStyle = '#05030a77'; g.fillRect(x - 6, y - 4, w.w + 14, w.h + 14);
  g.fillStyle = vgrad(g, y - 6, y + w.h + 6, wood); rr(g, x - 6, y - 6, w.w + 12, w.h + 12, 1.5); g.fill();
  g.strokeStyle = '#ffe9c044'; g.lineWidth = 0.8; g.strokeRect(x - 5.4, y - 5.4, w.w + 10.8, w.h + 10.8);
  g.fillStyle = wood[0]; rr(g, x - 9, y + w.h + 3, w.w + 18, 5, 1); g.fill(); g.fillStyle = '#ffffff40'; g.fillRect(x - 9, y + w.h + 3, w.w + 18, 1);
}
function steelPlate(g, s) {
  const x = s.x, y = Y(s.y + s.h);
  g.fillStyle = '#05030a88'; g.fillRect(x + 2, y + 2, s.w + 2, s.h);
  const l = g.createLinearGradient(x, y, x + s.w, y + s.h); l.addColorStop(0, '#c9d6e2'); l.addColorStop(0.35, '#77879a'); l.addColorStop(0.55, '#a9b8c8'); l.addColorStop(1, '#4b5768');
  rr(g, x, y, s.w, s.h, 2); g.fillStyle = l; g.fill(); g.strokeStyle = '#262e3a'; g.lineWidth = 1.2; g.stroke();
  g.strokeStyle = '#ffffff22'; g.lineWidth = 0.5; for (let i = 4; i < s.h; i += 3.4) { g.beginPath(); g.moveTo(x + 2, y + i); g.lineTo(x + s.w - 2, y + i - 1.5); g.stroke(); }
  for (const [a, b] of [[5, 5], [s.w - 5, 5], [5, s.h - 5], [s.w - 5, s.h - 5]]) { disc(g, x + a, y + b, 2.2); g.fillStyle = '#2c3542'; g.fill(); disc(g, x + a - 0.4, y + b - 0.5, 1.3); g.fillStyle = '#dbe6f0'; g.fill(); }
  g.save(); g.translate(x + s.w / 2, y + s.h / 2); g.strokeStyle = '#1f2833aa'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(9, -7); g.lineTo(8, 3); g.quadraticCurveTo(6, 9, 0, 12); g.quadraticCurveTo(-6, 9, -8, 3); g.lineTo(-9, -7); g.closePath(); g.stroke(); g.restore();
}

/** 墙的正面（带灯光），洞和窗口挖空。 */
export function wallFront(map, holes) {
  const c = canvasOf(WALL.W * TEX, WALL.H * TEX), g = c.getContext('2d');
  g.drawImage(litWall(map.style), 0, 0);
  g.scale(TEX, TEX);
  for (const w of map.windows) windowFrame(g, w, map.style);
  for (const h of holes) crater(g, h, map.style);
  for (const s of map.steel) steelPlate(g, s);
  g.globalCompositeOperation = 'destination-out';
  for (const h of holes) { disc(g, h.x, Y(h.y), h.r); g.fill(); }
  for (const w of map.windows) g.fillRect(w.x, Y(w.y + w.h), w.w, w.h);
  return c;
}

// 从洞里看进去的房间（世界单位，和墙一样大）。故意用冷暗色：暖色的木头人从后面经过时一眼就能看见
const roomCache = new Map();
export function roomBehind(style) {
  if (roomCache.has(style)) return roomCache.get(style);
  const T = THEMES[style], c = canvasOf(WALL.W * 3, WALL.H * 3), g = c.getContext('2d'); g.scale(3, 3);
  g.fillStyle = vgrad(g, 0, WALL.H, [T.room[0], T.room[0]]); g.fillRect(0, 0, WALL.W, WALL.H);
  g.globalCompositeOperation = 'lighter'; glow(g, 180, 26, 190, `${T.room[1]}`, 0.45); glow(g, 60, 90, 90, `${T.room[1]}66`); glow(g, 300, 90, 90, `${T.room[1]}66`);
  g.globalCompositeOperation = 'source-over';
  // 屋里的陈设：横梁、立柱、架子和木箱的剪影
  g.fillStyle = '#05081466'; for (let y = 6; y < WALL.H; y += 22) g.fillRect(0, y, WALL.W, 1.2);
  g.fillStyle = '#050814a0'; for (let x = 32; x < WALL.W; x += 74) g.fillRect(x, 0, 7, WALL.H);
  g.fillRect(0, 62, WALL.W, 4); for (let i = 0; i < 30; i += 1) { const h = 7 + hash(i, 9) * 15; g.fillRect(8 + i * 12, 62 - h, 5 + hash(i, 8) * 6, h); }
  g.fillStyle = '#050814a0';
  for (let i = 0, x = 4; x < WALL.W; i += 1, x += 46) { const h = 34 + hash(i, 4) * 70; rr(g, x, WALL.H - h, 30 + hash(i, 6) * 12, h, 3); g.fill(); g.fillStyle = i % 2 ? '#050814a0' : '#0a102288'; }
  roomCache.set(style, c);
  return c;
}

// ---- 室外 ----
function skyline(g, L, style, T, horizon) {
  const { W } = L, k = L.wide ? 1.5 : 1, span = horizon * 0.62;
  g.fillStyle = vgrad(g, 0, horizon, T.sky); g.fillRect(0, 0, W, horizon + 2);
  for (let i = 0; i < 90; i += 1) { g.globalAlpha = 0.25 + hash(i, 3) * 0.6; g.fillStyle = '#fff'; disc(g, hash(i, 1) * W, hash(i, 2) ** 1.6 * horizon * 0.7, 0.4 + hash(i, 4) * 0.9 * k); g.fill(); }
  g.globalAlpha = 1;
  const moon = style === 'plank' ? { x: W * 0.72, y: horizon * 0.72, r: 30 * k, c: '#ffe3a6' } : { x: W * (style === 'bamboo' ? 0.7 : 0.8), y: horizon * 0.34, r: (style === 'bamboo' ? 34 : 19) * k, c: style === 'concrete' ? '#ffe8cc' : '#f3f0ff' };
  g.save(); g.globalCompositeOperation = 'lighter'; glow(g, moon.x, moon.y, moon.r * 5, `${moon.c}66`); g.restore();
  disc(g, moon.x, moon.y, moon.r); g.fillStyle = moon.c; g.fill();
  g.save(); g.clip(); g.fillStyle = '#8f88b030'; for (const [a, b, r] of [[-0.3, -0.2, 0.28], [0.3, 0.25, 0.2], [0.1, -0.5, 0.14], [-0.4, 0.45, 0.16]]) { disc(g, moon.x + a * moon.r, moon.y + b * moon.r, r * moon.r); g.fill(); } g.restore();
  // 云带
  for (let i = 0; i < 6; i += 1) { const y = horizon * (0.25 + i * 0.12), w = W * (0.35 + hash(i, 5) * 0.4), x = hash(i, 6) * W - w / 3; g.fillStyle = `${T.haze}${i % 2 ? '26' : '18'}`; g.beginPath(); g.ellipse(x + w / 2, y, w / 2, 4 * k + hash(i, 7) * 7 * k, 0, 0, TAU); g.fill(); }
  [[T.far, 1, 0], [T.mid, 0.74, 1], [T.near, 0.45, 2]].forEach(([color, f, d]) => {
    const l = g.createLinearGradient(0, horizon - span * f, 0, horizon); l.addColorStop(0, color); l.addColorStop(1, d === 2 ? color : `${T.haze}aa`);
    g.fillStyle = d === 2 ? color : l;
    if (style === 'brick') {
      for (let i = 0, x = -10; x < W + 20; i += 1) {
        const w = (24 + hash(i, d + 20) * 34) * k, h = span * f * (0.42 + hash(i, d + 30) * 0.58);
        g.fillStyle = d === 2 ? color : l; g.fillRect(x, horizon - h, w, h + 2);
        if (hash(i, d + 40) > 0.6) g.fillRect(x + w * 0.45, horizon - h - 14 * k, 1.6 * k, 14 * k);
        if (hash(i, d + 41) > 0.72) { g.fillRect(x + w * 0.2, horizon - h - 7 * k, 10 * k, 7 * k); }
        for (let wy = horizon - h + 5 * k; wy < horizon - 4; wy += 7 * k) for (let wx = x + 4 * k; wx < x + w - 4 * k; wx += 6 * k) if (hash(wx, wy + d) > 0.7) { g.fillStyle = hash(wy, wx) > 0.8 ? '#ff9ab8cc' : `#ffd58c${d === 0 ? '66' : 'cc'}`; g.fillRect(wx, wy, 2.4 * k, 3 * k); }
        x += w + (d === 2 ? hash(i, 50) * 30 * k : 1);
      }
    } else if (style === 'concrete') {
      for (let i = 0, x = -20; x < W + 20; i += 1) {
        const w = (40 + hash(i, d + 20) * 40) * k, h = span * f * (0.3 + hash(i, d + 30) * 0.4); g.fillStyle = d === 2 ? color : l; g.fillRect(x, horizon - h, w, h + 2);
        if (d > 0) { g.strokeStyle = color; g.lineWidth = 1.4 * k; for (let a = 0; a <= 4; a += 1) { g.beginPath(); g.moveTo(x + a * w / 4, horizon - h); g.lineTo(x + a * w / 4, horizon - h - 9 * k); g.stroke(); } }
        x += w + 14 * k;
      }
      if (d < 2) for (const [cx, dir] of d ? [[W * 0.2, 1]] : [[W * 0.52, -1]]) {
        const top = horizon - span * f * 1.05; g.strokeStyle = color; g.lineWidth = 2.4 * k; g.beginPath(); g.moveTo(cx, horizon); g.lineTo(cx, top); g.moveTo(cx - dir * 34 * k, top + 9 * k); g.lineTo(cx + dir * 105 * k, top + 9 * k); g.stroke();
        g.lineWidth = 1 * k; g.beginPath(); g.moveTo(cx, top - 8 * k); g.lineTo(cx + dir * 100 * k, top + 8 * k); g.moveTo(cx, top - 8 * k); g.lineTo(cx - dir * 32 * k, top + 8 * k); g.moveTo(cx + dir * 74 * k, top + 9 * k); g.lineTo(cx + dir * 74 * k, top + 42 * k); g.stroke();
        for (let a = 0; a < 10; a += 1) { g.beginPath(); g.moveTo(cx + dir * a * 10 * k, top + 9 * k); g.lineTo(cx + dir * (a * 10 + 5) * k, top + 4 * k); g.stroke(); }
        disc(g, cx, top - 8 * k, 2 * k); g.fillStyle = '#ff6a5a'; g.fill();
      }
    } else {
      g.beginPath(); g.moveTo(0, horizon + 2);
      for (let x = 0; x <= W; x += 6) {
        const n = Math.sin(x / (68 * k) + d * 2.1) * 0.5 + Math.sin(x / (27 * k) + d) * 0.22 + (style === 'bamboo' ? Math.abs(Math.sin(x / (52 * k) + d * 1.3)) * 0.8 - 0.3 : 0);
        g.lineTo(x, horizon - span * f * (0.45 + n * 0.33));
      }
      g.lineTo(W, horizon + 2); g.fill();
      if (style === 'plank' && d > 0) for (let i = 0; i < 16; i += 1) { const x = hash(i, d + 60) * W, h = (16 + hash(i, 61) * 26) * k * (d === 2 ? 1.5 : 1); for (let j = 0; j < 4; j += 1) { g.beginPath(); g.moveTo(x, horizon - span * f * 0.35 - h + j * h * 0.18); g.lineTo(x - h * (0.12 + j * 0.06), horizon - span * f * 0.35 - h * 0.62 + j * h * 0.24); g.lineTo(x + h * (0.12 + j * 0.06), horizon - span * f * 0.35 - h * 0.62 + j * h * 0.24); g.fill(); } g.fillRect(x - 1, horizon - span * f * 0.35 - h * 0.2, 2, h * 0.8); }
      if (style === 'plank' && d === 1) { const x = W * 0.2, y = horizon - span * 0.42; g.fillRect(x, y - 34 * k, 18 * k, 60 * k); disc(g, x + 9 * k, y - 34 * k, 9 * k); g.fill(); g.beginPath(); g.moveTo(x + 24 * k, y + 20 * k); g.lineTo(x + 24 * k, y - 6 * k); g.lineTo(x + 44 * k, y - 20 * k); g.lineTo(x + 64 * k, y - 6 * k); g.lineTo(x + 64 * k, y + 20 * k); g.fill(); }
      if (style === 'bamboo' && d === 2) for (let i = 0; i < 26; i += 1) { const x = hash(i, 70) * W, h = span * (0.5 + hash(i, 71) * 0.7), b = (hash(i, 72) - 0.5) * 24 * k; g.strokeStyle = color; g.lineWidth = (1.4 + hash(i, 73) * 1.6) * k; g.beginPath(); g.moveTo(x, horizon); g.quadraticCurveTo(x, horizon - h * 0.6, x + b, horizon - h); g.stroke(); for (let j = 0; j < 6; j += 1) { const t = 0.55 + j * 0.08; g.beginPath(); g.ellipse(x + b * t * t + (j % 2 ? 6 : -6) * k, horizon - h * t, 7 * k, 1.5 * k, j % 2 ? 0.5 : -0.5, 0, TAU); g.fill(); } }
    }
  });
}
function groundPlane(g, L, T, style) {
  const { W, H, gy, s } = L;
  g.fillStyle = vgrad(g, gy, H, T.ground); g.fillRect(0, gy, W, H - gy);
  g.save(); g.beginPath(); g.rect(0, gy, W, H - gy); g.clip();
  const cx = W / 2;
  if (style === 'brick' || style === 'concrete') {
    g.strokeStyle = '#00000038'; g.lineWidth = 1.2;
    for (let i = 0; i < 7; i += 1) { const y = gy + (H - gy) * (i / 7) ** 1.7; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let i = -16; i <= 16; i += 1) { g.beginPath(); g.moveTo(cx + i * 46 * s, gy); g.lineTo(cx + i * 120 * s, H); g.stroke(); }
    for (let i = 0; i < 7; i += 1) { const y = gy + 14 + hash(i, 80) * (H - gy - 20), x = hash(i, 81) * W; g.fillStyle = `${T.haze}1f`; g.beginPath(); g.ellipse(x, y, (28 + hash(i, 82) * 50) * s, (2.5 + hash(i, 83) * 4) * s, 0, 0, TAU); g.fill(); }
  } else for (let i = 0; i < 260; i += 1) {
    const y = gy + hash(i, 90) * (H - gy), x = hash(i, 91) * W, z = 0.5 + (y - gy) / (H - gy);
    g.strokeStyle = hash(i, 92) > 0.5 ? '#00000040' : (style === 'bamboo' ? '#8fd09a30' : '#ffd08a2c'); g.lineWidth = 1.1 * z; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (hash(i, 93) - 0.5) * 6 * z, y - (4 + hash(i, 94) * 6) * z * s * 0.7); g.stroke();
  }
  g.fillStyle = vgrad(g, gy, gy + 22 * s, ['#02010588', '#02010500']); g.fillRect(0, gy, W, 22 * s);
  g.restore();
}
function lampPost(g, x, y, s, T, style) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (style === 'bamboo') {
    g.strokeStyle = '#1a120a'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, -14); g.lineTo(0, -6); g.stroke();
    const l = g.createRadialGradient(0, 2, 1, 0, 2, 10); l.addColorStop(0, '#fff0b8'); l.addColorStop(0.5, '#ff9a4a'); l.addColorStop(1, '#c2402c'); g.fillStyle = l; g.beginPath(); g.ellipse(0, 2, 9, 8, 0, 0, TAU); g.fill();
    g.fillStyle = '#3a1712'; g.fillRect(-4, -7.5, 8, 2); g.fillRect(-4, 9, 8, 2); g.strokeStyle = '#8a2a2055'; g.lineWidth = 0.6; for (const a of [-5, 0, 5]) { g.beginPath(); g.ellipse(0, 2, Math.abs(a) + 0.2, 8, 0, 0, TAU); g.stroke(); }
  } else {
    g.strokeStyle = '#17151f'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(0, -5, 0, -3); g.stroke();
    g.fillStyle = '#24222e'; g.beginPath(); g.moveTo(-5, -5); g.lineTo(5, -5); g.lineTo(10, 3); g.lineTo(-10, 3); g.closePath(); g.fill(); g.fillStyle = '#ffffff33'; g.fillRect(-5, -5, 10, 1);
    g.beginPath(); g.ellipse(0, 3.2, 7.5, 2.6, 0, 0, TAU); g.fillStyle = '#fff6d8'; g.fill();
  }
  g.restore();
}
/** 室外整景（不含可打的那段墙）：天空、远景、墙头、两侧立柱、地面。 */
export function paintExterior(g, L, map) {
  const { W, H, s, ox, gy } = L, T = THEMES[map.style], top = gy - WALL.H * s, right = ox + WALL.W * s;
  skyline(g, L, map.style, T, top + 20 * s);
  // 墙往两边延伸出去（暗一些，打不到）
  if (ox > 14 * s) for (const [x0, w] of [[0, ox], [right, W - right]]) {
    g.save(); g.beginPath(); g.rect(x0, top + 14 * s, w, WALL.H * s); g.clip(); g.translate(x0, top + 14 * s); g.scale(s, s); MATERIAL[map.style](g, w / s + 24, WALL.H); g.fillStyle = `${T.near}aa`; g.fillRect(0, 0, w / s + 30, WALL.H); g.restore();
    g.fillStyle = T.near; g.fillRect(x0, top + 10 * s, w, 5 * s);
  }
  groundPlane(g, L, T, map.style);
  // 墙头
  g.save(); g.translate(ox, top); g.scale(s, s);
  if (map.style === 'plank') { for (let i = 0; i < 25; i += 1) { g.fillStyle = `hsl(${14 + hash(i, 1) * 8}, 32%, ${22 + hash(i, 2) * 9}%)`; rr(g, -8 + i * 15, -13, 14.6, 16, 2); g.fill(); g.fillStyle = '#ffce8a33'; g.fillRect(-7 + i * 15, -13, 12, 1); } }
  else if (map.style === 'bamboo') { for (let i = 0; i < 95; i += 1) { g.strokeStyle = hash(i, 5) > 0.5 ? '#a98546' : '#745627'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-6 + i * 4, -13); g.lineTo(-8 + i * 4 + hash(i, 6) * 5, 5 + hash(i, 7) * 3); g.stroke(); } g.fillStyle = '#5c421f'; rr(g, -9, -17, WALL.W + 18, 6, 3); g.fill(); g.fillStyle = '#ffe0a040'; g.fillRect(-7, -16.4, WALL.W + 14, 1); }
  else { g.fillStyle = vgrad(g, -9, 2, map.style === 'brick' ? ['#a79aa6', '#565064'] : ['#c4c2ba', '#76767a']); rr(g, -6, -9, WALL.W + 12, 11, 1.6); g.fill(); g.fillStyle = '#ffffff50'; g.fillRect(-5, -8.7, WALL.W + 10, 1); g.fillStyle = '#00000044'; for (let x = 24; x < WALL.W; x += 44) g.fillRect(x, -9, 0.8, 11); g.fillRect(-6, 0.6, WALL.W + 12, 2); }
  g.restore();
  // 立柱
  const pw = Math.min(16 * s, Math.max(8 * s, ox * 0.9));
  for (const x of [ox - pw, right]) { const l = g.createLinearGradient(x, 0, x + pw, 0); l.addColorStop(0, T.near); l.addColorStop(0.4, T.far); l.addColorStop(1, T.near); g.fillStyle = l; g.fillRect(x, top - 14 * s, pw, WALL.H * s + 16 * s); g.fillStyle = `${T.haze}88`; rr(g, x - 2 * s, top - 18 * s, pw + 4 * s, 6 * s, 2 * s); g.fill(); }
  light(g, { x: 0, y: gy, w: W, h: H - gy }, '#9a96b8', LAMPS.map((l) => ({ x: ox + l.x * s, y: gy, r: 160 * s, color: T.lamp, sy: 0.45 })));
}
/** 灯和光晕：画在墙的前面。 */
export function paintLamps(g, L, map, flicker = 1) {
  const { s, ox, gy } = L, T = THEMES[map.style];
  for (const l of LAMPS) {
    const x = ox + l.x * s, y = gy - (WALL.H - 6) * s;
    lampPost(g, x, y, s, T, map.style);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.75 * flicker; glow(g, x, y + 4 * s, 46 * s, `${T.lamp}aa`, 0.25);
    const cone = g.createLinearGradient(0, y, 0, y + 150 * s); cone.addColorStop(0, `${T.lamp}38`); cone.addColorStop(1, `${T.lamp}00`); g.fillStyle = cone;
    g.beginPath(); g.moveTo(x - 7 * s, y + 4 * s); g.lineTo(x + 7 * s, y + 4 * s); g.lineTo(x + 56 * s, y + 150 * s); g.lineTo(x - 56 * s, y + 150 * s); g.fill(); g.restore();
  }
}

// ---- 室内 ----
function crate(g, x, y, w, h, t) {
  g.fillStyle = `hsl(${28 + t * 8}, 42%, ${34 + t * 8}%)`; g.fillRect(x, y, w, h); g.strokeStyle = '#26120a'; g.lineWidth = 1; g.strokeRect(x, y, w, h);
  g.fillStyle = '#ffdca526'; g.fillRect(x + 1, y + 1, w - 2, 1.4); g.strokeStyle = '#c0854a'; g.lineWidth = 3; g.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5); g.beginPath(); g.moveTo(x + 4, y + h - 4); g.lineTo(x + w - 4, y + 4); g.stroke();
}
function barrel(g, x, y, w, h, color) {
  const l = g.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, '#120c10'); l.addColorStop(0.3, color); l.addColorStop(0.5, '#ffffff66'); l.addColorStop(0.56, color); l.addColorStop(1, '#120c10');
  g.fillStyle = color; rr(g, x, y, w, h, 3); g.fill(); g.globalAlpha = 0.75; g.fillStyle = l; g.fill(); g.globalAlpha = 1; for (const k of [0.04, 0.34, 0.66, 0.93]) { g.fillStyle = '#00000050'; g.fillRect(x, y + h * k, w, 2); }
}
/** 室内整景：墙的背面、地板、道具、吊灯。洞和窗口由 paintOpenings 每帧画（会随开枪增加）。 */
export function paintInterior(g, L, map) {
  const { W, H, s, ox, gy } = L, T = THEMES[map.style], ceil = gy - (WALL.H + 26) * s, u = 1 / s;
  g.save(); g.scale(s, s);
  const w = W * u, floor = gy * u, x0 = ox * u, top = ceil * u;
  g.fillStyle = '#0a0709'; g.fillRect(0, 0, w, H * u);
  // 天花板和横梁
  g.fillStyle = vgrad(g, 0, top, ['#0a0709', '#33221d']); g.fillRect(0, 0, w, top);
  for (let i = 0; i * 34 < top; i += 1) { g.fillStyle = '#1a100ddd'; g.fillRect(0, top - i * 34 - 9, w, 8); g.fillStyle = '#ffcf9022'; g.fillRect(0, top - i * 34 - 2, w, 1); }
  g.save(); g.beginPath(); g.rect(0, top, w, floor - top); g.clip();
  g.fillStyle = T.inner; g.fillRect(0, top, w, floor - top);
  if (map.style === 'brick') { g.save(); g.globalAlpha = 0.42; g.translate(x0 - Math.ceil(x0 / 24) * 24, floor - WALL.H - 30); MATERIAL.brick(g, w + 48, WALL.H + 30); g.restore(); g.fillStyle = '#5a3d44'; g.fillRect(0, floor - 46, w, 46); g.fillStyle = '#ffffff1c'; g.fillRect(0, floor - 46, w, 1.4); for (let x = x0 % 40; x < w; x += 40) { g.strokeStyle = '#00000030'; g.lineWidth = 1.2; g.strokeRect(x + 4, floor - 40, 32, 32); } }
  else if (map.style === 'plank') { for (let y = top, i = 0; y < floor; y += 14, i += 1) { g.fillStyle = `hsl(27, 40%, ${29 + hash(i, 3) * 8}%)`; g.fillRect(0, y, w, 14); g.fillStyle = '#14070477'; g.fillRect(0, y, w, 1.2); for (let k = 0; k < 7; k += 1) { g.strokeStyle = '#1a0a0430'; g.lineWidth = 0.7; const lx = hash(i, k) * w; g.beginPath(); g.moveTo(lx, y + 4 + hash(k, i) * 7); g.lineTo(lx + 50, y + 5 + hash(k, i) * 7); g.stroke(); } } for (let x = x0; x <= x0 + 360; x += 90) { g.fillStyle = '#5c381c'; g.fillRect(x - 5, top, 10, floor - top); g.fillStyle = '#ffd59a30'; g.fillRect(x - 5, top, 1.4, floor - top); g.fillStyle = '#00000040'; g.fillRect(x + 5, top, 3, floor - top); } }
  else if (map.style === 'concrete') { g.save(); g.translate(x0 - 60, floor - WALL.H - 30); g.globalAlpha = 0.6; MATERIAL.concrete(g, w + 90, WALL.H + 28, -60); g.restore(); g.fillStyle = '#6d706e55'; g.fillRect(0, floor - 14, w, 14); g.strokeStyle = '#c0533a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, top + 12); g.lineTo(w, top + 12); g.stroke(); g.strokeStyle = '#ffffff40'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, top + 10.6); g.lineTo(w, top + 10.6); g.stroke(); }
  else { for (let x = x0 % 60; x < w; x += 60) { g.fillStyle = '#a89a6e'; g.fillRect(x + 3, top, 54, floor - top); g.strokeStyle = '#8b6a3a88'; g.lineWidth = 1; for (let k = 1; k < 3; k += 1) { g.beginPath(); g.moveTo(x + 3 + k * 18, top); g.lineTo(x + 3 + k * 18, floor); g.stroke(); } for (let y = floor - 156; y < floor; y += 26) { g.beginPath(); g.moveTo(x + 3, y); g.lineTo(x + 57, y); g.stroke(); } g.fillStyle = '#3a2412'; g.fillRect(x - 3, top, 6, floor - top); } g.fillStyle = '#3a2412'; g.fillRect(0, floor - 164, w, 5); g.fillRect(0, floor - 30, w, 30); g.fillStyle = '#ffd59a22'; g.fillRect(0, floor - 30, w, 1.2); }
  g.fillStyle = vgrad(g, top, floor, ['#00000088', '#00000000', '#00000000', '#00000066']); g.fillRect(0, top, w, floor - top);
  g.restore();
  // 地板（透视）
  const fh = H * u - floor; g.fillStyle = vgrad(g, floor, H * u, map.style === 'concrete' ? ['#77736a', '#1d1b1c'] : map.style === 'bamboo' ? ['#9a8a50', '#211c10'] : ['#7a4c2a', '#1c0f0a']); g.fillRect(0, floor, w, fh);
  g.strokeStyle = '#0a040344'; g.lineWidth = 1.2; for (let i = -14; i <= 14; i += 1) { g.beginPath(); g.moveTo(w / 2 + i * 26, floor); g.lineTo(w / 2 + i * 62, H * u); g.stroke(); }
  for (let i = 1; i < 6; i += 1) { const y = floor + fh * (i / 6) ** 1.6; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#1a0f0c'; g.fillRect(0, floor - 4, w, 5); g.fillStyle = '#ffcf9030'; g.fillRect(0, floor - 4, w, 1);
  // 两侧道具（只在墙外的空地方）
  if (x0 > 40) { barrel(g, x0 - 62, floor - 46, 32, 48, '#a84b32'); barrel(g, x0 - 36, floor - 38, 28, 42, '#3f7a8a'); crate(g, x0 + 374, floor - 42, 44, 44, 0.4); crate(g, x0 + 382, floor - 74, 32, 32, 0.8); }
  for (const x of [x0 - 5, x0 + 360]) { g.fillStyle = '#241612'; g.fillRect(x, top, 5, floor - top); g.fillStyle = '#ffcf9026'; g.fillRect(x, top, 1, floor - top); }
  for (const p of map.steel) { g.save(); g.translate(x0, floor - WALL.H); steelPlate(g, p); g.restore(); }
  g.restore();
  light(g, { x: 0, y: 0, w: W, h: H }, '#6a5666', [{ x: ox + 180 * s, y: ceil + 30 * s, r: 260 * s, color: '#ffd9a0', sx: 1.1 }, { x: ox + 180 * s, y: gy + 10 * s, r: 210 * s, color: '#e0a870aa', sy: 0.4 }]);
  // 吊灯
  g.save(); g.translate(ox + 180 * s, ceil + 4 * s); g.scale(s, s); g.strokeStyle = '#0c0808'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -600); g.lineTo(0, 0); g.stroke(); g.fillStyle = '#2f5b52'; g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.lineTo(17, 11); g.lineTo(-17, 11); g.fill(); g.beginPath(); g.ellipse(0, 11, 14, 3.4, 0, 0, TAU); g.fillStyle = '#fff4cf'; g.fill(); g.globalCompositeOperation = 'lighter'; glow(g, 0, 13, 52, '#ffd48aaa', 0.3); g.restore();
}
/** 室内看到的洞和窗口：透进来的夜光、光柱、地上的光斑。 */
export function paintOpenings(g, L, map, holes, now) {
  const { s, ox, gy } = L, T = THEMES[map.style], beam = map.style === 'plank' ? '#ffc37a' : '#bfe0ff';
  g.save(); g.translate(ox, gy - WALL.H * s); g.scale(s, s);
  for (const w of map.windows) {
    windowFrame(g, w, map.style); const y = Y(w.y + w.h);
    g.save(); g.beginPath(); g.rect(w.x, y, w.w, w.h); g.clip(); g.fillStyle = vgrad(g, y - 20, y + w.h, T.sky); g.fillRect(w.x, y, w.w, w.h); g.fillStyle = T.mid; for (let i = 0; i < 6; i += 1) g.fillRect(w.x + i * 10, y + w.h - 5 - hash(i, w.x) * 11, 9, 20); g.restore();
  }
  for (const h of holes) {
    crater(g, h, map.style, 0.5); const cy = Y(h.y), l = g.createRadialGradient(h.x, cy, 0, h.x, cy, h.r); l.addColorStop(0, '#ffffff'); l.addColorStop(0.55, beam); l.addColorStop(1, `${beam}99`); disc(g, h.x, cy, h.r); g.fillStyle = l; g.fill();
  }
  g.globalCompositeOperation = 'lighter';
  const shaft = (x, y, half, a) => { const drop = WALL.H - y + 22, shift = (180 - x) * 0.18 + 18, l = g.createLinearGradient(x, y, x + shift, y + drop); const hex = Math.round(a * 255).toString(16).padStart(2, '0'); l.addColorStop(0, beam + hex); l.addColorStop(1, `${beam}00`); g.fillStyle = l; g.beginPath(); g.moveTo(x - half, y); g.lineTo(x + half, y); g.lineTo(x + shift + half * 2.2, y + drop); g.lineTo(x + shift - half * 2.2, y + drop); g.fill(); };
  const breathe = 0.85 + Math.sin(now / 900) * 0.15;
  for (const h of holes) { glow(g, h.x, Y(h.y), h.r * 2.8, `${beam}55`); shaft(h.x, Y(h.y), h.r * 0.9, 0.34 * breathe); }
  for (const w of map.windows) shaft(w.x + w.w / 2, Y(w.y), w.w / 2, 0.24 * breathe);
  g.restore();
}

// ---- 木头人 ----
export const SEATS = { me: { base: '#1fb6cf', light: '#8ff0f7', dark: '#0b5f78' }, rival: { base: '#ff7a3d', light: '#ffc79a', dark: '#9c3413' } };
const LINE = '#2b160c';
// 每个姿势的骨架（朝右，x 往前、y 往上）：n 脖子、h 胯、w 躯干粗细；arms / legs 从后到前，每条是 [根, 肘或膝, 末端]。
// 轮廓要贴着 wallshot-core.js 的判定框，改一边就要改另一边。
const RIG = {
  stand: { head: [0, 108], n: [0, 92], h: [0, 63], w: 18, arms: [[[-10, 91], [-12, 77], [-12, 64]], [[10, 91], [12, 77], [12, 64]]], legs: [[[-4.5, 57], [-4.5, 31], [-4.5, 5]], [[4.5, 57], [4.5, 31], [4.5, 5]]] },
  side: { head: [0, 108], n: [0, 92], h: [0, 62], w: 11, arms: [[[0, 89], [-2, 76], [2, 66]]], legs: [[[-1, 57], [-2, 31], [-2, 5]], [[1, 57], [1.5, 31], [1.5, 5]]] },
  bend: { head: [30, 58], n: [16, 51], h: [-5, 49], w: 14, arms: [[[12, 47], [17, 36], [18, 24]], [[14, 47], [18, 36], [18, 24]]], legs: [[[-7, 45], [-9, 24], [-8.5, 5]], [[-3, 45], [1, 24], [0.5, 5]]] },
  crouch: { head: [0, 65], n: [0, 48], h: [0, 32], w: 19, arms: [[[-11, 50], [-13, 40], [-13, 31]], [[11, 50], [13, 40], [13, 31]]], legs: [[[-6, 26], [-12, 17], [-8, 5]], [[6, 26], [12, 17], [8, 5]]] },
  curl: { head: [6, 27], n: [-2, 19], h: [-5, 12], w: 18, legs: [[[-3, 8], [11, 14], [11, 4]]], arms: [[[-4, 19], [6, 9], [14, 10]]] },
  prone: { head: [35, 11], n: [20, 10], h: [2, 10], w: 15, arms: [[[22, 5], [32, 2.6], [41, 2.6]]], legs: [[[-3, 12.5], [-24, 12.5], [-42, 12.5]], [[-3, 4.5], [-24, 4.5], [-42, 4.5]]] }
};
/**
 * 木头人。调用前把原点平移到地面 x 处、按 s 放大。
 * step：走路相位；fall：0→1 倒下；flash：被打中的红闪；scared：露出来或被瞄上时的表情。
 */
export function drawDummy(g, body, colors, { step = 0, moving = false, flash = 0, fall = 0, scared = false, squash = 0 } = {}) {
  const f = body.face || 1, pose = RIG[body.pose] ? body.pose : 'stand', rig = RIG[pose], low = pose === 'prone', sway = moving ? Math.sin(step) : 0;
  const at = ([x, y]) => [x, -y];
  // 一截木棍：两端圆头，沿长边打高光
  const stick = (a, b, w, tint) => {
    const [x1, y1] = at(a), [x2, y2] = at(b), len = Math.hypot(x2 - x1, y2 - y1);
    g.save(); g.translate(x1, y1); g.rotate(Math.atan2(y2 - y1, x2 - x1));
    const l = g.createLinearGradient(0, w / 2, 0, -w / 2), [hi, mid, lo] = tint ?? ['#f6cf92', '#d99c58', '#8f562a']; l.addColorStop(0, hi); l.addColorStop(0.45, mid); l.addColorStop(1, lo);
    rr(g, -w / 2, -w / 2, len + w, w, w / 2); g.fillStyle = l; g.fill(); g.strokeStyle = LINE; g.lineWidth = 1; g.stroke(); g.restore();
  };
  const joint = (p, r) => { const [x, y] = at(p); disc(g, x, y, r); g.fillStyle = '#b9763a'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 0.7; g.stroke(); disc(g, x - r * 0.25, y - r * 0.25, r * 0.35); g.fillStyle = '#ffe2ae'; g.fill(); };
  // 走路：两条腿（手臂相反）前后摆，迈出去的脚抬一点
  const swing = ([a, b, c], k, reach) => [a, [b[0] + k * reach * 0.55, b[1] + (low ? 0 : Math.max(0, k) * 1.5)], [c[0] + k * reach, c[1] + (low ? 0 : Math.max(0, k) * 2.5)]];
  const leg = (bones, k) => {
    const [a, b, c] = swing(bones, k, low ? 3 : pose === 'curl' ? 1 : pose === 'crouch' ? 3 : 7);
    stick(a, b, 6.4); stick(b, c, 5.6); joint(b, 2.1);
    const [x, y] = at(c); g.fillStyle = '#3a2f3d'; g.strokeStyle = LINE; g.lineWidth = 0.9;
    if (low) rr(g, x - 4, y - 3.4, 6, 6.8, 2); else rr(g, x - 3.6, y - 1.2, 9, 6.2, 2.2); g.fill(); g.stroke();
  };
  const arm = (bones, k) => { const [a, b, c] = swing(bones, k, low ? 3 : 4); stick(a, b, 5); stick(b, c, 4.4, [colors.light, colors.base, colors.dark]); joint(a, 2.3); };
  const torso = () => {
    const [x1, y1] = at(rig.n), [x2, y2] = at(rig.h), w = rig.w, len = Math.hypot(x2 - x1, y2 - y1), pad = Math.min(w / 2, 8);
    g.save(); g.translate(x1, y1); g.rotate(Math.atan2(y2 - y1, x2 - x1));
    const l = g.createLinearGradient(0, w / 2, 0, -w / 2); l.addColorStop(0, colors.light); l.addColorStop(0.4, colors.base); l.addColorStop(1, colors.dark);
    // 上宽下窄的背心
    g.beginPath(); g.moveTo(-pad + 3, -w / 2); g.lineTo(len * 0.6, -w * 0.4); g.quadraticCurveTo(len + pad, -w * 0.46, len + pad, 0); g.quadraticCurveTo(len + pad, w * 0.46, len * 0.6, w * 0.4); g.lineTo(-pad + 3, w / 2); g.quadraticCurveTo(-pad, w / 2, -pad, w / 2 - 3); g.lineTo(-pad, -w / 2 + 3); g.quadraticCurveTo(-pad, -w / 2, -pad + 3, -w / 2); g.closePath();
    g.fillStyle = l; g.fill(); g.strokeStyle = LINE; g.lineWidth = 1.1; g.stroke();
    g.fillStyle = '#2a2233d0'; g.fillRect(len - 1, -w * 0.41, 3.4, w * 0.82); g.fillStyle = '#ffd36a'; g.fillRect(len - 0.8, -1.6, 3, 3.2);
    const r = Math.min(5.6, w * 0.33); for (const [c, k] of [['#fff7e8', 1], ['#e63950', 0.68], ['#fff7e8', 0.34]]) { disc(g, len * 0.36, 0, r * k); g.fillStyle = c; g.fill(); }
    g.restore();
  };
  const head = () => {
    const [x, y] = at(rig.head), r = 10, l = g.createRadialGradient(x - r * 0.4, y - r * 0.35, r * 0.15, x, y, r); l.addColorStop(0, '#ffe0a8'); l.addColorStop(0.55, '#e0a45e'); l.addColorStop(1, '#a5652f');
    g.save(); g.translate(x, y); if (pose === 'bend') g.rotate(0.3); else if (pose === 'curl') g.rotate(0.35); g.translate(-x, -y);
    disc(g, x, y, r); g.fillStyle = l; g.fill(); g.strokeStyle = LINE; g.lineWidth = 1.1; g.stroke();
    // 头盔
    g.save(); disc(g, x, y, r - 0.4); g.clip();
    const hg = g.createLinearGradient(x, y - r, x, y); hg.addColorStop(0, colors.light); hg.addColorStop(0.4, colors.base); hg.addColorStop(1, colors.dark); g.fillStyle = hg; g.beginPath(); g.ellipse(x, y - r * 0.22, r * 1.08, r * 0.95, 0, Math.PI, TAU); g.fill();
    g.fillStyle = '#ffffff66'; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.68, r * 0.3, r * 0.13, -0.5, 0, TAU); g.fill(); g.restore();
    g.fillStyle = '#2a2233'; rr(g, x - r, y - r * 0.34, r * 2, r * 0.22, 1); g.fill();
    // 侧身只露一只眼
    const one = pose === 'side', ex = x + r * (one ? 0.42 : 0.2), ey = y + r * 0.18;
    for (const k of one ? [0] : [-0.36, 0.36]) { g.beginPath(); g.ellipse(ex + k * r, ey, r * 0.21, r * (scared ? 0.3 : 0.25), 0, 0, TAU); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = LINE; g.lineWidth = 0.6; g.stroke(); disc(g, ex + k * r + r * 0.05, ey, r * (scared ? 0.09 : 0.15)); g.fillStyle = '#23130b'; g.fill(); }
    g.strokeStyle = LINE; g.lineWidth = 0.9; g.beginPath(); if (scared) { g.ellipse(ex, y + r * 0.64, r * 0.12, r * 0.16, 0, 0, TAU); g.fillStyle = '#5a1f1a'; g.fill(); } else g.arc(ex, y + r * 0.46, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.restore();
  };
  g.save();
  g.fillStyle = '#00000055'; g.beginPath(); g.ellipse(0, 1.5, low ? 46 : pose === 'bend' ? 26 : 18, 3, 0, 0, TAU); g.fill();
  if (fall > 0) { g.translate(-f * fall * 16, 0); g.rotate(-f * fall * (low ? 0.1 : 1.45)); }
  g.scale(f * (1 + squash * 0.12), 1 - squash * 0.14);
  g.lineJoin = 'round';
  // 后侧的手脚先画，再躯干、头，最后是前侧的手脚
  const pair = rig.legs.length > 1;
  if (pose !== 'curl') leg(rig.legs[0], -sway);
  if (rig.arms.length > 1) arm(rig.arms[0], sway);
  if (pair) leg(rig.legs[1], sway);
  if (low) arm(rig.arms[0], sway);
  if (pose !== 'bend') stick(rig.n, [(rig.n[0] + rig.head[0]) / 2, (rig.n[1] + rig.head[1]) / 2], 5);
  torso();
  if (pose === 'curl') leg(rig.legs[0], sway);
  head();
  if (!low) arm(rig.arms.at(-1), -sway);
  if (flash > 0) {
    g.globalAlpha = flash * 0.65; g.fillStyle = '#ff2b3f';
    for (const p of bodyParts({ x: 0, pose, face: 1 })) { if (p.kind === 'circle') { disc(g, p.x, -p.y, p.r); g.fill(); } else { rr(g, p.x, -p.y - p.h, p.w, p.h, Math.min(p.w, p.h) / 2); g.fill(); } }
  }
  g.restore();
}
