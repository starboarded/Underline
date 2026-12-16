// Underline city editor (hosted site only). Approved editors draw a city in three steps: its water and islands;
// the stations that arrive in each of weeks 1 to 20, with the pair of upgrades offered as each week ends; and its
// details (name, starting stock, how busy it gets and the unlock they suggest). They save it to carry on another
// time and submit it for an admin to review, test-play and publish. online.js opens the editor and keeps cities in
// the database; the editor draws with the game's own code (window.UL.lib) and test-plays through window.UL.test.
(() => {
'use strict';
const UL = window.UL;
if (!UL || !UL.lib) return;
const K = UL.lib, PW = K.PW, PH = K.PH, EXT = K.EXTENT, WEEKS = K.LEVEL_WEEKS, DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem('underline.' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('underline.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem('underline.' + k); } catch (e) { /* storage unavailable */ } }
};
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const plural = (n, w, p = w + 's') => n + ' ' + (n === 1 ? w : p);

// ---------- the level ----------
// A level is plain data (saved as the database row's data): the details, the water as polygons, the stations
// (each with its week, 1 to 20, and in week 1 whether it is there from the start; their order is the order they
// arrive in) and offers, the pair offered at the end of each week: L a line, X two crossings, C a carriage,
// I an interchange. The editor also keeps the water as a painted grid (the row's grid), which the polygons are
// traced from, so it can be painted on again.
const OFFERS = 'LX LC CI XL CI LC XI CI LC CI XC CI LI CI XC CI LC CI XI CI'.split(' ');
const UPGRADES = [['L', 'New line'], ['X', '2 crossings'], ['C', 'Carriage'], ['I', 'Interchange']];
const MIN_GAP = 46, MAX_STATIONS = 90, MAX_WEEK = 12, EDGE_X = PW / 2 - 24, EDGE_Y = PH / 2 - 20, NEAR_WATER = 12;
const PACE_INFO = {
  calm: ['Calm', 'Riders arrive at a steady pace, like London.'],
  busy: ['Busy', 'Crowds turn up, and it gets busier every week, like Seattle.'],
  hectic: ['Hectic', 'Big crowds and little patience, like Hong Kong.'],
  brutal: ['Brutal', 'Busier faster than anywhere, like Sydney.'],
};
function blankLevel() {
  return { v: 1, title: '', region: '', blurb: '', cross: 'tunnel', palette: 'london', pace: 'calm', speed: 'normal',
    start: { lines: 3, trains: 3, cross: 3 }, unlock: { from: 'london', score: 300 }, stations: [], offers: OFFERS.slice(), water: [] };
}
// Anything read back from storage or the database, made whole and kept within the editor's limits.
function cleanLevel(d) {
  const L = blankLevel(), s = d && typeof d === 'object' ? d : {}, str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  L.title = str(s.title, 40); L.region = str(s.region, 40); L.blurb = str(s.blurb, 160);
  if (s.cross === 'bridge') L.cross = 'bridge';
  if (K.PALETTES[s.palette]) L.palette = s.palette;
  if (PACE_INFO[s.pace]) L.pace = s.pace;
  if (s.speed === 'fast') L.speed = 'fast';
  const st = s.start || {}, num = (v, d, a, b) => Number.isFinite(+v) && v !== null && v !== '' ? clamp(Math.round(+v), a, b) : d;
  L.start = { lines: num(st.lines, 3, 1, K.MAX_LINES), trains: num(st.trains, 3, 1, 9), cross: num(st.cross, 3, 0, 20) };
  L.unlock = s.unlock === null ? null : s.unlock && K.CITY_ORDER.includes(s.unlock.from) ? { from: s.unlock.from, score: num(s.unlock.score, 300, 1, 5000) } : L.unlock;
  L.stations = (Array.isArray(s.stations) ? s.stations : []).filter(x => x && Number.isFinite(x.x) && Number.isFinite(x.y) && K.SHAPES.includes(x.shape)).slice(0, MAX_STATIONS * 2)
    .map(x => { const week = clamp(Math.round(x.week) || 1, 1, WEEKS); return { x: Math.round(x.x * 10) / 10, y: Math.round(x.y * 10) / 10, shape: x.shape, week, start: !!x.start && week === 1 }; });
  L.offers = Array.from({ length: WEEKS }, (_, i) => { const p = Array.isArray(s.offers) ? String(s.offers[i] || '') : ''; return /^[LXCI]{2}$/.test(p) && p[0] !== p[1] ? p : OFFERS[i]; });
  L.water = Array.isArray(s.water) ? s.water.filter(r => Array.isArray(r) && r.length >= 6 && r.every(Number.isFinite)) : [];
  return L;
}
// The play-test result a city was saved with (see difficulty), if any.
function savedDiff(s) {
  const d = s && s.difficulty;
  return d && typeof d.fp === 'string' && Number.isFinite(+d.score) && Number.isFinite(+d.days) ? { fp: d.fp.slice(0, 16), score: clamp(+d.score, 1, 10), days: clamp(+d.days, 0, 140) } : null;
}

// ---------- the water grid ----------
// Water is painted on a grid of C-unit cells covering the whole map (the play area and the margin around it that
// wide screens show). Each cell holds how much of it is water, 0 to 255, so painted edges are smooth. It lives in
// the alpha of an offscreen canvas, which the canvas's own antialiased drawing paints on.
const C = 4, GX = -1190, GY = -744, GW = 595, GH = 372;
const mc = document.createElement('canvas'); mc.width = GW; mc.height = GH;
const mx = mc.getContext('2d', { willReadFrequently: true });
const toGrid = c => c.setTransform(1 / C, 0, 0, 1 / C, -GX / C, -GY / C);
function readGrid() { const d = mx.getImageData(0, 0, GW, GH).data, g = new Uint8Array(GW * GH); for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 3]; return g; }
function writeGrid(g) { const im = mx.createImageData(GW, GH); for (let i = 0; i < g.length; i++) im.data[i * 4 + 3] = g[i]; mx.setTransform(1, 0, 0, 1, 0, 0); mx.putImageData(im, 0, 0); }
// Saved as runs of equal cells: each run is its value then its length (7 bits a byte, low first), in base64.
function encodeGrid(g) {
  const out = [];
  for (let i = 0; i < g.length;) {
    const v = g[i]; let n = 1; while (i + n < g.length && g[i + n] === v) n++;
    out.push(v); let m = n; while (m >= 128) { out.push(m & 127 | 128); m >>>= 7; } out.push(m);
    i += n;
  }
  let s = ''; for (let k = 0; k < out.length; k += 8192) s += String.fromCharCode.apply(null, out.slice(k, k + 8192));
  return 'g1:' + GW + 'x' + GH + ':' + btoa(s);
}
function decodeGrid(str) {
  const m = /^g1:(\d+)x(\d+):([A-Za-z0-9+/=]*)$/.exec(typeof str === 'string' ? str : '');
  if (!m || +m[1] !== GW || +m[2] !== GH) return null;
  let b; try { b = atob(m[3]); } catch (e) { return null; }
  const g = new Uint8Array(GW * GH); let i = 0, k = 0;
  while (k < b.length) {
    const v = b.charCodeAt(k++); let n = 0, sh = 0, c;
    do { if (k >= b.length || sh > 28) return null; c = b.charCodeAt(k++); n += (c & 127) * 2 ** sh; sh += 7; } while (c & 128);
    if (i + n > g.length) return null;
    g.fill(v, i, i + n); i += n;
  }
  return i === g.length ? g : null;
}
// Polygons onto the grid: a city's water, or a level saved without its grid.
function paintPolys(polys) {
  mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, GW, GH);
  if (!polys.length) return;
  const p = new Path2D();
  for (const r of polys) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); }
  toGrid(mx); mx.fillStyle = '#000'; mx.fill(p, 'evenodd'); mx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------- tracing the water ----------
// The grid's half-way line, traced with marching squares, smoothed a little and thinned out, gives the
// coastlines the game draws. The grid is framed by a copy of its edge and then a ring of land, so water reaching
// the edge carries on just past it and every outline closes.
const ISO = 127.5, VW = GW + 4, VH = GH + 4;
const vF = new Float32Array(VW * VH), vN1 = new Int32Array(VW * VH * 2).fill(-1), vN2 = new Int32Array(VW * VH * 2).fill(-1);
const vX = new Float32Array(VW * VH * 2), vY = new Float32Array(VW * VH * 2), vSeen = new Uint8Array(VW * VH * 2);
function vectorize(g) {
  for (let j = 0; j < VH; j++) for (let i = 0; i < VW; i++)
    vF[j * VW + i] = i === 0 || j === 0 || i === VW - 1 || j === VH - 1 ? 0 : g[clamp(j - 2, 0, GH - 1) * GW + clamp(i - 2, 0, GW - 1)];
  const touched = [], wx = i => GX + (i - 1.5) * C, wy = j => GY + (j - 1.5) * C;
  const pt = id => {
    if (vN1[id] >= 0) return;
    const cell = id >> 1, i = cell % VW, j = (cell - i) / VW, a = vF[cell];
    if (id & 1) { const b = vF[cell + VW], t = (ISO - a) / (b - a); vX[id] = wx(i); vY[id] = wy(j) + t * C; }
    else { const b = vF[cell + 1], t = (ISO - a) / (b - a); vX[id] = wx(i) + t * C; vY[id] = wy(j); }
  };
  const link = (a, b) => {
    pt(a); pt(b);
    if (vN1[a] < 0) { vN1[a] = b; touched.push(a); } else vN2[a] = b;
    if (vN1[b] < 0) { vN1[b] = a; touched.push(b); } else vN2[b] = a;
  };
  for (let j = 0; j < VH - 1; j++) for (let i = 0; i < VW - 1; i++) {
    const o = j * VW + i, a = vF[o], b = vF[o + 1], c = vF[o + VW + 1], d = vF[o + VW];
    const k = (a > ISO ? 8 : 0) | (b > ISO ? 4 : 0) | (c > ISO ? 2 : 0) | (d > ISO ? 1 : 0);
    if (k === 0 || k === 15) continue;
    const top = o * 2, bot = (o + VW) * 2, lef = o * 2 + 1, rig = (o + 1) * 2 + 1;
    if (k === 1 || k === 14) link(lef, bot);
    else if (k === 2 || k === 13) link(bot, rig);
    else if (k === 3 || k === 12) link(lef, rig);
    else if (k === 4 || k === 11) link(top, rig);
    else if (k === 6 || k === 9) link(top, bot);
    else if (k === 7 || k === 8) link(top, lef);
    else if ((k === 5) === ((a + b + c + d) / 4 > ISO)) { link(top, lef); link(bot, rig); }
    else { link(top, rig); link(lef, bot); }
  }
  const rings = [];
  for (const s of touched) {
    if (vSeen[s]) continue;
    const r = []; let prev = -1, cur = s;
    while (cur >= 0 && !vSeen[cur]) { vSeen[cur] = 1; r.push(vX[cur], vY[cur]); const nx = vN1[cur] !== prev ? vN1[cur] : vN2[cur]; prev = cur; cur = nx; }
    if (r.length >= 8) rings.push(r);
  }
  for (const s of touched) { vN1[s] = -1; vN2[s] = -1; vSeen[s] = 0; }
  return rings.filter(r => Math.abs(ringArea(r)) >= 3 * C * C).map(r => simplify(chaikin(r), .45)).filter(r => r.length >= 6)
    .map(r => r.map(v => Math.round(v * 10) / 10));
}
function ringArea(r) { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return a / 2; }
function chaikin(r) {
  const n = r.length / 2, o = new Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x0 = r[i * 2], y0 = r[i * 2 + 1], x1 = r[j * 2], y1 = r[j * 2 + 1];
    o[i * 4] = .75 * x0 + .25 * x1; o[i * 4 + 1] = .75 * y0 + .25 * y1; o[i * 4 + 2] = .25 * x0 + .75 * x1; o[i * 4 + 3] = .25 * y0 + .75 * y1;
  }
  return o;
}
// Douglas-Peucker on a closed ring, split at the point furthest from its first.
function simplify(r, tol) {
  const n = r.length / 2; if (n < 8) return r;
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = (r[i * 2] - r[0]) ** 2 + (r[i * 2 + 1] - r[1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  const stack = [[0, far], [far, n]], t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop(); if (b - a < 2) continue;
    const ax = r[a * 2], ay = r[a * 2 + 1], bx = r[(b % n) * 2], by = r[(b % n) * 2 + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    let bi = -1, bd = t2;
    for (let i = a + 1; i < b; i++) {
      const px = r[i * 2] - ax, py = r[i * 2 + 1] - ay;
      const d = L2 ? (px * dy - py * dx) ** 2 / L2 : px * px + py * py;
      if (d > bd) { bd = d; bi = i; }
    }
    if (bi >= 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(r[i * 2], r[i * 2 + 1]);
  return o;
}
function pathOf(polys) {
  const p = new Path2D();
  for (const r of polys) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); }
  return p;
}
// The game's water test (K.buildMask), on the traced polygons: what a station is checked against.
function maskOf(polys) { return K.buildMask({ extent: EXT, p2d: pathOf(polys) }); }
function wetAt(M, x, y) {
  const i = Math.floor((x - M.x0) * M.k), j = Math.floor((y - M.y0) * M.k);
  return i >= 0 && j >= 0 && i < M.w && j < M.h && M.mask[j * M.w + i] === 1;
}
function nearWet(M, x, y, r) {
  if (wetAt(M, x, y)) return 2;
  for (let a = 0; a < 16; a++) if (wetAt(M, x + Math.cos(a * Math.PI / 8) * r, y + Math.sin(a * Math.PI / 8) * r)) return 1;
  for (let a = 0; a < 8; a++) if (wetAt(M, x + Math.cos(a * Math.PI / 4) * r / 2, y + Math.sin(a * Math.PI / 4) * r / 2)) return 1;
  return 0;
}


// ---------- page ----------
document.head.insertAdjacentHTML('beforeend', `<style>
#ed{position:fixed;inset:0;z-index:5;background:#DEE1D8;touch-action:none;overscroll-behavior:none}
#ed[hidden]{display:none}
#edc{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
#ed .panel{z-index:1}
.edbar{top:10px;left:10px;right:10px;display:flex;align-items:center;gap:8px 12px;padding:6px 8px;flex-wrap:wrap}
.edbar .btn{height:40px;padding:0 14px}
.edname{display:grid;line-height:1.15;margin-right:auto;flex:1 1 0;min-width:110px;max-width:280px}
.edname b{font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.edname span{font-size:13px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.edname span.warn{color:#B4232A}
.edsteps{display:flex;background:rgba(26,31,41,.06);border-radius:10px;padding:3px;gap:2px}
.edsteps button{height:36px;border:0;border-radius:8px;background:transparent;padding:0 12px 0 8px;font-weight:600;display:flex;align-items:center;gap:7px;cursor:pointer}
.edsteps button i{font-style:normal;width:20px;height:20px;border-radius:10px;display:grid;place-items:center;font-size:12px;background:rgba(26,31,41,.12)}
.edsteps button[aria-selected=true]{background:var(--ink);color:#fff}
.edsteps button[aria-selected=true] i{background:#fff;color:var(--ink)}
.edsteps button:hover:not([aria-selected=true]){background:rgba(26,31,41,.08)}
.edact{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.edact .iconbtn[disabled]{opacity:.35;cursor:default}
.edside{top:var(--edtop,74px);left:10px;bottom:10px;width:316px;overflow-y:auto;padding:14px 16px 16px;overscroll-behavior:contain}
.edside h2{font-size:24px;margin:0;line-height:1.1;letter-spacing:-.01em}
.edp{margin:6px 0 10px;color:var(--mute);font-size:14px;line-height:1.4}
.edsmall{margin:6px 0 0;color:var(--mute);font-size:13px;line-height:1.35}
.edlab{display:block;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mute);margin:16px 0 6px}
.edlab b{color:var(--ink);font-family:"Barlow Condensed",Barlow,sans-serif;font-size:15px;letter-spacing:0;margin-left:4px}
.seg{display:flex;background:rgba(26,31,41,.06);border-radius:10px;padding:3px;gap:2px}
.seg button{flex:1;height:36px;border:0;border-radius:8px;background:transparent;font-weight:600;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 6px}
.seg button[aria-pressed=true]{background:#fff;box-shadow:0 1px 3px rgba(26,31,41,.2)}
.seg button:hover:not([aria-pressed=true]){background:rgba(26,31,41,.07)}
.seg button:disabled{opacity:.45;cursor:default}
.edtools{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.edtools button{height:62px;border:1.5px solid var(--edge);border-radius:10px;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-weight:600;font-size:13px;cursor:pointer}
.edtools button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.edtools button:hover{border-color:var(--ink)}
.edshapes{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}
.edshapes button{height:44px;border:1.5px solid var(--edge);border-radius:9px;background:#fff;display:grid;place-items:center;cursor:pointer;padding:0}
.edshapes button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink);background:rgba(31,111,222,.08)}
.edshapes button:hover{border-color:var(--ink)}
.edshapes.sm button{height:36px}
.edshapes img{pointer-events:none}
.edoffer{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.edoffer button{min-height:44px;border:1.5px solid var(--edge);border-radius:9px;background:#fff;display:flex;align-items:center;gap:8px;padding:4px 10px;font-weight:600;font-size:14px;text-align:left;cursor:pointer}
.edoffer button svg{flex:none;width:28px;height:20px}
.edoffer button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink);background:rgba(31,111,222,.08)}
.edoffer button:disabled{cursor:default}
.edrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.edrow .btn{height:40px;padding:0 14px;flex:1}
.edwide{width:100%;margin-top:10px}
.btn.danger{border-color:#C2272D;color:#C2272D}
.btn:disabled{opacity:.45;cursor:default}
.edside select,.edside input[type=text],.edside input[type=number],.edside textarea{width:100%;font:inherit;font-size:15px;font-weight:600;color:var(--ink);border:1.5px solid rgba(26,31,41,.3);border-radius:9px;padding:0 10px;height:40px;background:#fff}
.edside textarea{height:auto;min-height:64px;padding:8px 10px;resize:vertical;line-height:1.35;font-weight:500}
.edside select:focus,.edside input:focus,.edside textarea:focus{outline:3px solid var(--blue);outline-offset:1px;border-color:var(--ink)}
.edside input[type=range]{width:100%;accent-color:var(--ink)}
.edfield{display:grid;gap:4px;margin-top:12px;font-size:14px;font-weight:600}
.edfield small{font-weight:500;color:var(--mute);font-size:12.5px}
.edchk{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600;margin-top:12px;cursor:pointer}
.edchk input{width:18px;height:18px;accent-color:var(--ink)}
.edwkhead{display:flex;align-items:center;gap:6px}
.edwkhead h2{flex:1;text-align:center}
.edwkhead .iconbtn{border:1.5px solid var(--edge)}
.edsel{margin-top:16px;border:1.5px solid var(--blue);border-radius:12px;padding:2px 12px 12px;background:rgba(31,111,222,.04)}
.edsel .edlab{margin-top:10px}
.ederr{color:#B4232A !important;font-weight:600}
.edstep{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;margin-top:8px;font-size:14px;font-weight:600}
.edstep .num{display:flex;align-items:center;border:1.5px solid rgba(26,31,41,.3);border-radius:9px;overflow:hidden;background:#fff}
.edstep .num button{width:34px;height:34px;border:0;background:transparent;font-size:18px;font-weight:700;cursor:pointer}
.edstep .num button:hover{background:rgba(26,31,41,.07)}
.edstep .num b{min-width:26px;text-align:center;font-family:"Barlow Condensed",Barlow,sans-serif;font-size:19px}
.edpals{display:grid;gap:5px}
.edpals button{display:flex;gap:3px;align-items:center;padding:6px 8px;border:1.5px solid var(--edge);border-radius:9px;background:#fff;cursor:pointer}
.edpals button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.edpals i{flex:1;height:10px;border-radius:5px}
.edpals span{font-size:12px;font-weight:600;color:var(--mute);width:72px;text-align:left;white-space:nowrap}
.edpace{display:grid;gap:5px}
.edpace button{display:grid;text-align:left;padding:7px 10px;border:1.5px solid var(--edge);border-radius:9px;background:#fff;cursor:pointer;line-height:1.25}
.edpace button b{font-size:15px}
.edpace button span{font-size:12.5px;color:var(--mute)}
.edpace button[aria-pressed=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
.edunl{display:grid;grid-template-columns:90px 1fr;gap:6px;margin-top:8px}
.edcheck{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.edcheck li{display:grid;grid-template-columns:20px 1fr;gap:6px;font-size:13.5px;line-height:1.35;align-items:start}
.edcheck li::before{content:"";width:16px;height:16px;border-radius:8px;margin-top:1px;background:#2E9D5B}
.edcheck li.err::before{background:#C2272D}
.edcheck li.warn::before{background:#D99A1C}
.edcheck button{grid-column:2;justify-self:start}
.edcheck[hidden],.eddiffbox[hidden]{display:none}
.edtabs{display:flex;gap:4px;margin:18px 0 2px;border-bottom:1.5px solid var(--edge)}
.edtabs button{border:0;background:none;font:inherit;font-weight:650;font-size:13.5px;padding:7px 10px 8px;margin-bottom:-1.5px;border-bottom:2.5px solid transparent;color:var(--mute);cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.edtabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--ink)}
.edtabs span{font-size:11.5px;font-weight:700;border-radius:9px;padding:1px 6px;background:rgba(26,31,41,.08)}
.edtabs span:empty{display:none}
.edtabs span.easy,.eddiff.easy b{color:#1F7A45}.edtabs span.mid,.eddiff.mid b{color:#A86B00}.edtabs span.hard,.eddiff.hard b{color:#B4232A}
.eddiffbox{padding-top:10px}
.eddiff{display:grid;grid-template-columns:auto auto 1fr;align-items:baseline;gap:2px 4px}
.eddiff b{font-size:40px;line-height:1;font-weight:750}
.eddiff>span{font-size:15px;color:var(--mute);font-weight:650}
.eddiff p{margin:0 0 0 10px;font-size:13px;line-height:1.35;align-self:center}
.eddbars{display:flex;align-items:flex-end;gap:2px;height:44px;margin-top:4px}
.eddbars i{flex:1;height:calc(var(--a) * 100%);min-height:2px;border-radius:2px 2px 0 0;background:rgba(26,31,41,.28)}
.eddbars i.lost{background:#D99A1C}
.eddaxis{display:flex;justify-content:space-between;font-size:11px;color:var(--mute);margin-top:2px}
.edweeks{left:338px;right:64px;bottom:10px;display:flex;align-items:stretch;gap:3px;padding:6px;overflow-x:auto}
.edweeks[hidden]{display:none}
.edweeks .wk{flex:1 0 34px;min-width:34px;height:52px;border:0;border-radius:8px;background:transparent;display:grid;grid-template-rows:1fr auto;justify-items:center;align-items:end;padding:4px 0 3px;cursor:pointer;position:relative}
.edweeks .wk:hover{background:rgba(26,31,41,.07)}
.edweeks .wk[aria-pressed=true]{background:var(--ink);color:#fff}
.edweeks .wk i{width:12px;border-radius:3px 3px 0 0;background:rgba(26,31,41,.28);height:calc(var(--n) * 3px);max-height:26px;min-height:0}
.edweeks .wk[aria-pressed=true] i{background:rgba(255,255,255,.6)}
.edweeks .wk b{font-family:"Barlow Condensed",Barlow,sans-serif;font-size:16px;line-height:1}
.edweeks .wk.bad::after{content:"";position:absolute;top:4px;right:5px;width:7px;height:7px;border-radius:4px;background:#C2272D}
.edweeks .wklab{writing-mode:vertical-rl;transform:rotate(180deg);font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);text-align:center}
.edzoom{right:10px;bottom:10px;display:flex;flex-direction:column;padding:3px;gap:2px}
.edzoom .iconbtn{width:40px;height:40px}
.ednote{top:var(--edtop,74px);left:338px;right:64px;padding:8px 14px;font-size:14px;line-height:1.4}
.ednote[hidden]{display:none}
.ednote b{font-weight:700}
.edhint{position:absolute;left:50%;transform:translateX(-50%);bottom:76px;z-index:1;background:rgba(255,255,255,.92);border:1px solid var(--edge);border-radius:9px;padding:6px 12px;font-size:14px;font-weight:600;pointer-events:none;max-width:min(520px,calc(100vw - 32px));text-align:center}
.edhint:empty{display:none}
.edhint.bad{color:#B4232A}
.edtoast{position:absolute;top:calc(var(--edtop,74px) + 10px);left:50%;transform:translate(-50%,-6px);z-index:2;background:var(--ink);color:#fff;padding:8px 14px;border-radius:9px;font-size:15px;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none;max-width:calc(100vw - 32px)}
.edtoast.on{opacity:1;transform:translate(-50%,0)}
#ed .veil{z-index:3}
#ed .linkbtn{border:0;background:none;padding:0;font:inherit;font-size:13px;font-weight:600;color:var(--blue);text-decoration:underline;cursor:pointer}
#edCard .row{margin-top:6px}
#edCard.wide{width:min(680px,calc(100vw - 24px));max-width:none}
.edpickwrap{max-height:min(62vh,560px);overflow-y:auto;margin:0 -6px;padding:0 6px 4px}
.edpickwrap .edlab{margin-top:10px}
.edpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
.edpick button{display:grid;gap:4px;padding:5px 5px 7px;border:1.5px solid var(--edge);border-radius:10px;background:#fff;cursor:pointer;font-weight:600;font-size:13.5px;text-align:left}
.edpick button:hover,.edpick button:focus-visible{border-color:var(--ink)}
.edpick canvas{width:100%;aspect-ratio:1.6;border-radius:6px;display:block}
.edpick span{padding:0 3px}
@media(max-width:520px){.edpick{grid-template-columns:repeat(2,1fr)}}
.edhelp{max-height:min(60vh,520px);overflow-y:auto;margin:4px -4px 10px;padding:0 4px}
.edhelp table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.35}
.edhelp th{text-align:left;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--mute);padding:12px 0 4px}
.edhelp td{padding:4px 0;vertical-align:top;border-top:1px solid var(--edge)}
.edhelp td:first-child{font-weight:700;width:96px;padding-right:10px}
.edhelp kbd{font:600 12px Barlow,sans-serif;border:1px solid rgba(26,31,41,.3);border-bottom-width:2px;border-radius:5px;padding:0 5px;background:#fff;white-space:nowrap}
@media(max-width:820px) and (orientation:portrait){
 .edside{top:auto;left:0;right:0;bottom:0;width:auto;max-height:44vh;border-radius:14px 14px 0 0}
 .edweeks{left:0;right:0;bottom:calc(44vh + 4px);border-radius:10px}
 .edzoom{bottom:calc(44vh + 70px);right:8px}
 .ednote{left:10px;right:10px}
 .edhint{bottom:calc(44vh + 72px)}
 .edname{max-width:none}
}
@media(max-width:520px){.edbar .btn{padding:0 10px}.edsteps button{padding:0 8px 0 6px}.edsteps button span,.edbar [data-e=close] span{display:none}.edname{min-width:70px}}
@media(max-height:520px) and (orientation:landscape){
 .edbar{top:6px;left:6px;right:6px;padding:4px 6px}.edbar .btn{height:34px;padding:0 10px}.edbar .iconbtn{width:34px;height:34px}
 .edsteps{padding:2px}.edsteps button{height:30px;padding:0 6px}.edsteps button span,.edbar [data-e=close] span{display:none}
 .edname b{font-size:15px}.edname span{font-size:12px}
 .edside{left:6px;bottom:6px;width:264px;padding:10px 12px 12px}.edside h2{font-size:20px}
 .edweeks{left:278px;bottom:6px;padding:4px}.edweeks .wk{height:40px}.edweeks .wklab{display:none}
 .ednote{left:278px}.edzoom{bottom:6px}.edzoom .iconbtn{width:34px;height:34px}
 .edhint{bottom:58px}
}
</style>`);

const SVG = {
  close: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  undo: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4L3 8l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3.5 8H12a5 5 0 0 1 0 10H8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  redo: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M13 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16.5 8H8a5 5 0 0 0 0 10h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  plus: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 3v12M3 9h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  minus: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 9h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  fit: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3L5 9l6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M7 3l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  brush: '<svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true"><path d="M3 17c3-9 7 1 10-6s7-6 10-3" fill="none" stroke="#A6CFE5" stroke-width="7" stroke-linecap="round"/><path d="M3 17c3-9 7 1 10-6s7-6 10-3" fill="none" stroke="#1A1F29" stroke-width="1.4" stroke-linecap="round" stroke-dasharray="1 3"/></svg>',
  river: '<svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true"><path d="M2 16C8 16 8 6 13 6s5 10 11 10" fill="none" stroke="#A6CFE5" stroke-width="6" stroke-linecap="round"/><circle cx="2.5" cy="16" r="2.2" fill="#1A1F29"/><circle cx="13" cy="6" r="2.2" fill="#1A1F29"/><circle cx="23.5" cy="16" r="2.2" fill="#1A1F29"/></svg>',
  area: '<svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true"><path d="M3 15L8 3l14 4-3 12z" fill="#A6CFE5" stroke="#1A1F29" stroke-width="1.4" stroke-linejoin="round"/><circle cx="3" cy="15" r="2" fill="#1A1F29"/><circle cx="8" cy="3" r="2" fill="#1A1F29"/><circle cx="22" cy="7" r="2" fill="#1A1F29"/><circle cx="19" cy="19" r="2" fill="#1A1F29"/></svg>',
};
const UPGRADE_ICON = {
  L: c => `<svg viewBox="0 0 56 40" aria-hidden="true"><path d="M6 30h18l12-12h14" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  X: (c, cross) => cross === 'bridge' ? `<svg viewBox="0 0 56 40" aria-hidden="true"><path d="M4 28h48" stroke="${K.INK}" stroke-width="4" stroke-linecap="round"/><path d="M8 28q20-22 40 0" fill="none" stroke="${K.INK}" stroke-width="3"/><path d="M4 34q6-3 12 0t12 0 12 0 12 0" fill="none" stroke="${K.SHORE}" stroke-width="2.5"/></svg>`
    : `<svg viewBox="0 0 56 40" aria-hidden="true"><path d="M10 34V22a18 18 0 0 1 36 0v12" fill="none" stroke="${K.INK}" stroke-width="4"/><path d="M18 34V24a10 10 0 0 1 20 0v10" fill="none" stroke="${K.INK}" stroke-width="2.5"/></svg>`,
  C: () => `<svg viewBox="0 0 56 40" aria-hidden="true"><rect x="4" y="13" width="22" height="14" rx="3" fill="${K.INK}"/><rect x="30" y="13" width="22" height="14" rx="3" fill="none" stroke="${K.INK}" stroke-width="2.5" stroke-dasharray="4 3"/></svg>`,
  I: () => `<svg viewBox="0 0 56 40" aria-hidden="true"><circle cx="28" cy="20" r="16" fill="#fff" stroke="${K.INK}" stroke-width="3"/><circle cx="28" cy="20" r="8" fill="${K.INK}"/></svg>`,
};
const ICONS = {};
function shapeIcon(sh, size = 26) {
  const key = sh + size;
  if (!ICONS[key]) {
    const c = document.createElement('canvas'), d = 2; c.width = c.height = size * d;
    const x = c.getContext('2d'); x.scale(d, d); x.lineJoin = 'round';
    K.shapePath(x, sh, size / 2, size / 2 + (sh === 'triangle' ? -size * .04 : 0), size * .27); x.lineWidth = 2.4; x.strokeStyle = K.CASE; x.stroke(); x.fillStyle = K.INK; x.fill();
    ICONS[key] = c.toDataURL();
  }
  return `<img src="${ICONS[key]}" width="${size}" height="${size}" alt="">`;
}
const SHAPE_NAME = { circle: 'Circle', triangle: 'Triangle', square: 'Square', pentagon: 'Pentagon', star: 'Star', diamond: 'Diamond', cross: 'Cross', hexagon: 'Hexagon', drop: 'Drop' };

let root = null, cv = null, ctx = null;
const $e = id => document.getElementById(id);
function build() {
  root = document.createElement('div'); root.id = 'ed'; root.hidden = true;
  root.innerHTML = `<canvas id="edc" aria-label="City map"></canvas>
    <header class="panel edbar">
      <button class="btn" data-e="close">${SVG.close}<span style="margin-left:6px">Close</span></button>
      <div class="edname"><b id="edName"></b><span id="edState" role="status"></span></div>
      <nav class="edsteps" role="tablist" aria-label="Steps"><button role="tab" data-step="water"><i>1</i><span>Water</span></button><button role="tab" data-step="stations"><i>2</i><span>Stations</span></button><button role="tab" data-step="details"><i>3</i><span>Details</span></button></nav>
      <div class="edact" id="edAct"></div>
    </header>
    <div class="panel ednote" id="edNote" hidden></div>
    <aside class="panel edside" id="edSide" aria-label="Tools"></aside>
    <div class="panel edweeks" id="edWeeks" role="group" aria-label="Weeks" hidden></div>
    <div class="panel edzoom" role="group" aria-label="Zoom"><button class="iconbtn" data-e="zin" aria-label="Zoom in">${SVG.plus}</button><button class="iconbtn" data-e="zout" aria-label="Zoom out">${SVG.minus}</button><button class="iconbtn" data-e="zfit" aria-label="Fit the map">${SVG.fit}</button><button class="iconbtn" data-e="help" aria-label="Controls and shortcuts" title="Controls and shortcuts (?)"><b style="font-size:18px">?</b></button></div>
    <div class="edhint" id="edHint"></div>
    <div class="edtoast" id="edToast"></div>
    <div class="veil" id="edVeil" hidden><div class="card" id="edCard" role="dialog" aria-modal="true"></div></div>
    <input type="file" id="edRefFile" accept="image/*" hidden>`;
  document.body.appendChild(root);
  $e('edRefFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; refImport(f); });
  cv = $e('edc'); ctx = cv.getContext('2d');
  const bar = root.querySelector('.edbar');
  if (window.ResizeObserver) new ResizeObserver(() => root.style.setProperty('--edtop', Math.round(bar.getBoundingClientRect().bottom + 8) + 'px')).observe(bar);
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onCancel);
  cv.addEventListener('pointerleave', () => { if (E && !E.drag && !E.stroke && !E.pan) { E.hover = null; hint(); redraw(); } });
  cv.addEventListener('dblclick', e => { if (E && !E.ro && E.step === 'water' && E.pts.length) { e.preventDefault(); finishShape(); } });
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', e => { if (E && e.code === 'Space') { E.space = false; cursor(); } });
  window.addEventListener('resize', () => { if (E && !root.hidden) { size(); fit(); } });
  window.addEventListener('beforeunload', e => { if (E && E.dirty && !E.ro) { backup(true); e.preventDefault(); e.returnValue = ''; } });
  for (const ev of ['gesturestart', 'gesturechange']) root.addEventListener(ev, e => e.preventDefault(), { passive: false });
}

// ---------- the open editor ----------
// E.rec is the database row ({ id, title, status, data, grid, admin_note, owner, updated_at }; id null until the
// first save), E.L the level being edited. E.opts comes from whoever opened it (online.js): save, submit and
// withdraw (each returns a promise of { ok, rec, error }), onClose, readOnly, actions (extra buttons) and note.
let E = null;
const keyOf = () => 'edit.' + (E.rec.id || 'new');
function open(rec, opts = {}) {
  if (!root) build();
  rec = rec || {};
  const L = cleanLevel(rec.data);
  if (!rec.id && !rec.data) L.title = '';
  E = { rec: { ...rec }, opts, L, ro: !!opts.readOnly || (!!rec.status && rec.status !== 'draft'), step: 'water', week: 1, tool: 'brush', paint: 'water', size: 44, shape: 'circle', placeStart: true,
    showLater: false, sel: -1, hover: null, cam: null, water: L.water, p2d: null, mask: null, grid: null, hist: [], hi: -1, dirty: false, saving: false, savedLocal: false,
    stroke: null, pts: [], drag: null, pan: null, ptrs: new Map(), space: false, live: true, needDraw: true, needTrace: false, lastTrace: 0, ref: null, refMove: false, refDrag: null, diff: null, diffRun: null, diffErr: '', dtab: 'checks' };
  const g = decodeGrid(rec.grid);
  if (g) writeGrid(g); else paintPolys(L.water);
  E.grid = readGrid();
  traceNow(!g);
  E.hist = [snap()]; E.hi = 0;
  // stations go to the week tab after the last one that has any, so a draft opens where its editor left off
  if (L.stations.length) { E.step = 'stations'; E.week = Math.max(...L.stations.map(s => s.week)); }
  if (E.ro) E.step = L.stations.length ? 'stations' : 'water';
  document.getElementById('menu').hidden = true;
  root.hidden = false;
  size(); renderUI(); fit();
  requestAnimationFrame(loop);
  // unsaved changes kept on this device from last time
  const b = !E.ro && ls.get(keyOf());
  if (b && b.at > (Date.parse(rec.updated_at || 0) || 0) && b.data) {
    refLoad();
    modal(`<h2>Unsaved changes</h2><p>This device kept changes to ${esc(b.data.title || 'this city')} from ${new Date(b.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} that were never saved.</p>
      <div class="row"><button class="btn pri" data-m="keep">Keep them</button><button class="btn" data-m="drop">Discard them</button></div>`, {
      keep() { restoreBackup(b); }, drop() { ls.del(keyOf()); if (!rec.id && !rec.data) { refRemove(); refStore('del', refKey(null)); startPicker(); } }
    });
  } else if (!E.ro && !rec.id && !rec.data) { refStore('del', refKey(null)); startPicker(); }
  else refLoad();
}
function restoreBackup(b) {
  E.L = cleanLevel(b.data);
  const g = decodeGrid(b.grid);
  if (g) { writeGrid(g); E.grid = readGrid(); }
  traceNow(); commit(); E.dirty = true; renderUI(); redraw();
}
function close(force) {
  if (!E) return;
  if (!force && E.dirty && !E.ro) {
    modal(`<h2>Save before closing?</h2><p>${esc(E.L.title || 'This city')} has changes that aren't saved yet.</p>
      <div class="row"><button class="btn pri" data-m="save">Save and close</button><button class="btn" data-m="discard">Close without saving</button><button class="btn" data-m="cancel">Cancel</button></div>`, {
      async save() { if (await save()) close(true); },
      discard() { ls.del(keyOf()); close(true); },
      cancel() {}
    });
    return;
  }
  const done = E.opts.onClose;
  E = null; root.hidden = true;
  if (done) done(); else { document.getElementById('menu').hidden = false; window.UL.menu(); }
}

// ---------- history ----------
// Every change is a step that Undo can take back: the level without its water, and the grid when it changed.
function snap() { const { water, ...rest } = E.L; return { grid: E.grid, json: JSON.stringify(rest) }; }
function commit() {
  const s = snap(), cur = E.hist[E.hi];
  if (cur && cur.grid === s.grid && cur.json === s.json) return;
  E.hist.length = E.hi + 1; E.hist.push(s);
  if (E.hist.length > 80) E.hist.shift();
  E.hi = E.hist.length - 1;
  changed();
}
function changed() { E.dirty = true; backup(); actUI(); }
function undo(n) {
  const to = E.hi + n; if (to < 0 || to >= E.hist.length || E.ro) return;
  E.hi = to; const s = E.hist[to], water = E.water;
  E.L = { ...JSON.parse(s.json), water };
  if (s.grid !== E.grid) { E.grid = s.grid; writeGrid(s.grid); traceNow(); }
  if (E.sel >= E.L.stations.length) E.sel = -1;
  E.pts = []; changed(); renderUI(); redraw();
}
let backupT = 0;
function backup(now) {
  clearTimeout(backupT);
  const go = () => { if (!E || E.ro || !E.dirty) return; E.savedLocal = ls.set(keyOf(), { at: Date.now(), data: { ...E.L, water: E.water }, grid: encodeGrid(E.grid) }); };
  if (now) go(); else backupT = setTimeout(go, 900);
}

// ---------- water ----------
function traceNow(fromPolys) {
  const t0 = performance.now();
  E.water = vectorize(E.grid);
  E.L.water = E.water;
  E.p2d = pathOf(E.water);
  E.mask = maskOf(E.water);
  E.needTrace = false; E.lastTrace = performance.now() - t0;
  if (fromPolys) E.grid = readGrid();
  redraw();
}
// While painting, the coastline is traced again every frame if that's quick enough on this device, and the
// painted grid itself is shown otherwise.
function traceLive() {
  const t0 = performance.now();
  E.water = vectorize(readGrid()); E.p2d = pathOf(E.water);
  if (performance.now() - t0 > 14) E.live = false;
}
function strokePath(c, pts, closed) {
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) { c.lineTo(pts[0].x + .01, pts[0].y); return; }
  if (pts.length === 2 || closed) { for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y); if (closed) c.closePath(); return; }
  // a smooth curve through the points (Catmull-Rom as Béziers)
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    c.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
}
function paintStroke(pts, width, land, kind) {
  toGrid(mx); mx.save();
  mx.globalCompositeOperation = land ? 'destination-out' : 'source-over';
  mx.fillStyle = mx.strokeStyle = '#000'; mx.lineCap = mx.lineJoin = 'round'; mx.lineWidth = width;
  if (kind === 'area') { strokePath(mx, pts, true); mx.fill(); }
  else { strokePath(mx, pts, false); mx.stroke(); }
  mx.restore(); mx.setTransform(1, 0, 0, 1, 0, 0);
}
function waterDone() { E.grid = readGrid(); traceNow(); commit(); refreshProblems(); }
// Starting maps: a few simple layouts, or any city's real water.
const TEMPLATES = {
  blank: ['No water', () => {}],
  river: ['A river', () => paintStroke([{ x: -1240, y: 70 }, { x: -760, y: -40 }, { x: -330, y: 60 }, { x: 80, y: -50 }, { x: 470, y: 50 }, { x: 860, y: -30 }, { x: 1240, y: 40 }], 46)],
  rivers: ['Two rivers meeting', () => { paintStroke([{ x: -1240, y: -40 }, { x: -700, y: 30 }, { x: -260, y: -10 }, { x: 160, y: 40 }, { x: 600, y: -20 }, { x: 1240, y: 30 }], 44); paintStroke([{ x: 170, y: 40 }, { x: 240, y: 240 }, { x: 160, y: 460 }, { x: 260, y: 780 }], 34); }],
  estuary: ['An estuary', () => { const P = [{ x: -1240, y: 30 }, { x: -800, y: -30 }, { x: -380, y: 40 }, { x: 0, y: -10 }, { x: 380, y: 30 }, { x: 760, y: 0 }, { x: 1240, y: 20 }]; for (let i = 0; i < P.length - 1; i++) paintStroke([P[i], P[i + 1]], 34 + i * i * 9); paintStroke([{ x: 1000, y: -400 }, { x: 1300, y: 0 }, { x: 1000, y: 400 }], 380); }],
  coast: ['A coastline', () => { const P = []; for (let y = -800; y <= 800; y += 40) P.push({ x: 360 + 70 * Math.sin(y / 150) + 30 * Math.sin(y / 47), y }); paintStroke(P.concat([{ x: 1300, y: 800 }, { x: 1300, y: -800 }]), 1, false, 'area'); }],
  bay: ['A bay', () => { paintStroke([{ x: -1300, y: 560 }, { x: 1300, y: 560 }, { x: 1300, y: 800 }, { x: -1300, y: 800 }], 1, false, 'area'); paintStroke([{ x: -260, y: 600 }, { x: -320, y: 300 }, { x: -120, y: 120 }, { x: 160, y: 170 }, { x: 300, y: 380 }, { x: 240, y: 600 }], 1, false, 'area'); paintStroke([{ x: 30, y: 280 }, { x: 90, y: 330 }], 70, true); }],
  lakes: ['Lakes and islands', () => { paintStroke([{ x: -420, y: -120 }, { x: -330, y: -260 }, { x: -120, y: -230 }, { x: -60, y: -60 }, { x: -230, y: 30 }, { x: -400, y: 10 }], 1, false, 'area'); paintStroke([{ x: -240, y: -130 }, { x: -200, y: -110 }], 60, true); paintStroke([{ x: 330, y: 160 }, { x: 420, y: 260 }], 150); paintStroke([{ x: 620, y: -300 }, { x: 760, y: -360 }], 120); paintStroke([{ x: 120, y: -420 }, { x: 160, y: -360 }, { x: 230, y: -250 }], 40); }],
};
function paintTemplate(key) {
  mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, GW, GH);
  if (TEMPLATES[key]) TEMPLATES[key][1]();
  else { const m = K.maps().find(x => x.id === key); if (m) paintPolys(m.water); }
}
function applyTemplate(key, quiet) {
  paintTemplate(key);
  waterDone(); if (!quiet) toast('Starting map in place. Undo brings back what you had.');
}
// A new city opens with a choice of starting maps, each drawn small straight from the grid.
function startPicker() {
  const base = readGrid(), thumbs = {}, dpr = Math.min(2, window.devicePixelRatio || 1), TW = Math.round(150 * dpr), TH = Math.round(TW / 1.6);
  const sx = (-PW / 2 - GX) / C, sy = (-PH / 2 - GY) / C;
  const cities = K.CITY_ORDER.filter(id => K.maps().some(m => m.id === id)), keys = Object.keys(TEMPLATES).concat(cities);
  for (const k of keys) {
    paintTemplate(k);
    const t = document.createElement('canvas'); t.width = TW; t.height = TH;
    const x = t.getContext('2d'); x.drawImage(mc, sx, sy, PW / C, PH / C, 0, 0, TW, TH);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = K.WATER; x.fillRect(0, 0, TW, TH);
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = K.PAPER; x.fillRect(0, 0, TW, TH);
    thumbs[k] = t;
  }
  writeGrid(base);
  const btn = (k, label) => `<button data-m="${k}"><canvas data-k="${k}" width="${TW}" height="${TH}" aria-hidden="true"></canvas><span>${esc(label)}</span></button>`;
  modal(`<h2>Start a new city</h2><p>Pick the water to start from. You can paint over any of it in the Water step, and change it whenever you like.</p>
    <div class="edpickwrap"><span class="edlab">Layouts</span><div class="edpick">${Object.entries(TEMPLATES).map(([k, v]) => btn(k, v[0])).join('')}</div>
    <span class="edlab">A city's water</span><div class="edpick">${cities.map(id => btn(id, K.cityName(id))).join('')}</div></div>`,
    Object.fromEntries(keys.map(k => [k, () => { if (k !== 'blank') applyTemplate(k, true); }])));
  for (const c of $e('edCard').querySelectorAll('canvas[data-k]')) c.getContext('2d').drawImage(thumbs[c.dataset.k], 0, 0);
  $e('edCard').classList.add('wide');
}

// ---------- reference image ----------
// A picture to trace the water over, such as a map screenshot. It stays on this device, in IndexedDB under the
// city's id, and is never part of the city: not saved with it, not uploaded, not seen by admins or players.
// E.ref: { img, blob, x, y (its centre), w, h (its size on the map), fitW (the width that fits the play area),
// alpha, show }.
const REF_MAX = 2400;
let refDb = null;
function refStore(mode, key, val) {
  if (!window.indexedDB) return Promise.resolve(null);
  if (!refDb) refDb = new Promise((ok, no) => { const r = indexedDB.open('underline-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('refs'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  return refDb.then(db => new Promise((ok, no) => {
    const t = db.transaction('refs', mode === 'get' ? 'readonly' : 'readwrite'), st = t.objectStore('refs');
    const q = mode === 'get' ? st.get(key) : mode === 'put' ? st.put(val, key) : st.delete(key);
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
  })).catch(() => { refDb = null; return null; });
}
const refKey = id => 'ref.' + (id || 'new');
function refSave() {
  const R = E && E.ref; if (!R) return;
  const key = refKey(E.rec.id);
  clearTimeout(refSave.t); refSave.t = setTimeout(() => refStore('put', key, { blob: R.blob, x: R.x, y: R.y, w: R.w, alpha: R.alpha, show: R.show }), 250);
}
async function decodeImage(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) { /* try an img element */ } }
  return new Promise((ok, no) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('not an image')); }; im.src = u; });
}
function refPlace(img, blob, saved) {
  const iw = img.width, ih = img.height, fitW = Math.min(PW, PH * iw / ih);
  const w = saved && saved.w > 0 ? saved.w : fitW;
  E.ref = { img, blob, x: saved ? +saved.x || 0 : 0, y: saved ? +saved.y || 0 : 0, w, h: w * ih / iw, fitW, alpha: saved ? clamp(+saved.alpha || .5, .1, 1) : .5, show: saved ? saved.show !== false : true };
}
async function refLoad() {
  const e = E, rec = await refStore('get', refKey(e.rec.id));
  if (E !== e || !rec || !rec.blob) return;
  try { refPlace(await decodeImage(rec.blob), rec.blob, rec); } catch (err) { return; }
  if (E !== e) return;
  renderSide(); redraw();
}
async function refImport(file) {
  if (!file || !E) return;
  if (!/^image\//.test(file.type)) return toast('That file isn\'t an image: pick a PNG, JPEG or similar.');
  const e = E;
  let img; try { img = await decodeImage(file); } catch (err) { return toast('That image couldn\'t be opened: try a PNG or JPEG.'); }
  let blob = file;
  // big pictures are shrunk, so they draw quickly and fit in the browser's storage
  if (Math.max(img.width, img.height) > REF_MAX || file.size > 6e6) {
    const k = Math.min(1, REF_MAX / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .88)) || file;
    img = c;
  }
  if (E !== e) return;
  refPlace(img, blob, null); E.refMove = false;
  refSave(); renderSide(); redraw();
  toast('Image added. Paint the water over it; it stays on this device only.', 3200);
}
function refRemove() {
  if (!E || !E.ref) return;
  E.ref = null; E.refMove = false; refStore('del', refKey(E.rec.id)); renderSide(); cursor(); redraw();
}
function refHTML() {
  const R = E.ref;
  const note = '<p class="edsmall">Trace over a map or a sketch. The image stays on this device: it isn\'t saved with the city or uploaded.</p>';
  if (!R) return `<span class="edlab">Reference image</span><button class="btn edwide" data-e="refadd">Import an image…</button>${note}`;
  return `<span class="edlab">Reference image</span>
    <div class="edrow" style="margin-top:0"><label class="edchk" style="margin:0 6px 0 0"><input type="checkbox" id="edRefShow"${R.show ? ' checked' : ''}> Show</label><button class="btn" data-e="refmove" aria-pressed="${!!E.refMove}"${R.show ? '' : ' disabled'}>${E.refMove ? 'Done moving' : 'Move'}</button><button class="btn" data-e="refadd">Replace</button><button class="btn danger" data-e="refdel">Remove</button></div>
    <label class="edlab" for="edRefA">Opacity<b id="edRefAV">${Math.round(R.alpha * 100)}%</b></label><input type="range" id="edRefA" min="10" max="100" step="5" value="${Math.round(R.alpha * 100)}">
    <label class="edlab" for="edRefS">Size<b id="edRefSV">${Math.round(100 * R.w / R.fitW)}%</b></label><input type="range" id="edRefS" min="20" max="400" step="5" value="${Math.round(100 * R.w / R.fitW)}">
    ${E.refMove ? '<p class="edsmall">Drag the map to move the image. Click Done moving to paint again.</p>' : ''}${note}`;
}

// ---------- stations ----------
// What's wrong with a station where it stands, if anything (i: its index, -1 for one not placed yet).
function problemAt(x, y, i = -1) {
  if (Math.abs(x) > EDGE_X || Math.abs(y) > EDGE_Y) return 'Outside the play area';
  const w = E.mask ? nearWet(E.mask, x, y, NEAR_WATER) : 0;
  if (w === 2) return 'In the water';
  if (w) return 'Too close to the water';
  for (let j = 0; j < E.L.stations.length; j++) if (j !== i && Math.hypot(E.L.stations[j].x - x, E.L.stations[j].y - y) < MIN_GAP) return 'Too close to another station';
  return '';
}
let problems = [];
function refreshProblems() { problems = E.L.stations.map((s, i) => problemAt(s.x, s.y, i)); }
// The stations of week w in the order they arrive: those there from the start first.
const ofWeek = w => E.L.stations.map((s, i) => i).filter(i => E.L.stations[i].week === w).sort((a, b) => (E.L.stations[b].start ? 1 : 0) - (E.L.stations[a].start ? 1 : 0) || a - b);
function arrival(i) {
  const s = E.L.stations[i];
  if (s.start) return 'There from the start';
  const list = ofWeek(s.week).filter(j => !E.L.stations[j].start), k = list.indexOf(i), n = list.length;
  return `Arrives on ${DAY_NAMES[Math.min(6, Math.floor(7 * (k + 1) / (n + 1)))]} of week ${s.week}, ${ordinal(k + 1)} of ${n}`;
}
function addStation(x, y) {
  if (E.L.stations.length >= MAX_STATIONS) return toast(`A city can have up to ${MAX_STATIONS} stations.`);
  const p = problemAt(x, y); if (p) return toast(p + ': pick another spot.');
  if (ofWeek(E.week).length >= MAX_WEEK) return toast(`Up to ${MAX_WEEK} new stations a week.`);
  const start = E.week === 1 && E.placeStart;
  E.L.stations.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, shape: E.shape, week: E.week, start });
  E.sel = E.L.stations.length - 1;
  refreshProblems(); commit(); renderSide(); weeksUI(); redraw();
}
function delStation(i) {
  if (i < 0 || E.ro) return;
  E.L.stations.splice(i, 1); E.sel = -1;
  refreshProblems(); commit(); renderSide(); weeksUI(); redraw();
}
// Moves a station one place earlier or later among its week's arrivals.
function reorder(i, d) {
  const s = E.L.stations[i], list = ofWeek(s.week).filter(j => E.L.stations[j].start === s.start), k = list.indexOf(i), j = list[k + d];
  if (j === undefined) return;
  const A = E.L.stations;
  [A[i], A[j]] = [A[j], A[i]]; E.sel = j;
  refreshProblems(); commit(); renderSide(); redraw();
}
const stationAt = (p, pickable) => {
  let best = -1, bd = Math.max(15, 12 / E.cam.s);
  E.L.stations.forEach((s, i) => { if (pickable && !pickable(s)) return; const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; best = i; } });
  return best;
};
const visible = s => E.step !== 'stations' || s.week <= E.week || E.showLater;

// ---------- checks ----------
// Problems that stop a city being submitted (errors) and things worth a look (warnings).
function validate(L, mask) {
  L = cleanLevel(L);
  const errors = [], warnings = [], S = L.stations, add = (list, msg, go) => list.push({ msg, go });
  if (!L.title.trim()) add(errors, 'Give the city a name.', { step: 'details', focus: 'edTitle' });
  const start = S.filter(s => s.start);
  if (start.length < 2 || new Set(start.map(s => s.shape)).size < 2) add(errors, 'Week 1 needs at least 2 stations there from the start, in at least 2 shapes, so the first riders have somewhere to go.', { step: 'stations', week: 1 });
  if (S.length > MAX_STATIONS) add(errors, `Too many stations: ${S.length} (at most ${MAX_STATIONS}).`, { step: 'stations' });
  for (let w = 1; w <= WEEKS; w++) {
    const n = S.filter(s => s.week === w && !s.start).length;
    if (n > MAX_WEEK) add(errors, `Week ${w} has ${n} new stations (at most ${MAX_WEEK}).`, { step: 'stations', week: w });
  }
  const bad = new Map();
  S.forEach((s, i) => {
    let p = '';
    if (Math.abs(s.x) > EDGE_X || Math.abs(s.y) > EDGE_Y) p = 'outside the play area';
    else if (mask && nearWet(mask, s.x, s.y, NEAR_WATER)) p = 'in or too close to the water';
    else if (S.some((t, j) => j !== i && Math.hypot(t.x - s.x, t.y - s.y) < MIN_GAP)) p = 'too close to another station';
    if (p && !bad.has(s.week + p)) bad.set(s.week + p, { w: s.week, p, i });
  });
  for (const b of bad.values()) add(errors, `A week ${b.w} station is ${b.p}.`, { step: 'stations', week: b.w, sel: b.i });
  if (S.length && S.length < 20) add(warnings, `Only ${plural(S.length, 'station')}: the eight cities grow to 43.`, { step: 'stations' });
  if (!L.water.length) add(warnings, 'There is no water, so tunnels and bridges won\'t matter.', { step: 'water' });
  const last = S.reduce((m, s) => Math.max(m, s.week), 0);
  if (last && last < WEEKS) add(warnings, `No stations arrive after week ${last}: from then on the city is complete, and riders come 15% faster every week.`, { step: 'stations', week: Math.min(WEEKS, last + 1) });
  if (!L.blurb.trim()) add(warnings, 'Add a line for the city\'s card in the menu.', { step: 'details', focus: 'edBlurb' });
  return { errors, warnings };
}

// ---------- user interface ----------
const status = () => {
  const st = E.rec.status;
  return st === 'submitted' ? 'In review' : st === 'published' ? 'Published' : E.rec.admin_note ? 'Sent back' : E.rec.id ? 'Draft' : 'New city';
};
function renderUI() {
  for (const b of root.querySelectorAll('.edsteps button')) b.setAttribute('aria-selected', String(b.dataset.step === E.step));
  nameUI(); actUI(); noteUI(); renderSide(); weeksUI(); hint(); cursor();
}
function nameUI() { $e('edName').textContent = E.L.title.trim() || 'Untitled city'; }
function actUI() {
  const st = $e('edState'), ro = E.ro;
  st.className = '';
  if (ro) st.textContent = status() + (E.rec.owner ? ' · by ' + E.rec.owner : '') + ' · read only';
  else if (E.saving) st.textContent = status() + ' · saving…';
  else if (E.dirty) { st.textContent = status() + ' · unsaved changes' + (E.savedLocal ? ' (kept on this device)' : ''); }
  else st.textContent = status() + (E.rec.id ? ' · saved' : '');
  if (E.saveErr && E.dirty && !E.saving && !ro) { st.textContent = status() + ' · couldn\'t save: ' + E.saveErr; st.className = 'warn'; }
  const extra = (E.opts.actions || []).map((a, i) => `<button class="btn${a.pri ? ' pri' : ''}" data-act="${i}">${esc(a.label)}</button>`).join('');
  const box = $e('edAct');
  if (ro) {
    const own = E.opts.withdraw && E.rec.status === 'submitted' ? '<button class="btn" data-e="withdraw">Withdraw to edit</button>' : '';
    box.innerHTML = `<button class="btn${extra ? '' : ' pri'}" data-e="try">Test play</button>${own}${extra}`;
  } else {
    box.innerHTML = `<button class="iconbtn" data-e="undo" aria-label="Undo" title="Undo (Ctrl+Z)"${E.hi > 0 ? '' : ' disabled'}>${SVG.undo}</button><button class="iconbtn" data-e="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)"${E.hi < E.hist.length - 1 ? '' : ' disabled'}>${SVG.redo}</button>
      <button class="btn" data-e="try" title="Play it now, without saving">Try it</button><button class="btn" data-e="save"${E.saving ? ' disabled' : ''}>Save</button><button class="btn pri" data-e="submit"${E.saving ? ' disabled' : ''}>Submit</button>${extra}`;
  }
}
function noteUI() {
  const n = $e('edNote'), r = E.rec;
  let h = '';
  if (E.opts.note) h = E.opts.note;
  else if (r.status === 'submitted') h = '<b>Submitted for review.</b> An admin will test it and may publish it to the game. Withdraw it to make changes.';
  else if (r.status === 'published') h = '<b>Published:</b> this city is in the game. To change it, ask an admin to send it back to you; or make a copy from your list of cities to start a new one from it.';
  else if (r.admin_note && !E.ro) h = `<b>Sent back by an admin:</b> ${esc(r.admin_note)}`;
  n.innerHTML = h; n.hidden = !h;
}
function renderSide() {
  const box = $e('edSide');
  if (E.step === 'water') box.innerHTML = waterHTML();
  else if (E.step === 'stations') box.innerHTML = stationsHTML();
  else box.innerHTML = detailsHTML();
  $e('edWeeks').hidden = E.step !== 'stations';
}
function waterHTML() {
  if (E.ro) return `<h2>Water</h2><p class="edp">The rivers, harbours, lakes and islands of ${esc(E.L.title || 'this city')}. Only the middle of the map, inside the dashed line, is played on.</p>${nextBtn('stations', 'Next: stations')}`;
  const tool = { brush: 'Drag to paint.', river: 'Click points along the river, then double-click, press Enter or click Finish. Backspace takes the last point back.', area: 'Click around a shape, then click its first point again, press Enter or click Finish to fill it.' }[E.tool];
  const cities = K.maps().map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
  return `<h2>Water</h2>
    <p class="edp">Paint the rivers, harbours and lakes. Paint land to make islands, or to fill water back in.</p>
    <span class="edlab">Paint</span>
    <div class="seg" role="group" aria-label="Paint"><button data-paint="water" aria-pressed="${E.paint === 'water'}">Water</button><button data-paint="land" aria-pressed="${E.paint === 'land'}">Land</button></div>
    <span class="edlab">Tool</span>
    <div class="edtools" role="group" aria-label="Tool">${['brush', 'river', 'area'].map(t => `<button data-tool="${t}" aria-pressed="${E.tool === t}">${SVG[t]}${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <p class="edsmall" id="edToolHelp">${tool}</p>
    ${E.pts.length ? `<div class="edrow"><button class="btn pri" data-e="finish">Finish</button><button class="btn" data-e="cancelpts">Cancel</button></div>` : ''}
    ${E.tool !== 'area' ? `<label class="edlab" for="edSize">Width<b id="edSizeV">${E.size}</b></label><input type="range" id="edSize" min="8" max="200" step="2" value="${E.size}">` : ''}
    ${refHTML()}
    <label class="edlab" for="edTpl">Start from</label>
    <select id="edTpl"><option value="">Choose a starting map…</option><optgroup label="Layouts">${Object.entries(TEMPLATES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</optgroup><optgroup label="A city's water">${cities}</optgroup></select>
    <p class="edsmall">Replaces the water you have; Undo brings it back.</p>
    <p class="edsmall" style="margin-top:14px">Only the middle of the map, inside the dashed line, is played on. Water around it shows on wide screens. Stations need a little dry land around them.</p>
    ${nextBtn('stations', 'Next: stations')}`;
}
const nextBtn = (step, label) => `<button class="btn pri edwide" data-step="${step}" style="margin-top:16px">${label}</button>`;
function offerHTML(w) {
  const pair = E.L.offers[w - 1], col = K.PALETTES[E.L.palette][Math.min(6, E.L.start.lines)];
  return `<div class="edoffer" role="group" aria-label="Upgrades offered as week ${w} ends">${UPGRADES.map(([k, label]) => `<button data-offer="${k}" aria-pressed="${pair.includes(k)}"${E.ro ? ' disabled' : ''}>${UPGRADE_ICON[k](col, E.L.cross)}${k === 'X' ? '2 ' + E.L.cross + 's' : label}</button>`).join('')}</div>`;
}
function stationsHTML() {
  const w = E.week, mine = ofWeek(w), fresh = mine.filter(i => !E.L.stations[i].start).length, upto = E.L.stations.filter(s => s.week <= w).length;
  let h = `<div class="edwkhead"><button class="iconbtn" data-e="prevwk" aria-label="Previous week"${w > 1 ? '' : ' disabled'}>${SVG.prev}</button><h2>Week ${w}</h2><button class="iconbtn" data-e="nextwk" aria-label="Next week"${w < WEEKS ? '' : ' disabled'}>${SVG.next}</button></div>`;
  if (w === 1) {
    const st = mine.length - fresh;
    h += `<p class="edp">${plural(st, 'station')} there from the start and ${plural(fresh, 'more', 'more')} during the week. Stations arrive one after another, spread evenly over the week, in the order you place them.</p>`;
  } else h += `<p class="edp">${plural(fresh, 'new station')} this week, ${upto} in all by its end. They arrive one after another, spread evenly over the week, in the order you place them.</p>`;
  if (!E.ro) {
    if (w === 1) h += `<div class="seg" role="group" aria-label="New stations" style="margin-bottom:2px"><button data-place="start" aria-pressed="${E.placeStart}">At the start</button><button data-place="week" aria-pressed="${!E.placeStart}">During week 1</button></div>`;
    h += `<span class="edlab">Add a station</span><div class="edshapes" role="group" aria-label="Shape">${K.SHAPES.map(s => `<button data-shape="${s}" aria-pressed="${E.shape === s}" title="${SHAPE_NAME[s]}" aria-label="${SHAPE_NAME[s]}">${shapeIcon(s)}</button>`).join('')}</div>
      <p class="edsmall">Pick a shape, then click the map. Riders head for every shape on the map; the first row are the everyday ones, and fewer riders go to the rest.</p>`;
  }
  if (E.sel >= 0 && E.L.stations[E.sel]) {
    const s = E.L.stations[E.sel], prob = problems[E.sel], peers = ofWeek(s.week).filter(j => E.L.stations[j].start === s.start), k = peers.indexOf(E.sel);
    h += `<div class="edsel"><span class="edlab">Selected station</span><p class="edsmall" style="margin-top:0">${arrival(E.sel)}.</p>${prob ? `<p class="edsmall ederr">${prob}.</p>` : ''}`;
    if (!E.ro) h += `<div class="edshapes sm" role="group" aria-label="Its shape" style="margin-top:8px">${K.SHAPES.map(x => `<button data-setshape="${x}" aria-pressed="${s.shape === x}" title="${SHAPE_NAME[x]}" aria-label="${SHAPE_NAME[x]}">${shapeIcon(x, 22)}</button>`).join('')}</div>
      <label class="edfield">Arrives in<select id="edSelWeek">${Array.from({ length: WEEKS }, (_, i) => `<option value="${i + 1}"${s.week === i + 1 ? ' selected' : ''}>Week ${i + 1}</option>`).join('')}</select></label>
      ${s.week === 1 ? `<label class="edchk"><input type="checkbox" id="edSelStart"${s.start ? ' checked' : ''}> There from the start</label>` : ''}
      <div class="edrow"><button class="btn" data-e="earlier"${k > 0 ? '' : ' disabled'}>Earlier</button><button class="btn" data-e="later"${k < peers.length - 1 ? '' : ' disabled'}>Later</button><button class="btn danger" data-e="del">Delete</button></div>
      <p class="edsmall">Drag it on the map to move it. Delete or Backspace removes it.</p>`;
    h += '</div>';
  }
  h += `<span class="edlab">When week ${w} ends</span><p class="edsmall" style="margin:0 0 8px">Players get a new train and pick one of two upgrades${E.ro ? '' : ': choose which two'}.</p>${offerHTML(w)}`;
  const most = E.L.start.lines + E.L.offers.slice(0, w - 1).filter(p => p.includes('L')).length;
  if (E.L.offers[w - 1].includes('L') && most >= K.MAX_LINES) h += `<p class="edsmall">Players who took every new line before this have ${K.MAX_LINES} already, the most there can be; they're offered ${E.L.offers[w - 1].includes('C') ? 'an interchange' : 'a carriage'} in its place.</p>`;
  if (!E.ro) h += `<label class="edfield" style="margin-top:10px">Fill every week's upgrades like<select id="edOffCity"><option value="">Choose a city…</option>${K.CITY_ORDER.map(c => `<option value="${c}">${esc(K.cityName(c))}</option>`).join('')}</select></label>`;
  h += `<label class="edchk"><input type="checkbox" id="edLater"${E.showLater ? ' checked' : ''}> Show stations from later weeks</label>`;
  if (E.ref) h += `<label class="edchk"><input type="checkbox" id="edRefShow"${E.ref.show ? ' checked' : ''}> Show the reference image</label>`;
  h += w < WEEKS ? `<button class="btn pri edwide" data-e="nextwk" style="margin-top:14px">Next: week ${w + 1}</button>` : nextBtn('details', 'Next: details');
  return h;
}
// The eight cities' own unlocks, as a yardstick for the suggestion.
function unlockRef() {
  const u = id => K.UNLOCK[id] && K.UNLOCK[id].from ? `${K.UNLOCK[id].score} riders in ${esc(K.cityName(K.UNLOCK[id].from))}` : '';
  return u('seattle') && u('sydney') ? `For comparison, Seattle opens at ${u('seattle')}, and Sydney, the hardest, at ${u('sydney')}.` : '';
}
function detailsHTML() {
  const L = E.L, d = E.ro ? ' disabled' : '', cn = L.cross === 'bridge' ? 'Bridges' : 'Tunnels';
  const num = (k, label, a, b) => `<div class="edstep"><span>${label}</span><span></span><span class="num"><button data-num="${k}" data-d="-1" aria-label="Fewer ${label.toLowerCase()}"${d || (L.start[k] <= a ? ' disabled' : '')}>−</button><b>${L.start[k]}</b><button data-num="${k}" data-d="1" aria-label="More ${label.toLowerCase()}"${d || (L.start[k] >= b ? ' disabled' : '')}>+</button></span></div>`;
  return `<h2>Details</h2>
    <label class="edfield">Name<input type="text" id="edTitle" maxlength="40" value="${esc(L.title)}" placeholder="Harbour Town"${d}></label>
    <label class="edfield">Where it is <small>Optional: a real place, or a made-up one.</small><input type="text" id="edRegion" maxlength="40" value="${esc(L.region)}" placeholder="On the north coast"${d}></label>
    <label class="edfield">On its card <small>One line for the menu, like the eight cities have.</small><textarea id="edBlurb" maxlength="160" rows="2" placeholder="Two rivers meet at the harbour. Bridges are scarce."${d}>${esc(L.blurb)}</textarea></label>
    <span class="edlab">Water crossings</span>
    <div class="seg" role="group" aria-label="Water crossings"><button data-cross="tunnel" aria-pressed="${L.cross === 'tunnel'}"${d}>Tunnels</button><button data-cross="bridge" aria-pressed="${L.cross === 'bridge'}"${d}>Bridges</button></div>
    <span class="edlab">Players start with</span>
    ${num('lines', 'Lines', 1, K.MAX_LINES)}${num('trains', 'Trains', 1, 9)}${num('cross', cn, 0, 20)}
    <span class="edlab">Riders</span>
    <div class="edpace" role="group" aria-label="Riders">${Object.entries(PACE_INFO).map(([k, [n, t]]) => `<button data-pace="${k}" aria-pressed="${L.pace === k}"${d}><b>${n}</b><span>${t}</span></button>`).join('')}</div>
    <span class="edlab">Trains</span>
    <div class="seg" role="group" aria-label="Train speed"><button data-speed="normal" aria-pressed="${L.speed !== 'fast'}"${d}>Usual speed</button><button data-speed="fast" aria-pressed="${L.speed === 'fast'}"${d}>Fast, like New York</button></div>
    <span class="edlab">Line colours</span>
    <div class="edpals" role="group" aria-label="Line colours">${K.CITY_ORDER.map(c => `<button data-pal="${c}" aria-pressed="${L.palette === c}" aria-label="Colours of ${esc(K.cityName(c))}"${d}><span>${esc(K.cityName(c))}</span>${K.PALETTES[c].slice(0, 7).map(x => `<i style="background:${x}"></i>`).join('')}</button>`).join('')}</div>
    <span class="edlab">Suggested unlock</span>
    <p class="edsmall" style="margin:0">How players should open this city. An admin decides when publishing it. ${unlockRef()}</p>
    <div class="seg" role="group" aria-label="Suggested unlock" style="margin-top:8px"><button data-unl="open" aria-pressed="${!L.unlock}"${d}>Always open</button><button data-unl="score" aria-pressed="${!!L.unlock}"${d}>After a score</button></div>
    ${L.unlock ? `<div class="edunl"><input type="number" id="edUnlScore" min="1" max="5000" step="10" value="${L.unlock.score}" aria-label="Score"${d}><select id="edUnlFrom" aria-label="City">${K.CITY_ORDER.map(c => `<option value="${c}"${L.unlock.from === c ? ' selected' : ''}>riders in ${esc(K.cityName(c))}</option>`).join('')}</select></div>` : ''}
    <div class="edtabs" role="tablist" aria-label="Before submitting"><button role="tab" data-dtab="checks" aria-selected="${E.dtab !== 'diff'}">Checks</button><button role="tab" data-dtab="diff" aria-selected="${E.dtab === 'diff'}">Difficulty <span id="edDiffChip"></span></button></div>
    <ul class="edcheck" id="edCheck"${E.dtab === 'diff' ? ' hidden' : ''}></ul>
    <div class="eddiffbox" id="edDiff"${E.dtab === 'diff' ? '' : ' hidden'}></div>
    ${E.ro ? '' : '<button class="btn pri edwide" data-e="submit" style="margin-top:14px">Submit for review</button>'}`;
}
function checkUI() {
  const box = $e('edCheck'); if (!box) return;
  const { errors, warnings } = validate({ ...E.L, water: E.water }, E.mask);
  E.checks = [...errors, ...warnings];
  const li = (x, cls, i) => `<li class="${cls}"><span>${esc(x.msg)}</span>${x.go && !E.ro ? `<button class="linkbtn" data-go="${i}">Show me</button>` : ''}</li>`;
  warnings.push(...diffWarnings()); E.checks = [...errors, ...warnings];
  box.innerHTML = errors.map((x, i) => li(x, 'err', i)).join('') + warnings.map((x, i) => li(x, 'warn', errors.length + i)).join('') + (errors.length ? '' : '<li>Ready: it can be submitted.</li>');
  diffUI();
  clearTimeout(checkUI.t); checkUI.t = setTimeout(runDiff, 600);
}
function weeksUI() {
  const box = $e('edWeeks'); if (E.step !== 'stations') return;
  const bad = new Set(E.L.stations.map((s, i) => problems[i] ? s.week : 0));
  let h = '<span class="wklab" aria-hidden="true">Week</span>';
  for (let w = 1; w <= WEEKS; w++) {
    const n = E.L.stations.filter(s => s.week === w).length;
    h += `<button class="wk${bad.has(w) ? ' bad' : ''}" data-week="${w}" aria-pressed="${w === E.week}" aria-label="Week ${w}: ${plural(n, 'station')}${bad.has(w) ? ', one needs moving' : ''}" title="Week ${w}: ${plural(n, 'station')}"><i style="--n:${n}"></i><b>${w}</b></button>`;
  }
  box.innerHTML = h;
  box.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function hint() {
  const el = $e('edHint'); let t = '', bad = false;
  if (E.refMove) t = 'Drag to move the image';
  else if (E.step === 'water' && !E.ro) {
    if (E.pts.length) t = E.tool === 'river' ? `${plural(E.pts.length, 'point')}: double-click or press Enter to finish` : `${plural(E.pts.length, 'point')}: click the first point or press Enter to fill`;
  } else if (E.step === 'stations' && !E.ro && E.hover && !E.drag && !E.pan) {
    const h = stationAt(E.hover, visible);
    if (h < 0) { const p = problemAt(E.hover.x, E.hover.y); if (p) { t = p; bad = true; } }
  }
  if (E.drag && E.drag.moved) { const p = problemAt(E.drag.x, E.drag.y, E.drag.i); if (p) { t = p; bad = true; } }
  el.textContent = t; el.classList.toggle('bad', bad);
}
function cursor() {
  if (!E) return;
  let c = 'default';
  if (E.pan) c = 'grabbing';
  else if (E.space) c = 'grab';
  else if (E.drag || E.refDrag) c = E.refDrag ? 'move' : 'grabbing';
  else if (E.refMove && E.ref && E.ref.show) c = 'move';
  else if (E.step === 'water' && !E.ro) c = E.tool === 'brush' ? 'none' : 'crosshair';
  else if (E.step === 'stations' && E.hover) c = stationAt(E.hover, visible) >= 0 ? (E.ro ? 'pointer' : 'grab') : E.ro ? 'default' : 'copy';
  cv.style.cursor = c;
}
let toastT = 0;
function toast(msg, ms = 2600) { const t = $e('edToast'), a = free(); t.textContent = msg; t.style.left = Math.round(a.l + (innerWidth - a.l - a.r) / 2) + 'px'; t.style.maxWidth = Math.max(220, innerWidth - a.l - a.r - 20) + 'px'; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
let modalActs = null, modalFrom = null;
function modal(html, acts) {
  modalFrom = document.activeElement; modalActs = acts;
  $e('edCard').innerHTML = html; $e('edVeil').hidden = false;
  ($e('edCard').querySelector('.btn.pri') || $e('edCard').querySelector('button'))?.focus();
}
function closeModal() { $e('edVeil').hidden = true; $e('edCard').innerHTML = ''; $e('edCard').classList.remove('wide'); modalActs = null; if (modalFrom && modalFrom.isConnected) modalFrom.focus(); }
function setStep(step, extra = {}) {
  if (!E) return;
  E.step = step; E.pts = []; E.drag = null; E.refMove = false;
  if (extra.week) E.week = extra.week;
  if (extra.sel !== undefined) E.sel = extra.sel;
  if (step !== 'stations' && extra.sel === undefined) E.sel = -1;
  renderUI();
  if (step === 'details') checkUI();
  if (extra.focus) $e(extra.focus)?.focus();
  if (extra.sel >= 0) { const s = E.L.stations[extra.sel]; if (s) centerOn(s.x, s.y); }
  redraw();
}

// ---------- difficulty ----------
// How hard a city is, found by play-testing it: the bot that tunes the eight cities (tools/difficulty.js) plays it
// DIFF_GAMES times in a hidden copy of the game (index.html?sim in a frame, which keeps nothing), and the median
// number of days its games last becomes a score from 1 to 10. The scale comes from the same bot on the eight
// cities (DIFF_REF, median days): London is 3 and Sydney 8, and every 30% shorter game is about one point harder.
// Good players last longer than the bot, but it ranks cities well, and its games are seeded, so a city always
// gets the same score. Checked on 420 generated cities: scores from separate sets of just 3 games were within a
// point of each other for 82% of them, and the same for 60%; 12 games agree more closely still.
const DIFF_GAMES = 12, DIFF_MAX_DAYS = 140;
const DIFF_REF = { london: 40.8, paris: 38.2, budapest: 40.1, seattle: 32.8, istanbul: 35.0, hongkong: 26.7, newyork: 24.6, sydney: 17.0 };
const diffOf = days => clamp(3 + 5 / Math.log(DIFF_REF.london / DIFF_REF.sydney) * Math.log(DIFF_REF.london / Math.max(1, days)), 1, 10);
const BOT = { K: 10, W8: 8, NEWC: 60, steal: 1, wL: 3, dL: .25, lineFull: 2, wX: 1, dX: .1, stuckX: 6, lowX: 1.5, wC: 1.5, dC: .15, wI: 1, dI: .12 };
// A fingerprint of what play depends on, so a score is only shown for the city it was worked out for.
function levelFp(L) {
  const t = JSON.stringify([L.water, L.stations, L.offers, L.start, L.pace, L.speed, L.cross]);
  let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
// Which of the eight cities a score is closest to, in words.
function diffWords(score) {
  const r = Object.entries(DIFF_REF).map(([c, d]) => [c, diffOf(d)]).sort((a, b) => Math.abs(a[1] - score) - Math.abs(b[1] - score));
  if (score < diffOf(DIFF_REF.london) - .7) return 'easier than London';
  if (score > diffOf(DIFF_REF.sydney) + .7) return 'harder than Sydney';
  return 'about as hard as ' + K.cityName(r[0][0]);
}
let simWin = null;
function simFrame() {
  if (simWin) return simWin;
  simWin = new Promise((ok, no) => {
    const f = document.createElement('iframe'), t = setTimeout(() => { simWin = null; f.remove(); no(new Error('the test game did not load')); }, 30000);
    f.hidden = true; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.title = 'Play-test';
    f.src = new URL('index.html?sim=1', location.href).href;
    f.onload = () => { const w = f.contentWindow; if (w && w.__ul && w.UL && w.UL.test) { clearTimeout(t); ok(w); } };
    document.body.appendChild(f);
  });
  return simWin;
}
// One bot game of level L in the hidden game w, seeded; gives way every few milliseconds so the editor stays smooth.
async function botGame(w, L, seed, live) {
  let sd = seed >>> 0 || 1;
  w.Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const U = w.__ul, Ed = U.edit, P = BOT;
  w.UL.test(L); const G = U.G; G.speed = 0;
  const ok = (Ln, st, loop) => Ed.editOK(Ln, st, loop);
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const valid = Ln => !Ln.closing && Ln.st.length >= (Ln.loop ? 3 : 2);
  const freeColors = () => { const used = new Set(G.lines.filter(l => !l.closing).map(l => l.ci)); let n = 0; for (let i = 0; i < G.linesOwned; i++) if (!used.has(i)) n++; return n; };
  const trainsOn = Ln => G.trains.filter(t => t.line === Ln && !t.leaving).length;
  const waitOn = Ln => Ln.st.reduce((n, x) => n + x.wait.length, 0);
  let stuckAt = -1e9, t0 = performance.now();
  const decide = () => {
    const week = G.modal.week, stuck = G.t - stuckAt < 7 * 16, crossLeft = G.crossTotal - (G.usedX || 0);
    const sc = c => c === 'line' ? P.wL - P.dL * week + (freeColors() === 0 ? P.lineFull : 0) : c === 'cross' ? P.wX - P.dX * week + (stuck ? P.stuckX : 0) + (crossLeft <= 0 ? P.lowX : 0) : c === 'carriage' ? P.wC + P.dC * week : P.wI + P.dI * week;
    const pick = G.modal.choices.slice().sort((a, b) => sc(b) - sc(a))[0];
    if (pick === 'cross') stuckAt = -1e9;
    const btn = w.document.querySelector(`.choice[data-c="${pick}"]`);
    if (btn) btn.click(); else G.modal = null;
  };
  const spareTrain = () => { if (G.inv.trains > 0) return 'inv'; if (!P.steal) return null; const Ln = G.lines.filter(valid).sort((a, b) => trainsOn(b) - trainsOn(a))[0]; return Ln && trainsOn(Ln) >= 2 ? Ln : null; };
  for (let sec = 0; sec < DIFF_MAX_DAYS * 16 && !G.over; sec++) {
    if (performance.now() - t0 > 12) { await new Promise(r => setTimeout(r)); t0 = performance.now(); if (!live() || U.G !== G) return null; }
    const lines = G.lines.filter(valid);
    for (const S of G.stations.slice().sort((a, b) => b.wait.length - a.wait.length)) {
      if (G.lines.some(l => valid(l) && l.st.includes(S))) continue;
      let best = null;
      const consider = (c, can, f) => { if ((!best || c < best.c) && can()) best = { c, f }; };
      for (const Ln of lines) {
        const pen = P.K * Ln.st.length + P.W8 * waitOn(Ln) / Math.max(1, trainsOn(Ln));
        if (!Ln.loop) for (const tail of [true, false]) {
          const e = tail ? Ln.st[Ln.st.length - 1] : Ln.st[0], st = tail ? [...Ln.st, S] : [S, ...Ln.st];
          consider(D(e, S) + pen, () => ok(Ln, st, false), () => { tail ? Ln.st.push(S) : Ln.st.unshift(S); Ed.rebuildAll(); });
        }
        for (let i = 0; i < Ln.st.length - (Ln.loop ? 0 : 1); i++) {
          const a = Ln.st[i], b = Ln.st[(i + 1) % Ln.st.length], st = Ln.st.slice(); st.splice(i + 1, 0, S);
          consider(D(a, S) + D(S, b) - D(a, b) + pen, () => ok(Ln, st, Ln.loop), () => { Ln.st.splice(i + 1, 0, S); Ed.rebuildAll(); });
        }
      }
      const spare = freeColors() > 0 ? spareTrain() : null;
      if (spare) {
        const near = G.stations.filter(x => x !== S).sort((a, b) => (D(a, S) + (a.shape === S.shape ? 80 : 0)) - (D(b, S) + (b.shape === S.shape ? 80 : 0)));
        for (const N of near.slice(0, 4)) {
          const c0 = D(N, S) + P.NEWC;
          consider(c0, () => ok(null, [S, N], false), () => {
            const Ln = Ed.newLine([S, N]); if (!Ln) return;
            if (spare === 'inv') { G.trains.push(Ed.mkTrain(Ln, 0)); G.inv.trains--; }
            else { const T = G.trains.filter(t => t.line === spare && !t.leaving).sort((a, b) => a.pax.length - b.pax.length)[0]; if (T) T.leaving = { line: Ln, x: S.x, y: S.y }; }
          });
          if (best && best.c === c0) break;
        }
      }
      if (best) best.f(); else if (G.t - S.born > 3) stuckAt = G.t;
    }
    const load = Ln => waitOn(Ln) / (1 + trainsOn(Ln));
    while (G.inv.trains > 0) { const Ln = G.lines.filter(valid).sort((a, b) => load(b) - load(a))[0]; if (!Ln) break; Ed.addTrainAt(Ln, Ln.st[Math.floor(Ln.st.length / 2)]); G.inv.trains--; }
    while (G.inv.cars > 0 && G.trains.length) { const T = G.trains.filter(t => !t.leaving).sort((a, b) => waitOn(b.line) / (1 + b.cars) - waitOn(a.line) / (1 + a.cars))[0]; if (!T) break; T.cars++; G.inv.cars--; }
    while (G.inv.ix > 0) {
      const nl = S => G.lines.filter(l => valid(l) && l.st.includes(S)).length;
      const S = G.stations.filter(x => !x.ix).sort((a, b) => (b.wait.length + 3 * nl(b)) - (a.wait.length + 3 * nl(a)))[0];
      if (!S) break; S.ix = true; G.inv.ix--; G.routesDirty = true;
    }
    for (let i = 0; i < 30 && !G.over; i++) { if (G.modal) decide(); U.step(1 / 30); }
  }
  const OS = G.over && G.over.S, days = G.over ? G.t / 16 : DIFF_MAX_DAYS;
  return { days, lost: G.over ? Math.min(WEEKS, Math.floor(days / 7) + 1) : 0, unreached: !!OS && !G.lines.some(l => valid(l) && l.st.includes(OS)) };
}
// Play-tests the open city (unless it's already been done for this version of it) and shows how it went.
function diffNeeded() { const fp = levelFp({ ...E.L, water: E.water }); return E.diff && E.diff.fp === fp ? null : fp; }
async function runDiff() {
  if (!E || E.diffRun) return;
  const fp = diffNeeded(); if (!fp) return;
  const L = JSON.parse(JSON.stringify({ ...E.L, water: E.water })), e = E;
  if (L.stations.length < 2) return;
  const run = E.diffRun = { fp, done: 0 }, live = () => E === e && E.diffRun === run && diffNeeded() === fp;
  diffUI();
  let w; try { w = await simFrame(); } catch (err) { if (E === e) { E.diffRun = null; E.diffErr = 'The play-test couldn\'t start here.'; diffUI(); } return; }
  const games = [];
  for (let k = 0; k < DIFF_GAMES; k++) {
    let g; try { g = await botGame(w, L, 1000 + k, live); } catch (err) { g = null; console.warn('Underline: a play-test game failed', err); if (!live()) break; continue; }
    if (!g || !live()) break;
    games.push(g); run.done = k + 1; diffUI();
  }
  if (E !== e) return;
  E.diffRun = null;
  if (games.length === DIFF_GAMES && diffNeeded() === fp) {
    const days = games.map(g => g.days).sort((a, b) => a - b), m = days.length >> 1, med = days.length % 2 ? days[m] : (days[m - 1] + days[m]) / 2;
    const lost = Array(WEEKS).fill(0), unreached = Array(WEEKS).fill(0);
    for (const g of games) if (g.lost) { lost[g.lost - 1]++; if (g.unreached) unreached[g.lost - 1]++; }
    E.diff = { fp, score: Math.round(diffOf(med) * 10) / 10, days: Math.round(med * 10) / 10, lost, unreached };
    E.diffErr = '';
  }
  diffUI(); checkUI();
  if (diffNeeded()) setTimeout(runDiff, 400);     // changed while it ran
}
// What the play-test found too hard: the whole city, and weeks where many test games were lost.
function diffWarnings() {
  const d = E && E.diff; if (!d || diffNeeded()) return [];
  const out = [], n = DIFF_GAMES, per = w => E.L.stations.filter(s => s.week === w && !s.start).length;
  if (d.score >= 8.5) out.push({ msg: `This city looks very hard (${Math.round(d.score)}/10): the test games lasted about ${plural(Math.max(1, Math.round(d.days / 7)), 'week')}, less than Sydney's. Fewer stations early, more trains or crossings at the start, or a calmer pace would help.`, go: { step: 'details', tab: 'diff' } });
  let alive = n;
  for (let w = 1; w <= WEEKS; w++) {
    const l = d.lost[w - 1];
    if (l >= 3 && l / alive >= .4 && (w <= 3 || per(w) >= 5)) {
      const why = d.unreached[w - 1] >= Math.ceil(l / 2) ? ' at stations no line could reach: more crossings before then would help'
        : per(w) >= 5 ? `: it brings ${plural(per(w), 'new station')}` : w === 1 ? ': try fewer stations at the start or more trains' : '';
      out.push({ msg: `Week ${w} seems too hard: ${l} of the ${alive} test games still going were lost in it${why}.`, go: { step: 'stations', week: w } });
    }
    alive -= l;
  }
  return out;
}
function diffHTML() {
  const d = E.diff, fresh = d && !diffNeeded(), run = E.diffRun;
  let h = '';
  if (fresh) {
    const sc = Math.round(d.score), n = DIFF_GAMES, cls = sc >= 8 ? 'hard' : sc >= 5 ? 'mid' : 'easy';
    let alive = n; const bars = d.lost.map((l, i) => { const a = alive; alive -= l; return `<i class="${l ? 'lost' : ''}" style="--a:${a / n}" title="Week ${i + 1}: ${a} of ${n} test games going${l ? `, ${l} lost` : ''}"></i>`; }).join('');
    h += `<div class="eddiff ${cls}"><b>${sc}</b><span>/10</span><p><strong>${diffWords(d.score)}</strong><br>Test games lasted about ${plural(Math.max(1, Math.round(d.days / 7)), 'week')} (${Math.round(d.days)} days) on average.</p></div>
      <span class="edlab">Test games still going, week by week</span><div class="eddbars" aria-hidden="true">${bars}</div><div class="eddaxis"><span>Week 1</span><span>Week 20</span></div>`;
  }
  if (run) h += `<p class="edsmall">${fresh ? '' : d ? 'The city has changed: ' : ''}Play-testing… ${run.done} of ${DIFF_GAMES} games.</p>`;
  else if (!fresh && E.diffErr) h += `<p class="edsmall ederr">${esc(E.diffErr)}</p><button class="btn" data-e="diffrun">Try again</button>`;
  else if (!fresh && E.L.stations.length < 2) h += '<p class="edsmall">Add at least two stations, and the city is play-tested here.</p>';
  else if (!fresh) h += `<p class="edsmall">Not play-tested since the last change.</p><button class="btn" data-e="diffrun">Play-test it</button>`;
  h += `<p class="edsmall">A simple bot plays the city ${DIFF_GAMES} times. Scores use the same bot on the eight cities: London is ${Math.round(diffOf(DIFF_REF.london))}, Hong Kong ${Math.round(diffOf(DIFF_REF.hongkong))}, Sydney ${Math.round(diffOf(DIFF_REF.sydney))}. Good players last longer than the bot, but it ranks cities well.</p>`;
  return h;
}
function diffUI() {
  if (!E) return;
  const box = $e('edDiff'), chip = $e('edDiffChip');
  if (box && !box.hidden) box.innerHTML = diffHTML();
  if (chip) { const d = E.diff, fresh = d && !diffNeeded(); chip.textContent = fresh ? Math.round(d.score) + '/10' : E.diffRun ? '…' : ''; chip.className = fresh ? (d.score >= 8 ? 'hard' : d.score >= 5 ? 'mid' : 'easy') : ''; }
}
// The score saved with the city for admins' lists, when it's still for this version of the city.
function storedDiff(data) {
  const L = cleanLevel(data), d = data && data.difficulty;
  if (!d || typeof d !== 'object' || d.fp !== levelFp(L) || !Number.isFinite(+d.score)) return null;
  return { score: clamp(Math.round(+d.score), 1, 10), words: diffWords(clamp(+d.score, 1, 10)) };
}

// ---------- events ----------
function onClick(e) {
  if (!E) return;
  const t = e.target.closest('button'); if (!t) return;
  if (t.closest('#edVeil')) { const k = t.dataset.m; if (k && modalActs) { const f = modalActs[k]; closeModal(); f && f(); } return; }
  const d = t.dataset;
  if (d.step) return setStep(d.step);
  if (d.act !== undefined) { const a = (E.opts.actions || [])[+d.act]; if (a) a.run(E.rec, api); return; }
  if (d.week) { E.week = +d.week; E.sel = -1; renderSide(); weeksUI(); redraw(); return; }
  if (d.go !== undefined) { const x = E.checks && E.checks[+d.go]; if (x && x.go) { if (x.go.tab) E.dtab = x.go.tab; setStep(x.go.step, x.go); } return; }
  if (d.dtab) { E.dtab = d.dtab; for (const b of root.querySelectorAll('[data-dtab]')) b.setAttribute('aria-selected', String(b.dataset.dtab === E.dtab)); $e('edCheck').hidden = E.dtab === 'diff'; $e('edDiff').hidden = E.dtab !== 'diff'; diffUI(); return; }
  if (d.e === 'diffrun') { E.diffErr = ''; runDiff(); return; }
  if (E.ro && !['close', 'try', 'withdraw', 'prevwk', 'nextwk', 'zin', 'zout', 'zfit', 'help'].includes(d.e)) return;
  if (d.paint) { E.paint = d.paint; renderSide(); return; }
  if (d.tool) { E.tool = d.tool; E.pts = []; renderSide(); hint(); cursor(); redraw(); return; }
  if (d.place) { E.placeStart = d.place === 'start'; renderSide(); return; }
  if (d.shape) { E.shape = d.shape; renderSide(); return; }
  if (d.setshape && E.sel >= 0) { E.L.stations[E.sel].shape = d.setshape; commit(); renderSide(); redraw(); return; }
  if (d.offer) return toggleOffer(d.offer);
  if (d.cross) { E.L.cross = d.cross; commit(); renderSide(); checkUI(); return; }
  if (d.pace) { E.L.pace = d.pace; commit(); renderSide(); checkUI(); return; }
  if (d.speed) { E.L.speed = d.speed; commit(); renderSide(); checkUI(); return; }
  if (d.pal) { E.L.palette = d.pal; commit(); renderSide(); checkUI(); return; }
  if (d.unl) { E.L.unlock = d.unl === 'open' ? null : E.L.unlock || { from: 'london', score: 300 }; commit(); renderSide(); checkUI(); return; }
  if (d.num) { const k = d.num, lim = { lines: [1, K.MAX_LINES], trains: [1, 9], cross: [0, 20] }[k]; E.L.start[k] = clamp(E.L.start[k] + +d.d, lim[0], lim[1]); commit(); renderSide(); checkUI(); return; }
  switch (d.e) {
    case 'close': return close();
    case 'undo': return undo(-1);
    case 'redo': return undo(1);
    case 'save': return save();
    case 'submit': return submit();
    case 'try': return tryIt();
    case 'withdraw': return withdraw();
    case 'zin': return zoomBy(1.4);
    case 'zout': return zoomBy(1 / 1.4);
    case 'zfit': return fit();
    case 'help': return help();
    case 'prevwk': if (E.week > 1) { E.week--; E.sel = -1; renderSide(); weeksUI(); redraw(); } return;
    case 'nextwk': if (E.week < WEEKS) { E.week++; E.sel = -1; renderSide(); weeksUI(); redraw(); } return;
    case 'del': return delStation(E.sel);
    case 'earlier': return reorder(E.sel, -1);
    case 'later': return reorder(E.sel, 1);
    case 'finish': return finishShape();
    case 'cancelpts': E.pts = []; renderSide(); hint(); redraw(); return;
    case 'refadd': return $e('edRefFile').click();
    case 'refdel': return refRemove();
    case 'refmove': E.refMove = !E.refMove && !!E.ref; E.pts = []; renderSide(); hint(); cursor(); redraw(); return;
  }
}
function toggleOffer(k) {
  const w = E.week, cur = E.L.offers[w - 1];
  if (cur.includes(k)) return toast('Each week offers two upgrades: pick another one to swap this one out.');
  // the newer pick stays; the one picked before it goes
  E.L.offers[w - 1] = cur[1] + k;
  commit(); renderSide();
}
function onInput(e) {
  if (!E || E.ro) return;
  const t = e.target;
  if (t.id === 'edTitle') { E.L.title = t.value.slice(0, 40); nameUI(); changed(); }
  else if (t.id === 'edRegion') { E.L.region = t.value.slice(0, 40); changed(); }
  else if (t.id === 'edBlurb') { E.L.blurb = t.value.slice(0, 160); changed(); }
  else if (t.id === 'edSize') { E.size = +t.value; $e('edSizeV').textContent = E.size; redraw(); }
  else if (t.id === 'edRefA' && E.ref) { E.ref.alpha = +t.value / 100; $e('edRefAV').textContent = t.value + '%'; refSave(); redraw(); }
  else if (t.id === 'edRefS' && E.ref) { const R = E.ref, k = R.h / R.w; R.w = R.fitW * +t.value / 100; R.h = R.w * k; $e('edRefSV').textContent = t.value + '%'; refSave(); redraw(); }
  else if (t.id === 'edUnlScore') { const v = Math.round(+t.value); if (v >= 1 && v <= 5000) { E.L.unlock.score = v; changed(); } }
}
function onChange(e) {
  if (!E || E.ro) return;
  const t = e.target;
  if (['edTitle', 'edRegion', 'edBlurb', 'edUnlScore'].includes(t.id)) { if (t.id === 'edUnlScore') t.value = E.L.unlock.score; commit(); checkUI(); }
  else if (t.id === 'edUnlFrom') { E.L.unlock.from = t.value; commit(); checkUI(); }
  else if (t.id === 'edTpl') { const v = t.value; t.value = ''; if (v) applyTemplate(v); }
  else if (t.id === 'edLater') { E.showLater = t.checked; redraw(); }
  else if (t.id === 'edRefShow' && E.ref) { E.ref.show = t.checked; if (!t.checked) E.refMove = false; refSave(); if (E.step === 'water') renderSide(); cursor(); redraw(); }
  else if (t.id === 'edSelWeek' && E.sel >= 0) {
    const s = E.L.stations[E.sel], w = +t.value;
    if (w !== 1) s.start = false;
    // a station moved to another week goes last among that week's arrivals
    const [x] = E.L.stations.splice(E.sel, 1); x.week = w; E.L.stations.push(x); E.sel = E.L.stations.length - 1;
    E.week = w; refreshProblems(); commit(); renderSide(); weeksUI(); redraw();
  } else if (t.id === 'edSelStart' && E.sel >= 0) { E.L.stations[E.sel].start = t.checked; commit(); renderSide(); redraw(); }
  else if (t.id === 'edOffCity') {
    const list = (K.RULES[t.value] || {}).offers; t.value = '';
    if (!list) return;
    const P = list.split(' ');
    E.L.offers = Array.from({ length: WEEKS }, (_, i) => P[Math.min(i, P.length - 1)]);
    commit(); renderSide(); toast('Every week\'s upgrades set. Undo puts yours back.');
  }
}
function onKey(e) {
  if (!E || root.hidden) return;
  const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (!$e('edVeil').hidden) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); const c = modalActs && modalActs.cancel; closeModal(); c && c(); } return; }
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopImmediatePropagation(); if (!E.ro) save(); return; }
  if (inField) return;
  e.stopImmediatePropagation();
  if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); return; }
  if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); undo(1); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!E.space) { E.space = true; cursor(); } return; }
  if (e.key === 'Escape') { if (E.pts.length) { E.pts = []; renderSide(); hint(); redraw(); } else if (E.sel >= 0) { E.sel = -1; renderSide(); redraw(); } return; }
  if (e.key === 'Enter' && E.pts.length) { e.preventDefault(); finishShape(); return; }
  if ((e.key === 'Backspace' || e.key === 'Delete') && !E.ro) {
    e.preventDefault();
    if (E.pts.length) { E.pts.pop(); renderSide(); hint(); redraw(); } else if (E.step === 'stations' && E.sel >= 0) delStation(E.sel);
    return;
  }
  if (E.step === 'stations' && (e.key === '[' || e.key === ']' || ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest('#edSide')))) {
    const w = clamp(E.week + (e.key === '[' || e.key === 'ArrowLeft' ? -1 : 1), 1, WEEKS);
    if (w !== E.week) { E.week = w; E.sel = -1; renderSide(); weeksUI(); redraw(); }
    return;
  }
  if (e.key === '?') { help(); return; }
  if (!mod && !e.altKey && /^[123]$/.test(e.key)) { setStep(['water', 'stations', 'details'][+e.key - 1]); return; }
  if (e.key === '+' || e.key === '=') zoomBy(1.4); else if (e.key === '-') zoomBy(1 / 1.4); else if (e.key === '0') fit();
}
// Every control in one place, for the ? button.
function help() {
  const k = t => `<kbd>${t}</kbd>`, mac = /Mac|iP/.test(navigator.platform), C = mac ? '⌘' : 'Ctrl';
  const row = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  modal(`<h2>Controls</h2><div class="edhelp"><table>
    <tr><th colspan="2">The map</th></tr>
    ${row('Move it', `Drag with the right mouse button, or hold ${k('Space')} and drag; two fingers on a touch screen`)}
    ${row('Zoom', `Mouse wheel or pinch; ${k('+')} ${k('−')}, and ${k('0')} to fit it`)}
    ${row('Steps', `${k('1')} Water, ${k('2')} Stations, ${k('3')} Details`)}
    <tr><th colspan="2">Water</th></tr>
    ${row('Brush', 'Drag to paint. Pick Land to paint islands, or to rub water out')}
    ${row('River', `Click along its course, then double-click or ${k('Enter')} to finish. Its width comes from the slider`)}
    ${row('Area', `Click its corners, then double-click or ${k('Enter')} to fill it`)}
    ${row('Points', `${k('Backspace')} takes back the last one, ${k('Esc')} drops them all`)}
    <tr><th colspan="2">Stations</th></tr>
    ${row('Add', 'Pick a shape, then click the map')}
    ${row('Change one', 'Click it to change its shape or week; drag it to move it')}
    ${row('Remove', `${k('Delete')} or ${k('Backspace')} removes the one you picked`)}
    ${row('Weeks', `${k('[')} ${k(']')} or ${k('←')} ${k('→')}`)}
    <tr><th colspan="2">Everything</th></tr>
    ${row('Undo, redo', `${k(C + ' Z')}, ${k(C + ' Shift Z')}`)}
    ${row('Save', k(C + ' S'))}
  </table></div><div class="row"><button class="btn pri" data-m="ok">Got it</button></div>`, { ok: null });
}

// ---------- camera ----------
let DPR = 1;
function size() { DPR = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(innerWidth * DPR); cv.height = Math.round(innerHeight * DPR); redraw(); }
// The part of the screen the panels leave free for the map.
function free() {
  const r = (id) => { const el = $e(id); return el && !el.hidden ? el.getBoundingClientRect() : null; };
  const bar = r('edSide'), top = root.querySelector('.edbar').getBoundingClientRect(), wk = r('edWeeks'), note = r('edNote');
  let l = 10, t = top.bottom + 8, rt = 60, b = 10;
  if (bar && bar.width < innerWidth * .9) l = bar.right + 10; else if (bar) b = innerHeight - bar.top + 6;
  if (wk) b = Math.max(b, innerHeight - wk.top + 6);
  if (note) t = Math.max(t, note.bottom + 6);
  return { l, t, r: rt, b };
}
function fit() {
  if (!E) return;
  const a = free(), w = Math.max(120, innerWidth - a.l - a.r), h = Math.max(120, innerHeight - a.t - a.b);
  const s = Math.min(w / (PW + 60), h / (PH + 60));
  E.cam = { s, ox: a.l + w / 2, oy: a.t + h / 2 }; E.fitS = s; redraw();
}
function zoomAt(k, sx, sy) {
  const c = E.cam, s = clamp(c.s * k, E.fitS * .5, E.fitS * 10), f = s / c.s;
  c.ox = sx - (sx - c.ox) * f; c.oy = sy - (sy - c.oy) * f; c.s = s; redraw(); hint(); cursor();
}
function zoomBy(k) { const a = free(); zoomAt(k, a.l + (innerWidth - a.l - a.r) / 2, a.t + (innerHeight - a.t - a.b) / 2); }
function centerOn(x, y) {
  const a = free(), cx = a.l + (innerWidth - a.l - a.r) / 2, cy = a.t + (innerHeight - a.t - a.b) / 2, sx = E.cam.ox + x * E.cam.s, sy = E.cam.oy + y * E.cam.s;
  if (sx > a.l + 30 && sx < innerWidth - a.r - 30 && sy > a.t + 30 && sy < innerHeight - a.b - 30) return;
  E.cam.ox += cx - sx; E.cam.oy += cy - sy;
}
const world = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - E.cam.ox) / E.cam.s, y: (e.clientY - r.top - E.cam.oy) / E.cam.s }; };
function onWheel(e) {
  if (!E) return;
  e.preventDefault();
  const r = cv.getBoundingClientRect(), d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) { E.cam.ox -= e.deltaX; redraw(); return; }
  zoomAt(Math.exp(-clamp(d, -120, 120) * (e.ctrlKey ? .01 : .0022)), e.clientX - r.left, e.clientY - r.top);
}

// ---------- pointer ----------
function onDown(e) {
  if (!E) return;
  cv.setPointerCapture(e.pointerId);
  E.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (E.ptrs.size === 2) {      // two fingers: pan and pinch; whatever one finger had started is dropped
    if (E.stroke) { writeGrid(E.stroke.base); E.stroke = null; traceNow(); }
    if (E.drag) { const s = E.L.stations[E.drag.i]; if (s) { s.x = E.drag.ox; s.y = E.drag.oy; } E.drag = null; }
    E.pendingAdd = false; E.refDrag = null;
    const [a, b] = [...E.ptrs.values()];
    E.pan = { pinch: true, d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    return;
  }
  if (E.ptrs.size > 2) return;
  if (e.button === 1 || e.button === 2 || E.space) { E.pan = { x: e.clientX, y: e.clientY }; cursor(); return; }
  if (e.button !== 0) return;
  const p = world(e); E.hover = p;
  E.down = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (E.refMove && E.ref && E.ref.show && !E.ro) { E.refDrag = { x: p.x, y: p.y, ix: E.ref.x, iy: E.ref.y }; cursor(); return; }
  if (E.step === 'water' && !E.ro) {
    if (E.tool === 'brush') {
      E.stroke = { base: readGrid(), pts: [p], land: E.paint === 'land' };
      paintStroke(E.stroke.pts, E.size, E.stroke.land);
      E.needTrace = true; redraw();
    }
    return;
  }
  if (E.step === 'stations' || E.step === 'details') {
    const i = stationAt(p, visible);
    if (i >= 0) {
      E.sel = i;
      if (E.step === 'stations' && !E.ro) {
        const s = E.L.stations[i];
        if (s.week !== E.week) E.week = s.week;
        E.drag = { i, ox: s.x, oy: s.y, dx: s.x - p.x, dy: s.y - p.y, x: s.x, y: s.y, moved: false };
      }
      if (E.step === 'details') setStep('stations', { sel: i, week: E.L.stations[i].week }); else { renderSide(); weeksUI(); }
      cursor(); redraw(); return;
    }
    if (E.step === 'stations') { E.pendingAdd = !E.ro; if (E.sel >= 0 && E.ro) { E.sel = -1; renderSide(); redraw(); } }
  }
}
function onMove(e) {
  if (!E) return;
  if (E.ptrs.has(e.pointerId)) E.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (E.pan && E.pan.pinch) {
    if (E.ptrs.size < 2) return;
    const [a, b] = [...E.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx2 = (a.x + b.x) / 2, my2 = (a.y + b.y) / 2;
    E.cam.ox += mx2 - E.pan.mx; E.cam.oy += my2 - E.pan.my;
    const r = cv.getBoundingClientRect();
    if (E.pan.d > 10) zoomAt(d / E.pan.d, mx2 - r.left, my2 - r.top);
    E.pan.d = d; E.pan.mx = mx2; E.pan.my = my2; redraw(); return;
  }
  if (E.pan) { E.cam.ox += e.clientX - E.pan.x; E.cam.oy += e.clientY - E.pan.y; E.pan.x = e.clientX; E.pan.y = e.clientY; redraw(); return; }
  const p = world(e); E.hover = p;
  if (E.refDrag) { const D = E.refDrag; E.ref.x = D.ix + p.x - D.x; E.ref.y = D.iy + p.y - D.y; redraw(); return; }
  if (E.stroke) {
    const q = E.stroke.pts[E.stroke.pts.length - 1];
    if (Math.hypot(p.x - q.x, p.y - q.y) * E.cam.s > 1.5) {
      E.stroke.pts.push(p);
      writeGrid(E.stroke.base); paintStroke(E.stroke.pts, E.size, E.stroke.land);
      E.needTrace = true;
    }
    redraw(); return;
  }
  if (E.drag) {
    const D = E.drag;
    if (!D.moved && E.down && Math.hypot(e.clientX - E.down.x, e.clientY - E.down.y) < 4) return;
    D.moved = true; D.x = clamp(p.x + D.dx, -EDGE_X - 40, EDGE_X + 40); D.y = clamp(p.y + D.dy, -EDGE_Y - 40, EDGE_Y + 40);
    const s = E.L.stations[D.i]; s.x = D.x; s.y = D.y;
    hint(); cursor(); redraw(); return;
  }
  if (E.pendingAdd && E.down && Math.hypot(e.clientX - E.down.x, e.clientY - E.down.y) > 6) E.pendingAdd = false;
  hint(); cursor(); redraw();
}
function onUp(e) {
  if (!E) return;
  E.ptrs.delete(e.pointerId);
  if (E.pan) { if (E.pan.pinch && E.ptrs.size) return; if (!E.ptrs.size) E.pan = null; cursor(); return; }
  const p = world(e);
  if (E.refDrag) { E.refDrag = null; refSave(); cursor(); return; }
  if (E.refMove) return;
  if (E.stroke) { E.stroke = null; waterDone(); return; }
  if (E.drag) {
    const D = E.drag, s = E.L.stations[D.i]; E.drag = null;
    if (D.moved) {
      const prob = problemAt(s.x, s.y, D.i);
      if (prob) { s.x = D.ox; s.y = D.oy; toast(prob + ': the station went back.'); }
      else { s.x = Math.round(s.x * 10) / 10; s.y = Math.round(s.y * 10) / 10; refreshProblems(); commit(); }
    }
    renderSide(); weeksUI(); hint(); cursor(); redraw(); return;
  }
  if (E.step === 'water' && !E.ro && (E.tool === 'river' || E.tool === 'area') && e.button === 0 && E.down) {
    if (Math.hypot(e.clientX - E.down.x, e.clientY - E.down.y) > 8) return;
    const f = E.pts[0];
    if (E.tool === 'area' && E.pts.length >= 3 && Math.hypot(p.x - f.x, p.y - f.y) * E.cam.s < 12) return finishShape();
    const q = E.pts[E.pts.length - 1];
    if (!q || Math.hypot(p.x - q.x, p.y - q.y) * E.cam.s > 3) E.pts.push(p);
    if (E.pts.length === 1) renderSide();
    hint(); redraw(); return;
  }
  if (E.pendingAdd) { E.pendingAdd = false; addStation(p.x, p.y); }
}
function onCancel(e) {
  if (!E) return;
  E.ptrs.delete(e.pointerId);
  if (E.stroke) { writeGrid(E.stroke.base); E.stroke = null; traceNow(); }
  if (E.drag) { const s = E.L.stations[E.drag.i]; if (s) { s.x = E.drag.ox; s.y = E.drag.oy; } E.drag = null; }
  if (E.refDrag) { E.refDrag = null; refSave(); }
  if (!E.ptrs.size) E.pan = null;
  E.pendingAdd = false; redraw();
}
function finishShape() {
  const P = E.pts; E.pts = [];
  if (E.tool === 'river' && P.length >= 2) { paintStroke(P, E.size, E.paint === 'land'); waterDone(); }
  else if (E.tool === 'area' && P.length >= 3) { paintStroke(P, 1, E.paint === 'land', 'area'); waterDone(); }
  else if (P.length) toast(E.tool === 'river' ? 'A river needs at least 2 points.' : 'An area needs at least 3 points.');
  renderSide(); hint(); redraw();
}

// ---------- drawing ----------
function redraw() { if (E) E.needDraw = true; }
const tint = document.createElement('canvas'); tint.width = GW; tint.height = GH;
const tx = tint.getContext('2d');
function loop() {
  if (!E || root.hidden) return;
  if (E.needTrace && (E.stroke ? E.live : true)) { if (E.stroke) traceLive(); else traceNow(); E.needTrace = !!E.stroke && !E.live; E.needDraw = true; }
  if (E.needDraw) { E.needDraw = false; draw(); }
  requestAnimationFrame(loop);
}
function draw() {
  const c = ctx, s = E.cam.s, W = innerWidth, H = innerHeight;
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.fillStyle = '#DEE1D8'; c.fillRect(0, 0, W, H);
  c.setTransform(DPR * s, 0, 0, DPR * s, DPR * E.cam.ox, DPR * E.cam.oy);
  c.fillStyle = K.PAPER; c.fillRect(EXT[0], EXT[1], EXT[2] - EXT[0], EXT[3] - EXT[1]);
  // the dot grid the game draws, for scale
  const x0 = Math.max(EXT[0], -E.cam.ox / s), y0 = Math.max(EXT[1], -E.cam.oy / s), x1 = Math.min(EXT[2], (W - E.cam.ox) / s), y1 = Math.min(EXT[3], (H - E.cam.oy) / s);
  if (s > .25) { c.fillStyle = 'rgba(26,31,41,.07)'; for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) for (let y = Math.ceil(y0 / 50) * 50; y <= y1; y += 50) c.fillRect(x - 1.1, y - 1.1, 2.2, 2.2); }
  // water: traced, or while painting on a slow device, the painted grid itself
  c.save(); c.beginPath(); c.rect(EXT[0], EXT[1], EXT[2] - EXT[0], EXT[3] - EXT[1]); c.clip();
  if (E.stroke && !E.live) {
    tx.globalCompositeOperation = 'copy'; tx.drawImage(mc, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = K.WATER; tx.fillRect(0, 0, GW, GH);
    c.imageSmoothingEnabled = true; c.drawImage(tint, GX, GY, GW * C, GH * C);
  } else if (E.p2d) {
    c.fillStyle = K.WATER; c.fill(E.p2d, 'evenodd');
    c.save(); c.clip(E.p2d, 'evenodd'); c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 12; c.stroke(E.p2d); c.strokeStyle = K.SHORE; c.lineWidth = 1.5; c.stroke(E.p2d); c.restore();
  }
  const R = E.ref;
  if (R && R.show && R.img) {
    c.globalAlpha = R.alpha; c.imageSmoothingEnabled = true; c.drawImage(R.img, R.x - R.w / 2, R.y - R.h / 2, R.w, R.h); c.globalAlpha = 1;
    if (E.refMove) { c.setLineDash([8 / s, 6 / s]); c.lineWidth = 2 / s; c.strokeStyle = K.INK; c.strokeRect(R.x - R.w / 2, R.y - R.h / 2, R.w, R.h); c.setLineDash([]); }
  }
  c.restore();
  // outside the play area: faded, with its edge dashed
  c.fillStyle = 'rgba(236,238,231,.62)'; c.beginPath(); c.rect(EXT[0], EXT[1], EXT[2] - EXT[0], EXT[3] - EXT[1]); c.rect(-PW / 2, -PH / 2, PW, PH); c.fill('evenodd');
  c.setLineDash([10 / s, 7 / s]); c.lineWidth = 1.5 / s; c.strokeStyle = 'rgba(26,31,41,.45)'; c.strokeRect(-PW / 2, -PH / 2, PW, PH); c.setLineDash([]);
  label(c, 'Play area', -PW / 2 + 6 / s, -PH / 2 - 6 / s, 'rgba(26,31,41,.6)', 'left');
  if (E.step === 'stations') viewBox(c);
  drawStations(c);
  drawTools(c);
}
function label(c, t, x, y, col, align = 'center', size = 12) {
  c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0);
  c.font = `600 ${size}px Barlow, sans-serif`; c.fillStyle = col; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.fillText(t, E.cam.ox + x * E.cam.s, E.cam.oy + y * E.cam.s); c.restore();
}
// What players see by the end of the week shown: the game sizes its view to fit the stations so far.
function viewBox(c) {
  const fitF = st => Math.max((Math.abs(st.x) + 24) * 2 / PW, (Math.abs(st.y) + 20) * 2 / PH);
  let f = K.VIEW_MIN; for (const st of E.L.stations) if (st.week <= E.week) f = Math.max(f, fitF(st));
  f = Math.min(1, f);
  if (f >= .999) return;
  const w = PW * f, h = PH * f, s = E.cam.s;
  c.setLineDash([6 / s, 5 / s]); c.lineWidth = 1.5 / s; c.strokeStyle = 'rgba(31,111,222,.7)'; c.strokeRect(-w / 2, -h / 2, w, h); c.setLineDash([]);
  label(c, `Players' view by the end of week ${E.week}`, -w / 2 + 4 / s, h / 2 + 15 / s, 'rgba(31,111,222,.9)', 'left');
}
function drawStations(c) {
  const S = E.L.stations, s = E.cam.s, r = K.ST_R * .82, step = E.step;
  const order = new Map();
  if (step === 'stations') ofWeek(E.week).filter(i => !S[i].start).forEach((i, k) => order.set(i, k + 1));
  S.forEach((st, i) => {
    if (!visible(st)) return;
    const later = step === 'stations' && st.week > E.week, now = step === 'stations' && st.week === E.week;
    c.globalAlpha = step === 'water' ? .45 : later ? .25 : 1;
    if (now) { c.beginPath(); c.arc(st.x, st.y, 17, 0, 7); c.fillStyle = 'rgba(31,111,222,.16)'; c.fill(); }
    if (problems[i] && step !== 'water') { c.beginPath(); c.arc(st.x, st.y, 17, 0, 7); c.strokeStyle = K.ALERT; c.lineWidth = 2.5; c.stroke(); }
    K.shapePath(c, st.shape, st.x, st.y, r); c.lineJoin = 'round'; c.lineWidth = 4.5; c.strokeStyle = K.CASE; c.stroke(); c.fillStyle = K.INK; c.fill();
    if (i === E.sel && step !== 'water') { c.beginPath(); c.arc(st.x, st.y, 19, 0, 7); c.strokeStyle = '#1F6FDE'; c.lineWidth = 3; c.stroke(); }
    c.globalAlpha = 1;
    if (now && (order.has(i) || st.start) && s * 11 > 7) badge(c, st.x + 13, st.y - 13, st.start ? 'S' : String(order.get(i)));
  });
}
function badge(c, x, y, t) {
  const s = E.cam.s, R = Math.max(7, 8 / s);
  c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = '#1F6FDE'; c.fill(); c.lineWidth = 1.5 / s; c.strokeStyle = '#fff'; c.stroke();
  c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.font = `700 ${Math.round(R * s * 1.25)}px "Barlow Condensed", Barlow, sans-serif`; c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(t, E.cam.ox + x * s, E.cam.oy + y * s + .5); c.restore();
}
function drawTools(c) {
  const s = E.cam.s, h = E.hover;
  if (E.step === 'water' && !E.ro && !E.refMove) {
    const land = E.paint === 'land', col = land ? 'rgba(160,120,60,.9)' : 'rgba(31,111,222,.9)';
    if (E.pts.length) {
      const P = h ? E.pts.concat([h]) : E.pts;
      if (E.tool === 'river') {
        if (P.length >= 2) { c.save(); strokePath(c, P, false); c.lineCap = c.lineJoin = 'round'; c.lineWidth = E.size; c.strokeStyle = land ? 'rgba(236,238,231,.75)' : 'rgba(166,207,229,.75)'; c.stroke(); c.restore(); }
      } else { c.save(); strokePath(c, P, true); c.fillStyle = land ? 'rgba(236,238,231,.7)' : 'rgba(166,207,229,.7)'; c.fill(); c.restore(); }
      c.beginPath(); c.moveTo(P[0].x, P[0].y); for (const q of P.slice(1)) c.lineTo(q.x, q.y); c.lineWidth = 1.5 / s; c.strokeStyle = col; c.setLineDash([5 / s, 4 / s]); c.stroke(); c.setLineDash([]);
      E.pts.forEach((q, k) => { c.beginPath(); c.arc(q.x, q.y, (k === 0 && E.tool === 'area' ? 6 : 4) / s, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2 / s; c.strokeStyle = col; c.stroke(); });
    }
    if (h && E.tool !== 'area' && !E.pan && !E.space) { c.beginPath(); c.arc(h.x, h.y, E.size / 2, 0, 7); c.lineWidth = 1.5 / s; c.strokeStyle = col; c.stroke(); c.beginPath(); c.arc(h.x, h.y, 1.5 / s, 0, 7); c.fillStyle = col; c.fill(); }
    else if (h && E.tool === 'area' && !E.pan) { c.beginPath(); c.arc(h.x, h.y, 3 / s, 0, 7); c.fillStyle = col; c.fill(); }
  }
  if (E.step === 'stations' && !E.ro && h && !E.drag && !E.pan && !E.space && stationAt(h, visible) < 0) {
    const bad = !!problemAt(h.x, h.y);
    c.globalAlpha = .45; K.shapePath(c, E.shape, h.x, h.y, K.ST_R * .82); c.lineWidth = 4.5; c.strokeStyle = K.CASE; c.stroke(); c.fillStyle = bad ? K.ALERT : K.INK; c.fill(); c.globalAlpha = 1;
  }
}

// ---------- saving ----------
function payload() {
  const data = { ...E.L, water: E.water, v: 1 };
  const was = savedDiff(E.rec.data);
  if (E.diff && !diffNeeded()) data.difficulty = { score: E.diff.score, days: E.diff.days, fp: E.diff.fp };
  else if (was && was.fp === levelFp(data)) data.difficulty = was;     // not play-tested this time, but nothing that matters changed
  data.title = data.title.trim(); data.region = data.region.trim(); data.blurb = data.blurb.trim();
  return { title: data.title || 'Untitled city', data, grid: encodeGrid(E.grid) };
}
async function save() {
  if (!E || E.ro || E.saving) return false;
  if (!E.opts.save) { toast('Saving isn\'t available here.'); return false; }
  E.saving = true; actUI();
  const oldKey = keyOf(), pl = payload(), at = E.hi;
  let r; try { r = await E.opts.save(pl, E.rec); } catch (err) { r = { ok: false, error: err && err.message }; }
  if (!E) return false;
  E.saving = false;
  if (r && r.ok) {
    const wasNew = !E.rec.id;
    E.rec = { ...E.rec, ...r.rec }; E.saveErr = '';
    if (wasNew && E.rec.id && E.ref) { refStore('del', refKey(null)); clearTimeout(refSave.t); refStore('put', refKey(E.rec.id), { blob: E.ref.blob, x: E.ref.x, y: E.ref.y, w: E.ref.w, alpha: E.ref.alpha, show: E.ref.show }); }
    if (E.hi === at && JSON.stringify(payload().data) === JSON.stringify(pl.data)) { E.dirty = false; ls.del(oldKey); ls.del(keyOf()); }
    else backup(true);
    actUI(); noteUI(); toast('Saved.'); return true;
  }
  E.saveErr = (r && r.error) || 'check your connection';
  backup(true); actUI();
  toast('Couldn\'t save. Your changes are kept on this device; try again in a moment.', 4000);
  return false;
}
function submit() {
  if (!E || E.ro) return;
  refreshProblems();
  const v = validate({ ...E.L, water: E.water }, E.mask); v.warnings.push(...diffWarnings());
  if (v.errors.length) { setStep('details'); toast(`Fix ${plural(v.errors.length, 'problem')} first: see the list.`, 3500); return; }
  modal(`<h2>Submit ${esc(E.L.title.trim())}?</h2><p>An admin will test-play it and may publish it to the game. You can't change it while it's in review, but you can withdraw it.</p>
    ${v.warnings.length ? `<p class="small">Worth a look first:</p><ul class="edcheck">${v.warnings.map(x => `<li class="warn"><span>${esc(x.msg)}</span></li>`).join('')}</ul>` : ''}
    <div class="row" style="margin-top:16px"><button class="btn pri" data-m="go">Submit for review</button><button class="btn" data-m="cancel">Not yet</button></div>`, {
    async go() {
      if (E.dirty || !E.rec.id) { if (!await save()) return; }
      let r; try { r = await E.opts.submit(E.rec); } catch (err) { r = { ok: false, error: err && err.message }; }
      if (!E) return;
      if (!r || !r.ok) { toast('Couldn\'t submit it: ' + ((r && r.error) || 'check your connection'), 4000); return; }
      E.rec = { ...E.rec, ...r.rec, status: 'submitted' }; E.ro = true; E.sel = -1; E.pts = [];
      renderUI(); redraw(); toast('Submitted. An admin will take a look.', 3500);
    },
    cancel() {}
  });
}
async function withdraw() {
  if (!E || !E.opts.withdraw) return;
  let r; try { r = await E.opts.withdraw(E.rec); } catch (err) { r = { ok: false, error: err && err.message }; }
  if (!E) return;
  if (!r || !r.ok) { toast('Couldn\'t withdraw it: ' + ((r && r.error) || 'check your connection'), 4000); return; }
  E.rec = { ...E.rec, ...r.rec, status: 'draft' }; E.ro = !!E.opts.readOnly;
  E.hist = [snap()]; E.hi = 0;
  renderUI(); redraw(); toast('Withdrawn: you can edit it again.');
}
function tryIt() {
  const L = { ...E.L, water: E.water };
  const start = L.stations.filter(s => s.start);
  if (start.length < 2 || new Set(start.map(s => s.shape)).size < 2) { setStep('stations', { week: 1 }); toast('Place at least 2 stations there from the start, in 2 shapes, to try it.', 3500); return; }
  const back = E.ro && E.opts.backLabel ? E.opts.backLabel : 'Back to the editor';
  root.hidden = true;
  window.UL.test(L, { back, author: E.rec.owner, onExit: () => { if (!E) return; root.hidden = false; document.getElementById('menu').hidden = true; size(); redraw(); requestAnimationFrame(loop); } });
}
const api = { close: () => close(true), toast, get rec() { return E && E.rec; }, refresh() { if (E) { renderUI(); redraw(); } } };

// ---------- previews ----------
// A city's card picture: its water and every station, the play area filling the frame.
const PREV = new WeakMap();
function preview(c, data, opts = {}) {
  const L = cleanLevel(data), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(120, r.width || opts.width || 240), h = w / 1.6;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const x = c.getContext('2d'), s = w / (PW * 1.06);
  x.setTransform(dpr * s, 0, 0, dpr * s, dpr * w / 2, dpr * h / 2);
  x.fillStyle = K.PAPER; x.fillRect(-PW, -PH, PW * 2, PH * 2);
  if (L.water.length) { let p = PREV.get(data); if (!p) { p = pathOf(L.water); if (data && typeof data === 'object') PREV.set(data, p); } x.fillStyle = K.WATER; x.fill(p, 'evenodd'); x.strokeStyle = K.SHORE; x.lineWidth = 2.5 / (s * 1.2); x.stroke(p); }
  const R = Math.max(K.ST_R, 3.2 / s);
  for (const st of L.stations) { K.shapePath(x, st.shape, st.x, st.y, R * .82); x.lineJoin = 'round'; x.lineWidth = 1.6 / s; x.strokeStyle = K.CASE; x.stroke(); x.fillStyle = K.INK; x.fill(); }
}
// One line about a city for lists: its stations, weeks and water.
function summary(data) {
  const L = cleanLevel(data), n = L.stations.length, last = L.stations.reduce((m, s) => Math.max(m, s.week), 0);
  return n ? `${plural(n, 'station')} over ${plural(last, 'week')}` : 'No stations yet';
}

window.ULE = { open, close: () => close(true), preview, summary, difficulty: storedDiff, validate: d => validate(d, maskOf(cleanLevel(d).water)), clean: cleanLevel, get open_() { return !!E; },
  // for tests
  _: { encodeGrid, decodeGrid, vectorize, readGrid, writeGrid, get E() { return E; }, applyTemplate, problemAt, MIN_GAP, redraw } };
})();
