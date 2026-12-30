// Underline: an original transit-network puzzle game.
(() => {
'use strict';
const MAPS = window.UNDERLINE_MAPS || [];
const $ = s => document.querySelector(s);
const cv = $('#game'), ctx = cv.getContext('2d');

// ---------- tuning ----------
const PW = 1400, PH = 875;            // playable area (world units)
const DAY = 16;                       // seconds per in-game day at 1x
const SAVE_EVERY = DAY / 3;           // autosave every 8 in-game hours
const DAYN = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
// Line inks per city, in the order lines are handed out.
const PALETTES = {
  london:   ['#386BA9','#6A6F75','#BAC2A9','#AE6B3C','#E7230B','#DB8392','#17337E','#D79B42'],
  paris:    ['#E5AB59','#F1899D','#81B1CF','#5E2B80','#A17C59','#A90392','#C49FD4','#1888F2'],
  newyork:  ['#FA692D','#858585','#9E43AF','#A9010D','#7DC8CE','#212584','#F89A02','#5F2D4E'],
  hongkong: ['#D10B00','#ED8A05','#198B7B','#F6DB00','#5B279A','#98F7D0','#E76802','#ED096C'],
  istanbul: ['#F6CC5D','#0A3954','#F6AF77','#91D8E8','#507A60','#9A4407','#B4B1AF','#F49ED6'],
  sydney:   ['#017484','#CF95EE','#6D996D','#F76ED4','#F0E568','#049859','#B1ECF7','#738FA0'],
  seattle:  ['#1D7C41','#94C7B7','#6B367E','#1A3499','#539AE4','#0B4529','#727D8C','#EC7477'],
  budapest: ['#AD0069','#D78501','#D9C6A6','#AB1001','#47065C','#F7C118','#D589C9','#AB5D00'],
};
let COLORS = PALETTES.london;
// Riders drawn on a train: white on dark inks, ink on pale ones.
// c (#rrggbb) mixed toward white by k
const fade = (c, k) => { const n = parseInt(c.slice(1), 16), m = v => Math.round(v + (255 - v) * k); return `rgb(${m(n >> 16)},${m(n >> 8 & 255)},${m(n & 255)})`; };
const paxInk = c => { const n = parseInt(c.slice(1), 16), l = .299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255); return l > 165 ? '#1A1F29' : '#fff'; };
const MAX_LINES = 7;
const ST_R = 11, IX_PAD = 6.5, LW = 7, GAP = LW + 1.8, HANDLE = 24, TLEN = 25, TWID = 14;
const CAP = 6, CAP_X = 18, FAIL_T = 42, CAR = 6;
const VMAX = 74, ACC = 110, BOARD_T = 0.3, BOARD_X = 0.1, DWELL = 0.4;
const TRANSFER = 1.6, REVERSE = 2.4;
const PAPER = '#ECEEE7', WATER = '#A6CFE5', SHORE = '#7FB2D2', INK = '#1A1F29', ALERT = '#E5484D', CASE = '#FAFAF6';
const COMMON = ['circle','triangle','square'];
// Per city: starting lines, trains and crossings; train speed; spawn (how fast stations and riders
// arrive); ramp (how much busier each week from week 4 on); burst (crowds per day: several riders
// turning up at one station at once, from week 2); pile (how much faster the overflow timer runs per
// rider over capacity); fail (how long a station may stay overcrowded, as a share of FAIL_T); spDay and
// spGap (the day the first special station can appear, and the days between new special shapes).
// offers is the city's weekly upgrade list (see offersFor). Tier 1 is the base game. Later tiers start
// busier and keep getting busier, tested with a bot that plays every city many times (tools/difficulty.js).
// Its median scores: tier 1 about 620-710, tier 2 410-455, tier 3 330-345, Sydney about 285; its games
// last about 7, 5.5, 4 and 3.5 weeks. The weekly lists and paces were chosen so the bot does about as
// well as it did when upgrades were drawn at random, without the games lost to a crossing never offered.
const RULES = {
  london:   {lines:3, trains:3, cross:3, speed:1,    spawn:1,    ramp:0, burst:0, pile:0, fail:1,   spDay:8, spGap:12, special:['pentagon','star','diamond','cross'], offers:'LX LC CI XL CI LC XI CI', blurb:'The Thames loops through the middle. Three tunnels to start.'},
  paris:    {lines:3, trains:3, cross:3, speed:1,    spawn:1.12, ramp:0, burst:0, pile:0, fail:1,   spDay:8, spGap:12, special:['diamond','star','drop','pentagon'], offers:'LX LC CI XL CI LC XI CI', blurb:'Compact and quick: stations appear faster along the Seine.'},
  budapest: {lines:4, trains:3, cross:2, speed:0.95, spawn:1.06, ramp:0, burst:0, pile:0, fail:1,   spDay:8, spGap:12, special:['cross','diamond','star','pentagon'], offers:'XL CI LC XI LC CI XL CI', blurb:'One river, two banks. Four lines, only two bridges.'},
  seattle:  {lines:3, trains:3, cross:3, speed:1,    spawn:1.09,  ramp:.06, burst:.5, pile:.1, fail:.95,  spDay:7, spGap:10, special:['pentagon','drop','star','hexagon'], offers:'LX LC LI XC LC CI LI CI', blurb:'Squeezed between the Sound and the lakes. Crowds start to turn up, and it keeps getting busier.'},
  istanbul: {lines:3, trains:3, cross:2, speed:1,    spawn:1.1,  ramp:.06, burst:.5, pile:.1, fail:.9,  spDay:7, spGap:10, special:['drop','star','pentagon','cross'], offers:'XL LC CI XL CI LC CI', blurb:'Europe on one shore, Asia on the other. Only two tunnels; crowds, and busier every week.'},
  hongkong: {lines:3, trains:3, cross:4, speed:1,    spawn:1.2,  ramp:.15, burst:1, pile:.25, fail:.85, spDay:6, spGap:9,  special:['hexagon','star','diamond','drop'], offers:'LX CI XC LI XL CI LC CI', blurb:'Harbour, peaks and islands. Big crowds, little patience, and busier every week.'},
  newyork:  {lines:3, trains:3, cross:4, speed:1.1,  spawn:1.1,   ramp:.15, burst:1, pile:.25, fail:.85, spDay:6, spGap:9,  special:['star','pentagon','cross','hexagon'], offers:'LX XC LI XL CI LC XI CI', blurb:'Islands and rivers everywhere. Faster trains, big crowds, and busier every week.'},
  sydney:   {lines:3, trains:3, cross:3, speed:1,    spawn:1.35, ramp:.25, burst:.8, pile:.2, fail:.85,  spDay:5, spGap:8,  special:['star','hexagon','cross','diamond'], offers:'XL CI LC XL CI LC CI', blurb:'The harbour reaches far inland. The hardest city: it gets busier fastest of all.'},
};
// Cities open in order: a score on one city opens the next (riders carried after continuing in relaxed mode don't count).
const CITY_ORDER = ['london', 'paris', 'budapest', 'seattle', 'istanbul', 'hongkong', 'newyork', 'sydney'];
const UNLOCK = {
  seattle:  { from: 'london',   score: 300 },
  istanbul: { from: 'budapest', score: 300 },
  hongkong: { from: 'seattle',  score: 450 },
  newyork:  { from: 'istanbul', score: 450 },
  sydney:   { from: 'hongkong', score: 450 },
};
const COMING_SOON = 1;   // placeholder tiles for cities still to come
const EDITOR_CITIES = 'section';   // published cities from the city editor: 'section' under a heading of their own, or 'mixed' straight after the eight cities

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const rnd = (a, b) => a + Math.random() * (b - a);
const expo = m => -Math.log(1 - Math.random()) * m;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// A hidden copy of the game that the city editor play-tests cities in (index.html?sim, in a frame): it keeps
// nothing (no saved game, bests or lifetime stats) and plays no sound.
const SIM = window.parent !== window && /[?&]sim(=|&|$)/.test(location.search);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('underline.' + k)); } catch (e) { return null; } },
  set(k, v) { if (SIM) return true; try { localStorage.setItem('underline.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }   // false: storage unavailable or full
};

let G = null, drag = null, W = 0, H = 0, DPR = 1, lastT = 0, hudDirty = true, touch = false;
const px = n => n * (touch ? 2.2 : 1) / cam.s;   // screen pixels -> world units, larger for fingers
const cam = { s: 1, ox: 0, oy: 0, ready: false };

// ---------- sound (off by default; synthesized, no audio files) ----------
const SND = { on: store.get('sound') === true, ac: null, last: {} };
const SCALE = { circle: 523.25, triangle: 587.33, square: 659.25, pentagon: 783.99, star: 880, diamond: 1046.5, cross: 1174.66, hexagon: 1318.51, drop: 1567.98 };
function sfx(kind, arg) {
  if (SIM) return;
  if (!SND.on) return;
  try {
    if (!SND.ac) SND.ac = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SND.ac, t = ac.currentTime;
    if (ac.state === 'suspended') ac.resume();
    if (SND.last[kind] !== undefined && t - SND.last[kind] < (kind === 'ride' ? .09 : .05)) return;
    SND.last[kind] = t;
    const tone = (f, at, dur, vol, type) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + .012); g.gain.exponentialRampToValueAtTime(.0001, t + at + dur);
      o.connect(g).connect(ac.destination); o.start(t + at); o.stop(t + at + dur + .05);
    };
    if (kind === 'station') tone(SCALE[arg] || 523.25, 0, .5, .07);
    else if (kind === 'ride') tone(1760 + Math.random() * 220, 0, .07, .018, 'triangle');
    else if (kind === 'line') { tone(392, 0, .18, .05, 'triangle'); tone(587.33, .07, .25, .05, 'triangle'); }
    else if (kind === 'week') { tone(523.25, 0, .4, .06); tone(659.25, .12, .4, .06); tone(783.99, .24, .6, .06); }
    else if (kind === 'warn') tone(196, 0, .35, .06, 'triangle');
    else if (kind === 'over') { tone(392, 0, .5, .07, 'triangle'); tone(311.13, .25, .5, .07, 'triangle'); tone(261.63, .5, .9, .07, 'triangle'); }
    else if (kind === 'no') tone(150, 0, .15, .05, 'square');
  } catch (e) { SND.on = false; }
}

// ---------- shapes ----------
function regular(c, x, y, r, n, rot) {
  for (let i = 0; i < n; i++) { const a = rot + i * 2 * Math.PI / n, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; i ? c.lineTo(px, py) : c.moveTo(px, py); }
  c.closePath();
}
function shapePath(c, sh, x, y, r) {
  c.beginPath();
  if (sh === 'circle') c.arc(x, y, r, 0, Math.PI * 2);
  else if (sh === 'triangle') regular(c, x, y + r * .2, r * 1.34, 3, -Math.PI / 2);
  else if (sh === 'square') c.rect(x - r * .9, y - r * .9, r * 1.8, r * 1.8);
  else if (sh === 'pentagon') regular(c, x, y + r * .06, r * 1.1, 5, -Math.PI / 2);
  else if (sh === 'hexagon') regular(c, x, y, r * 1.06, 6, 0);
  else if (sh === 'diamond') regular(c, x, y, r * 1.26, 4, -Math.PI / 2);
  else if (sh === 'star') {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .56 : r * 1.34, px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; i ? c.lineTo(px, py) : c.moveTo(px, py); }
    c.closePath();
  } else if (sh === 'cross') {
    const a = r * .4, b = r * 1.1;
    const P = [[-a,-b],[a,-b],[a,-a],[b,-a],[b,a],[a,a],[a,b],[-a,b],[-a,a],[-b,a],[-b,-a],[-a,-a]];
    P.forEach((p, i) => i ? c.lineTo(x + p[0], y + p[1]) : c.moveTo(x + p[0], y + p[1])); c.closePath();
  } else if (sh === 'drop') {
    c.moveTo(x, y - r * 1.32);
    c.bezierCurveTo(x + r * .5, y - r * .66, x + r, y - r * .2, x + r, y + r * .22);
    c.arc(x, y + r * .22, r, 0, Math.PI, false);
    c.bezierCurveTo(x - r, y - r * .2, x - r * .5, y - r * .66, x, y - r * 1.32);
    c.closePath();
  }
}

// Each shape's outline as a polygon (for a station drawn at size 1; null: a circle), matching shapePath.
const OUTLINE = new Map();
function outlineOf(sh) {
  if (OUTLINE.has(sh)) return OUTLINE.get(sh);
  const P = [], reg = (cx, cy, R, n, rot) => { for (let i = 0; i < n; i++) P.push([cx + Math.cos(rot + i * 2 * Math.PI / n) * R, cy + Math.sin(rot + i * 2 * Math.PI / n) * R]); };
  const bez = (p0, p1, p2, p3) => { for (let i = 1; i <= 8; i++) { const t = i / 8, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3; P.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]); } };
  if (sh === 'triangle') reg(0, .2, 1.34, 3, -Math.PI / 2);
  else if (sh === 'square') P.push([-.9, -.9], [.9, -.9], [.9, .9], [-.9, .9]);
  else if (sh === 'pentagon') reg(0, .06, 1.1, 5, -Math.PI / 2);
  else if (sh === 'hexagon') reg(0, 0, 1.06, 6, 0);
  else if (sh === 'diamond') reg(0, 0, 1.26, 4, -Math.PI / 2);
  else if (sh === 'star') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? .56 : 1.34; P.push([Math.cos(a) * q, Math.sin(a) * q]); }
  else if (sh === 'cross') { const a = .4, b = 1.1; P.push([-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]); }
  else if (sh === 'drop') {
    P.push([0, -1.32]); bez([0, -1.32], [.5, -.66], [1, -.2], [1, .22]);
    for (let i = 1; i <= 12; i++) { const a = Math.PI * i / 12; P.push([Math.cos(a), .22 + Math.sin(a)]); }
    bez([-1, .22], [-1, -.2], [-.5, -.66], [0, -1.32]); P.pop();
  }
  const out = P.length ? P : null;
  OUTLINE.set(sh, out); return out;
}
// How far (x, y) lies inside station S as it is drawn (its shape and white border, or an interchange's ring);
// negative outside. A lane ending at least LW/2 inside is hidden under the station.
function coverAt(S, x, y) {
  const dx = x - S.x, dy = y - S.y;
  if (S.ix) return ST_R + IX_PAD + 1.3 - Math.hypot(dx, dy);
  const r = ST_R * .82, P = outlineOf(S.shape);
  if (!P) return r + 2.25 - Math.hypot(dx, dy);
  const px = dx / r, py = dy / r;
  let d = Infinity, inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j], [bx, by] = P[i];
    if ((ay > py) !== (by > py) && px < ax + (py - ay) * (bx - ax) / (by - ay)) inside = !inside;
    d = Math.min(d, distSeg(px, py, ax, ay, bx, by));
  }
  return (inside ? d : -d) * r + 2.25;
}

// ---------- map ----------
function prepMap(m) {
  if (m.p2d) return m;
  const p = new Path2D();
  for (const r of m.water) { p.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); p.closePath(); }
  m.p2d = p; return m;
}
function buildMask(m) {
  const [x0, y0, x1, y1] = m.extent, k = 0.5;
  const w = Math.ceil((x1 - x0) * k), h = Math.ceil((y1 - y0) * k);
  const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
  const c = c2.getContext('2d', { willReadFrequently: true });
  c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); c.fillStyle = '#000'; c.fill(m.p2d, 'evenodd');
  const d = c.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  return { x0, y0, k, w, h, mask };
}
function isWater(x, y) {
  const M = G.mask, i = Math.floor((x - M.x0) * M.k), j = Math.floor((y - M.y0) * M.k);
  if (i < 0 || j < 0 || i >= M.w || j >= M.h) return false;
  return M.mask[j * M.w + i] === 1;
}
function nearWater(x, y, r) {
  if (isWater(x, y)) return true;
  for (let a = 0; a < 8; a++) if (isWater(x + Math.cos(a * Math.PI / 4) * r, y + Math.sin(a * Math.PI / 4) * r)) return true;
  return false;
}

// ---------- geometry ----------
const DIR = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);   // 0 = east, clockwise on screen
const m8 = k => ((k % 8) + 8) % 8;
// pts with each inner corner k turned into a circular arc of radius rad (or rad[k]: a radius, or [if it turns
// right, if it turns left]). Where the legs either side are too short, the arc is smaller: a leg between two
// corners lends each half its length, a leg at either end of pts nearly all of it.
function roundCorners(pts, rad) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const len = []; for (let k = 0; k < n - 1; k++) len.push(Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]));
  const lend = k => (k === 0 || k === n - 2 ? .9 : .5) * len[k];
  const out = [pts[0]];
  for (let k = 1; k < n - 1; k++) {
    const p = pts[k], d1 = len[k - 1], d2 = len[k];
    if (d1 < 1e-6 || d2 < 1e-6) { out.push(p); continue; }
    const ux = (p[0] - pts[k - 1][0]) / d1, uy = (p[1] - pts[k - 1][1]) / d1, vx = (pts[k + 1][0] - p[0]) / d2, vy = (pts[k + 1][1] - p[1]) / d2;
    const cr = ux * vy - uy * vx, th = Math.atan2(Math.abs(cr), ux * vx + uy * vy), s = cr > 0 ? 1 : -1;
    const r = typeof rad === 'number' ? rad : Array.isArray(rad[k]) ? rad[k][s > 0 ? 0 : 1] : rad[k];
    const tn = Math.tan(th / 2), t = Math.min(r * tn, lend(k - 1), lend(k));
    if (th < .02 || t < .3) { out.push(p); continue; }
    const R = t / tn, qx = p[0] - ux * t, qy = p[1] - uy * t, cx = qx - uy * R * s, cy = qy + ux * R * s, a0 = Math.atan2(qy - cy, qx - cx);
    const m = Math.max(2, Math.ceil(th * R / 2.5));
    for (let i = 0; i <= m; i++) { const a = a0 + s * th * i / m; out.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
  }
  out.push(pts[n - 1]);
  return out;
}
const pairKey = (a, b) => a.id < b.id ? a.id + '-' + b.id : b.id + '-' + a.id;
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function distPoly(p, pts) { let b = 1e9; for (let k = 0; k < pts.length - 1; k++) b = Math.min(b, distSeg(p.x, p.y, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1])); return b; }

// ---------- water crossings ----------
function crossCount(pts) {
  let n = 0, inW = false, run = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.5));
    for (let i = k ? 1 : 0; i <= steps; i++) {
      const t = i / steps;
      if (isWater(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) { run++; if (!inW && run >= 2) { inW = true; n++; } }
      else { run = 0; inW = false; }
    }
  }
  return n;
}

// ---------- link shapes ----------
// A link between two stops is a run of octilinear legs joined by 45° bends: one bend as a rule,
// two when that is what keeps a line from turning more than 90° at any stop.
function split2(vx, vy, p, q) {                        // v = X·DIR[p] + Y·DIR[q]
  const [ax, ay] = DIR[p], [bx, by] = DIR[q], det = ax * by - ay * bx;
  return [(vx * by - vy * bx) / det, (ax * vy - ay * vx) / det];
}
// A link that misses a straight run by no more than SNAP across goes dead straight all the same, half the
// difference hidden under the stop at each end: a bend that close to a stop would only be a little kink beside it.
const SNAP = 12;
function linkShapes(A, B) {                            // every candidate shape from A to B
  const vx = B.x - A.x, vy = B.y - A.y, len = Math.hypot(vx, vy), out = [];
  const add = (seq, lens, ox = 0, oy = 0) => {         // (ox, oy): a straight run starts this far off A, ends as far off B
    const raw = [[A.x + ox, A.y + oy]]; let x = A.x, y = A.y;
    for (let i = 0; i < seq.length - 1; i++) { x += DIR[seq[i]][0] * lens[i]; y += DIR[seq[i]][1] * lens[i]; raw.push([x, y]); }
    raw.push([B.x - ox, B.y - oy]);
    // vs, ve: the way the link leaves A and reaches B where it shows, past an end leg short enough to end under the stop
    const n = seq.length, short = i => n > 1 && Math.hypot(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1]) < ST_R;
    out.push({ seq, id: seq.join(''), raw, bends: n - 1, cls: seq[0] & 1, vs: short(0) ? seq[1] : seq[0], ve: short(n - 1) ? seq[n - 2] : seq[n - 1] });
  };
  const bulge = (p, c, q) => {                         // p and q at right angles, c between them
    const [P, Q] = split2(vx, vy, p, q), m = Math.min(P, Q);
    if (m < 14) return;
    const h = m - Math.min(m * .5, 28);
    add([p, c, q], [P - h, h * Math.SQRT2, Q - h]);
  };
  if (len < 1) add([0], [0]);
  else {
    let t = Math.atan2(vy, vx) / (Math.PI / 4); t = ((t % 8) + 8) % 8;
    const d = Math.floor(t) % 8, e = m8(d + 1), [X, Y] = split2(vx, vy, d, e);
    if (Math.min(X, Y) * Math.SQRT1_2 <= SNAP) {       // dead straight, or near enough
      const c = Y < X ? d : e, [ux, uy] = DIR[c], h = (vx * -uy + vy * ux) / 2;
      add([c], [len], -uy * h, ux * h); bulge(m8(c - 1), c, m8(c + 1)); bulge(m8(c + 1), c, m8(c - 1));
    } else {
      add([d, e], [X, Y]); add([e, d], [Y, X]);                          // one bend, either end
      add([d, e, d], [X / 2, Y, X / 2]); add([e, d, e], [Y / 2, X, Y / 2]); // a jog: leaves and arrives the same way
      bulge(m8(d - 1), d, e); bulge(e, d, m8(d - 1)); bulge(d, e, m8(e + 1)); bulge(m8(e + 1), e, d);   // a quarter turn
    }
  }
  if (len >= 1) {
    // Hooks: a link that keeps turning in 45° steps, for a line that would otherwise run straight back on itself.
    // It leaves on p, curves through two short diagonals and arrives three steps round (135°).
    const r = clamp(len * .3, 16, 34);
    for (let p = 0; p < 8; p++) for (const t of [1, -1]) {
      const q1 = m8(p + t), q2 = m8(p + 2 * t), q3 = m8(p + 3 * t);
      const [a, d] = split2(vx - r * (DIR[q1][0] + DIR[q2][0]), vy - r * (DIR[q1][1] + DIR[q2][1]), p, q3);
      if (a >= 14 && d >= 14) add([p, q1, q2, q3], [a, r, r, d]);
    }
  }
  for (const sh of out) { sh.pts = roundCorners(sh.raw, R_IN); sh.wet = crossCount(sh.pts); }
  // A hook is only there to finish a turn: it may not take a line around water the plain shapes cross.
  const plainWet = Math.min(...out.filter(sh => sh.bends <= 2).map(sh => sh.wet));
  const res = out.filter(sh => sh.bends <= 2 || sh.wet === plainWet);
  res.oneBend = res.some(sh => sh.bends === 1);
  return res;
}
function shapesOf(a, b) {                              // cached, always from the lower id
  const k = pairKey(a, b); let v = G.segCache.get(k);
  if (!v) { v = a.id < b.id ? linkShapes(a, b) : linkShapes(b, a); G.segCache.set(k, v); }
  return v;
}
// Costs. Crossings first (never spend a tunnel or bridge a shape could avoid, even to save a sharp
// turn), then turns sharper than 90° at a stop, then the player's chosen bend, then extra bends,
// matching lines that share the link, keeping a link's current shape, and turning at a stop at all.
// A right-angle turn at a stop is fine, and cheaper than giving a link a second bend to avoid it.
// A hook costs more than a 135° turn at a stop and less than turning right round: a line that has to turn
// sharply at a stop does so there, in a V, rather than swing a link far out of its way to come in from the
// side; only where it would otherwise run straight back the way it came does a link hook round.
// A turn at a stop is judged by the way the links show beside it too (vs, ve), not only by a short end leg under it.
const K_WET = 10000, K_SHARP = 1000, K_PREF = 12, K_HOOK = 1500, K_TWO = 3, K_SHARE = 2, K_RIGHT = 2, K_KEEP = 1.5, K_TURN = .5;
const bendCost = s => s.bends > 2 ? K_TWO + K_HOOK : s.bends > 1 ? K_TWO : 0;
// Running on top of another line's link (one between a different pair of stops, so it can't be drawn
// as a side-by-side bundle) costs by the length shared: a long shared stretch outweighs an extra bend
// or a sharper turn at a stop, but never a bend the player flipped by hand (K_PREF).
const K_OVER = .1, K_OVER_MAX = 8, OVER_D = GAP * .9, CELL = 80;
function corridors() { return { cells: new Map(), stamp: 0 }; }
function legsOf(s) {
  const out = [];
  for (let i = 0; i < s.seq.length; i++) {
    const [x0, y0] = s.raw[i], [x1, y1] = s.raw[i + 1];
    if (Math.hypot(x1 - x0, y1 - y0) > .5) out.push({ ax: s.seq[i] & 3, x0, y0, x1, y1 });
  }
  return out;
}
function cellsOf(g, f) {
  const pad = OVER_D + 1;
  for (let cx = Math.floor((Math.min(g.x0, g.x1) - pad) / CELL); cx <= Math.floor((Math.max(g.x0, g.x1) + pad) / CELL); cx++)
    for (let cy = Math.floor((Math.min(g.y0, g.y1) - pad) / CELL); cy <= Math.floor((Math.max(g.y0, g.y1) + pad) / CELL); cy++) f(cx + ',' + cy);
}
function addCorridor(O, s, k) {
  for (const g of legsOf(s)) { g.k = k; g.seen = 0; cellsOf(g, c => { let a = O.cells.get(c); if (!a) O.cells.set(c, a = []); a.push(g); }); }
}
function overlap(O, s, k) {
  let tot = 0;
  for (const g of legsOf(s)) {
    const [ux, uy] = DIR[g.ax], nx = -uy, ny = ux, st = ++O.stamp;
    const a0 = ux * g.x0 + uy * g.y0, a1 = ux * g.x1 + uy * g.y1, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    cellsOf(g, c => {
      for (const h of O.cells.get(c) || []) {
        if (h.seen === st || h.ax !== g.ax || h.k === k) continue;
        h.seen = st;
        if (Math.abs(nx * (h.x0 - g.x0) + ny * (h.y0 - g.y0)) > OVER_D) continue;
        const b0 = ux * h.x0 + uy * h.y0, b1 = ux * h.x1 + uy * h.y1;
        tot += Math.max(0, Math.min(hi, Math.max(b0, b1)) - Math.max(lo, Math.min(b0, b1)));
      }
    });
  }
  return tot;
}
const turnCost = (e, s) => { const t = m8(s - e), n = Math.min(t, 8 - t); return n === 0 ? 0 : n === 1 ? K_TURN : n === 2 ? K_RIGHT : K_SHARP * (n - 2); };
const turnAt = (x, y) => Math.max(turnCost(x.en, y.st), turnCost(x.enV, y.stV));   // from link x into link y at their stop
function solveLine(L, st, loop, share, occ, ports) {
  const n = st.length, m = loop ? n : n - 1, C = [];
  for (let i = 0; i < m; i++) {
    const a = st[i], b = st[(i + 1) % n], k = pairKey(a, b), rev = a.id > b.id, list = shapesOf(a, b);
    const pref = list.oneBend && L.flips && L.flips.has(k) ? +L.flips.get(k) : -1, keep = L.keep && L.keep.get(k), sh = share && share.get(k);
    C.push(list.map(s => ({ s, k, a, b,
      st: rev ? m8(s.seq.at(-1) + 4) : s.seq[0], en: rev ? m8(s.seq[0] + 4) : s.seq.at(-1),
      stV: rev ? m8(s.ve + 4) : s.vs, enV: rev ? m8(s.vs + 4) : s.ve,
      c: K_WET * s.wet + bendCost(s) + s.cls * .01 + (pref >= 0 && s.cls !== pref ? K_PREF : 0) + (keep && keep !== s.id ? K_KEEP : 0) + (sh && sh !== s.id ? K_SHARE : 0)
        + (occ ? Math.min(K_OVER_MAX, K_OVER * overlap(occ, s, k)) : 0) })));
  if (ports) for (const list of C) for (const x of list) x.c += portCost(ports, L, x.a, x.st) + portCost(ports, L, x.b, m8(x.en + 4));
  }
  const run = first => {                               // dynamic programming along the chain
    let cost = C[0].map((x, j) => first === undefined || first === j ? x.c : Infinity);
    const back = [];
    for (let i = 1; i < m; i++) {
      const nc = [], nb = [];
      for (const y of C[i]) { let best = Infinity, bj = 0; C[i - 1].forEach((x, j) => { const v = cost[j] + turnAt(x, y); if (v < best) { best = v; bj = j; } }); nc.push(best + y.c); nb.push(bj); }
      cost = nc; back.push(nb);
    }
    let best = Infinity, bj = 0;
    C[m - 1].forEach((y, j) => { const v = cost[j] + (loop ? turnAt(y, C[0][first]) : 0); if (v < best) { best = v; bj = j; } });
    const pick = [bj]; for (let i = m - 2; i >= 0; i--) pick.unshift(back[i][pick[0]]);
    return { best, pick };
  };
  let r;
  if (loop) for (let f = 0; f < C[0].length; f++) { const t = run(f); if (!r || t.best < r.best) r = t; }
  else r = run();
  const links = r.pick.map((j, i) => C[i][j]);
  // a link uses one bridge or tunnel however many times it crosses water between its two stations
  return { links, cross: links.reduce((t, x) => t + (x.s.wet ? 1 : 0), 0) };
}
// Shapes for every live line, in line order; a line leans toward the shapes earlier lines already
// use on a shared link, so bundles stay parallel, and away from running on top of their other links.
// `ov` swaps in a proposed stop list for one line.
function solveAll(ov) {
  const share = new Map(), res = new Map(), list = G.lines.filter(l => !l.closing), occ = corridors(), ports = new Map();
  let cross = 0;
  if (ov && !list.includes(ov.L)) list.push(ov.L);
  for (const L of list) {
    const mine = ov && ov.L === L, st = mine ? ov.st : L.st, loop = mine ? ov.loop : L.loop;
    if (st.length < (loop ? 3 : 2)) continue;
    const r = solveLine(L, st, loop, share, occ, ports);
    res.set(L, r); cross += r.cross;
    for (const x of r.links) {
      if (!share.has(x.k)) { share.set(x.k, x.s.id); addCorridor(occ, x.s, x.k); }
      portOf(ports, x.a, x.st).lines.add(L); portOf(ports, x.b, m8(x.en + 4)).lines.add(L);
    }
  }
  return { res, cross, ports };
}
// Whether line L (null: a new one) can take stops st: not if that spends a bridge or tunnel the player hasn't got,
// or sends more lines out of a station one way than fit (where a saved game already has more, not more than that).
// S: the station the edit is aimed at, shown red with the new links when it's refused.
function editOK(L, st, loop, S) {
  const X = L || { flips: new Map(), keep: new Map(), st: [] }, t = solveAll({ L: X, st, loop });
  const had = new Set(); for (let i = 0; i < X.st.length; i++) if (X.st.length > 1 && (i < X.st.length - 1 || X.loop)) had.add(pairKey(X.st[i], X.st[(i + 1) % X.st.length]));
  const r = t.res.get(X);
  G.tried = r ? r.links.filter(x => !had.has(x.k)) : [];   // the new links, for the red preview
  if (t.cross > G.crossTotal) { noCross(S); return false; }
  for (const [k, P] of t.ports) {
    const was = G.ports && G.ports.get(k), n = P.lines.size;
    if (n > portCap(P.S) && n > (was ? was.lines.size : 0)) { noRoom(P.S, S); return false; }
  }
  return true;
}
const triedPts = () => (G.tried || []).map(x => x.a.id > x.b.id ? x.s.pts.slice().reverse() : x.s.pts);
function noCross(S) {
  sfx('no'); toast(`No ${G.m.cross}s left`); flashItem('cross');
  if (drag && S) { drag.bad = S; drag.badPts = triedPts(); }
}
// How many lines may leave a station the same way. Each has its own lane, and the outer lanes bend in to end under
// the station (laneEnd): past three the outermost would run into the lanes beside them in sight (past four under an
// interchange's larger ring). There's no limit on lines through a station in all. The solver steers a line out of
// a full direction where another shape will do (K_PORT); an edit that can't is refused. Games saved with more keep them.
const PORT_ST = 3, PORT_IX = 4, K_PORT = 3000;
const portCap = S => S.ix ? PORT_IX : PORT_ST;
function portOf(ports, S, d) { const k = S.id + '|' + d; let P = ports.get(k); if (!P) ports.set(k, P = { S, d, lines: new Set() }); return P; }
function portCost(ports, L, S, d) { const P = ports.get(S.id + '|' + d); return P && !P.lines.has(L) && P.lines.size >= portCap(S) ? K_PORT : 0; }
// Refusal: too many lines would leave station P one way. S: the station the edit was aimed at.
function noRoom(P, S) {
  sfx('no');
  if (P.ix) toast(`Only ${PORT_IX} lines can leave an interchange the same way`, 2400);
  else { toast(`Only ${PORT_ST} lines can leave a station the same way; an interchange takes ${PORT_IX}`, 2600); flashItem('ix'); }
  if (drag && S) { drag.bad = S; drag.badPts = triedPts(); }
}
// The shape a line takes from station S toward a free point (the pointer), turning at most 90°
// from the direction it arrives in, and keeping off the water where it can.
function freeShape(S, P, inDir = -1, outDir = -1) {
  let best = null, bc = Infinity;
  for (const s of linkShapes(S, P)) {
    const c = K_WET * s.wet + bendCost(s) + s.cls * .01 + (inDir >= 0 ? Math.max(turnCost(inDir, s.seq[0]), turnCost(inDir, s.vs)) : 0)
      + (outDir >= 0 ? Math.max(turnCost(s.seq.at(-1), outDir), turnCost(s.ve, outDir)) : 0);
    if (c < bc) { bc = c; best = s; }
  }
  return best.pts;
}
// Directions (0-7) along line L's current shapes.
function leaveIdx(L, S, T) { const sh = L.shapeAt && L.shapeAt.get(pairKey(S, T)); return !sh ? -1 : S.id < T.id ? sh.seq[0] : m8(sh.seq.at(-1) + 4); }
function arriveIdx(L, R, S) { const sh = L.shapeAt && L.shapeAt.get(pairKey(R, S)); return !sh ? -1 : R.id < S.id ? sh.seq.at(-1) : m8(sh.seq[0] + 4); }
const leaveDir = (L, S, T) => DIR[Math.max(0, leaveIdx(L, S, T))];
// Lanes. Lines that share a link (the same two stops, the same shape) run side by side in lanes GAP apart, in the
// order laneCmp gives, so they never cross between stops. A lane is its link's shape moved sideways by its place in
// the bundle, its corners concentric arcs round the bundle's (the innermost of radius R_IN), so lanes keep their
// spacing all the way round. Where different links run along the same corridor, their straight legs are moved apart
// as well (spreadLegs), and the lanes leaving a station one way are centred on it. A lane runs straight in to its
// station where its end fits under the station; one further out (the outer pair of three at a station, of four at an
// interchange) bends in by 45° at the station's edge (laneEnd). Under the station a line's lanes either side are
// joined straight across. So a line keeps its full width all the way, never tapers, and vanishes only under its own
// stations. At most PORT_ST lines leave a station the same way (PORT_IX at an interchange).
const R_IN = 10;
// Which way a turn from direction a to b goes: 1 right (clockwise on screen), -1 left, 0 none or straight back.
const turnSide = (a, b) => { const t = m8(b - a); return t === 0 || t === 4 ? 0 : t < 4 ? 1 : -1; };
// A link's lanes are laid out from its legs: each leg a direction u and a sideways offset t (to the right of u).
// lanePoly gives the lane's corners (where consecutive legs' offset lines meet) from port point to port point.
function lanePoly(legs, P0, P1) {
  const out = [P0];
  for (let k = 1; k < legs.length; k++) {
    const g = legs[k - 1], h = legs[k], cr = g.u[0] * h.u[1] - g.u[1] * h.u[0];
    if (Math.abs(cr) < 1e-6) continue;                 // no turn: the same line goes on
    const t = ((h.p[0] - g.p[0]) * h.u[1] - (h.p[1] - g.p[1]) * h.u[0]) / cr;
    out.push([g.p[0] + g.u[0] * t, g.p[1] + g.u[1] * t]);
  }
  out.push(P1);
  return out;
}
// The legs of a link's lane, raw from its lower-id stop A to B: offset `off` in its bundle, each leg moved a further
// shift[k] to the right (where it shares its corridor with other links).
function laneLegs(raw, off, shift) {
  const legs = [];
  for (let k = 0; k + 1 < raw.length; k++) {
    const dx = raw[k + 1][0] - raw[k][0], dy = raw[k + 1][1] - raw[k][1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, t = off + shift[k];
    legs.push({ u: [ux, uy], p: [raw[k][0] - uy * t, raw[k][1] + ux * t] });
  }
  return legs;
}
// Corridors. Straight legs of different links that run along the same line (parallel, overlapping, closer than their
// lanes allow) are spread apart as a bundle's lanes are. They keep the order they come in; two that leave a stop the
// same way go the way they part, the one that turns off first on the side it turns to. Each moves as little as it
// can, the longer the leg the less, so a long run stays put and a short one steps aside. A leg's lanes all move
// together, so its corners stay concentric. Sets B.shift: for each leg of each bundle, how far its lanes move to
// the right of the way the link runs from B.A to B.B.
function spreadLegs(list) {
  const legs = [];
  for (const b of list) {
    const raw = b.sh.raw, seq = b.sh.seq, m = seq.length;
    b.shift = new Array(m).fill(0);
    for (let k = 0; k < m; k++) {
      const ax = seq[k] & 3, [ux, uy] = DIR[ax], p = raw[k], q = raw[k + 1], a0 = ux * p[0] + uy * p[1], a1 = ux * q[0] + uy * q[1];
      // the stop at each end of the leg (if it's the link's first or last), the way the link leaves it, how far
      // the leg runs from it and which way the link turns at the leg's far end
      const at = [];
      if (k === 0) at.push({ S: b.A, dir: seq[0], dist: Math.abs(a1 - a0), turn: m > 1 ? turnSide(seq[0], seq[1]) : 0 });
      if (k === m - 1) at.push({ S: b.B, dir: m8(seq[k] + 4), dist: Math.abs(a1 - a0), turn: m > 1 ? turnSide(m8(seq[k] + 4), m8(seq[k - 1] + 4)) : 0 });
      legs.push({ b, k, ax, sgn: seq[k] < 4 ? 1 : -1, c: -uy * p[0] + ux * p[1], lo: Math.min(a0, a1), hi: Math.max(a0, a1), hw: (b.n - 1) / 2 * GAP, w: Math.abs(a1 - a0) + 4, at });
    }
  }
  const pairs = [];
  for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
    const g = legs[i], h = legs[j];
    if (g.ax !== h.ax || g.b === h.b || Math.min(g.hi, h.hi) - Math.max(g.lo, h.lo) < 1) continue;
    const need = g.hw + h.hw + GAP;
    if (Math.abs(g.c - h.c) >= need + 2 * GAP) continue;      // too far apart to ever meet
    let left = g.c < h.c - .5 ? -1 : g.c > h.c + .5 ? 1 : 0;
    if (!left) {
      // one line: if they leave a stop together, the way they part decides (looking out from that stop)
      const x = g.at.find(e => h.at.some(f => f.S === e.S && f.dir === e.dir)), y = x && h.at.find(f => f.S === x.S && f.dir === x.dir);
      if (x) {
        if (Math.abs(x.dist - y.dist) > .5) { const f = x.dist < y.dist ? x : y; if (f.turn) left = f === x ? f.turn : -f.turn; }
        if (!left) left = x.turn - y.turn;
        if (left && (x.dir & 3) !== x.dir) left = -left;    // looking out the other way along the axis
      }
      if (!left) left = g.b.k < h.b.k ? -1 : 1;
    }
    pairs.push(left < 0 ? { l: g, r: h, need } : { l: h, r: g, need });
  }
  // the legs leaving each stop the same way (a port), kept centred on the stop so its lanes fit under it
  const ports = new Map();
  for (const g of legs) for (const e of g.at) {
    const key = e.S.id + '|' + e.dir; let P = ports.get(key);
    if (!P) { const [ux, uy] = DIR[g.ax]; ports.set(key, P = { c: -uy * e.S.x + ux * e.S.y, legs: [] }); }
    P.legs.push(g);
  }
  for (const g of legs) { g.pos = g.c; g.pull = 0; g.np = 0; }
  for (let it = 0; it < 80; it++) {
    let worst = 0;
    for (const P of pairs) {
      const d = P.need - (P.r.pos - P.l.pos);
      if (d <= .01) continue;
      worst = Math.max(worst, d);
      const wl = P.l.w, wr = P.r.w;
      P.l.pos -= d * wr / (wl + wr); P.r.pos += d * wl / (wl + wr);
    }
    if (it >= 60) { if (worst < .05) break; continue; }   // the last rounds only keep legs apart
    for (const P of ports.values()) {
      let lo = Infinity, hi = -Infinity;
      for (const g of P.legs) { lo = Math.min(lo, g.pos - g.hw); hi = Math.max(hi, g.pos + g.hw); }
      for (const g of P.legs) { g.pull += P.c - (lo + hi) / 2; g.np++; }
    }
    for (const g of legs) if (g.np) { g.pos += g.pull / g.np * .5; g.pull = 0; g.np = 0; }
  }
  for (const g of legs) g.b.shift[g.k] = g.sgn * (g.pos - g.c);
}
// How a lane ends at station S. A lane whose end fits under the station runs straight in. The outer pair of three at a
// station (of four at an interchange), or one that won't fit, bends in by 45°, a tight corner (R_BEND) about where it
// reaches the station's edge, and ends under the station: it keeps its full width, and where it crosses the lanes
// inside it that is out of sight. u: the way the lane leaves S; p: a point on the lane's line; tmax: how far out
// along u the lane runs straight. Returns the lane's last points, the innermost first.
const R_BEND = 8, endCache = new Map();
function laneEnd(S, u, p, tmax) {
  const n = [-u[1], u[0]], o = n[0] * (p[0] - S.x) + n[1] * (p[1] - S.y), hi = clamp(tmax, 0, 30);
  const key = S.id + S.shape + (S.ix ? 'x' : '') + S.x.toFixed(1) + S.y.toFixed(1) + u[0].toFixed(3) + u[1].toFixed(3) + o.toFixed(2) + hi.toFixed(1);
  let r = endCache.get(key);
  if (!r) { if (endCache.size > 4000) endCache.clear(); endCache.set(key, r = laneEndOf(S, u, n, o, hi)); }
  return r.map(q => q.slice());
}
function laneEndOf(S, u, n, o, hi) {
  const at = t => [S.x + n[0] * o + u[0] * t, S.y + n[1] * o + u[1] * t];
  if (Math.abs(o) < GAP * (S.ix ? 1.2 : .8)) {     // an inner lane: straight in if it fits (the outer pair always bends)
    // the end nearest across from the middle that's deep enough under the station, on the lane's own side of it if
    // it can be (one past the middle makes trains double back under the station)
    for (let k = 0; k <= 16; k++) { const t = k <= 8 ? k : 8 - k; if (t <= hi && coverAt(S, ...at(t)) >= LW / 2 + .3) return [at(t)]; }
  }
  const sg = o > 0 ? -1 : 1, w = [(sg * n[0] - u[0]) * Math.SQRT1_2, (sg * n[1] - u[1]) * Math.SQRT1_2];
  // inside this (toward the middle) the lane is over the next lane in: anything of it there must be under the station
  const lim = Math.abs(o) - GAP + LW / 2, inner = (x, y) => -sg * (n[0] * (x - S.x) + n[1] * (y - S.y)) <= lim;
  const bentAt = a => {                                // the lane bent at t = a, ending as deep under S as it goes
    const K = at(a);
    let bs = .5, bc = -Infinity;
    for (let q = .5; q <= 30; q += .5) { const c = coverAt(S, K[0] + w[0] * q, K[1] + w[1] * q); if (c > bc + .01) { bc = c; bs = q; } }
    return [at(a + 12), K, [K[0] + w[0] * bs, K[1] + w[1] * bs]];
  };
  const shown = V => {                                 // how much of the bent part shows over the lanes inside it
    const P = roundCorners(V, [0, R_BEND, 0]), h = LW / 2, E = P.at(-1);
    let bad = 0;
    const look = (x, y) => { if (inner(x, y) && coverAt(S, x, y) < 0) bad++; };
    for (let k = 0; k + 1 < P.length; k++) {
      const [ax, ay] = P[k], [bx, by] = P[k + 1], l = Math.hypot(bx - ax, by - ay); if (l < 1e-6) continue;
      const dx = (bx - ax) / l, dy = (by - ay) / l, m = Math.ceil(l / .5);
      for (let i = 0; i <= m; i++) { const cx = ax + dx * l * i / m, cy = ay + dy * l * i / m; for (let v = -h; v <= h + 1e-6; v += .5) look(cx - dy * v, cy + dx * v); }
    }
    const [dx, dy] = w;
    for (let th = -90; th <= 90; th += 15) { const c = Math.cos(th * Math.PI / 180), s2 = Math.sin(th * Math.PI / 180); for (const r of [h / 2, h]) look(E[0] + (dx * c - dy * s2) * r, E[1] + (dy * c + dx * s2) * r); }
    return bad;
  };
  // from where the lane's middle reaches the station's edge, move the corner in until nothing of it shows
  let a0 = -1;
  for (let t = hi; t >= 0; t -= .5) if (coverAt(S, ...at(t)) >= 0) { a0 = t; break; }
  if (a0 < 0) a0 = hi;
  let best = null, fewest = Infinity;
  for (let a = a0; a >= 0; a -= .5) {
    const V = bentAt(a), bad = shown(V);
    if (bad < fewest) { fewest = bad; best = V; }
    if (!bad) break;
  }
  return [best[2], best[1]];
}
// Lane `off` (half: the bundle's outermost lane) of bundle B, from under B.A to under B.B, corners rounded concentric.
function bundleLane(B, off, half) {
  const raw = B.sh.raw, legs = laneLegs(raw, off, B.shift), g = legs.at(-1), e = raw.at(-1);
  const t = (e[0] - g.p[0]) * g.u[0] + (e[1] - g.p[1]) * g.u[1];
  const V = lanePoly(legs, legs[0].p, [g.p[0] + g.u[0] * t, g.p[1] + g.u[1] * t]), V0 = V[0], V1 = V.at(-1);
  // a leg too short for a lane this far out folds back on itself: drop the corner (or the port) it folds over
  for (let it = 0; it < 6 && V.length > 2; it++) {
    let k = -1;
    for (let i = 1; i + 1 < V.length; i++) {
      const ax = V[i][0] - V[i - 1][0], ay = V[i][1] - V[i - 1][1], bx = V[i + 1][0] - V[i][0], by = V[i + 1][1] - V[i][1];
      if (ax * bx + ay * by < -.5 * Math.hypot(ax, ay) * Math.hypot(bx, by)) { k = i; break; }
    }
    if (k < 0) break;
    if (k === 1) V.splice(0, 1); else if (k === V.length - 2) V.splice(V.length - 1, 1);
    else V.splice(k, 2, [(V[k][0] + V[k + 1][0]) / 2, (V[k][1] + V[k + 1][1]) / 2]);
  }
  // each end straight in, or bent in at the station's edge (left as it is where a short leg folded)
  const m = V.length, along = (S, u, q) => (q[0] - S.x) * u[0] + (q[1] - S.y) * u[1], uA = legs[0].u, uB = [-g.u[0], -g.u[1]];
  const eA = V[0] !== V0 ? [V[0]] : laneEnd(B.A, uA, legs[0].p, m > 2 ? along(B.A, uA, V[1]) - 8 : along(B.A, uA, V[m - 1]) / 2);
  const eB = V.at(-1) !== V1 ? [V.at(-1)] : laneEnd(B.B, uB, g.p, m > 2 ? along(B.B, uB, V[m - 2]) - 8 : along(B.B, uB, V[0]) / 2);
  const mid = V.slice(1, -1), P = [...eA, ...mid, ...eB.slice().reverse()];
  const R = [...eA.map((_, i) => i ? R_BEND : 0), ...mid.map(() => [R_IN + half - off, R_IN + half + off]), ...eB.map((_, i) => i ? R_BEND : 0).reverse()];
  return roundCorners(P, R);
}
// How far out a station is drawn.
const stR = S => S.ix ? ST_R + IX_PAD : ST_R;

// ---------- lines & paths ----------
const valid = L => !L.closing && L.st.length >= (L.loop ? 3 : 2);
// A line's path: its links end to end, each from the port it leaves to the port it reaches, so a train crosses
// from one lane to the next under the station between them. HX, HY, HC: the same path with each link moved to
// start where the one before it ends, so those crossings take no length; trains face along it (headingAt), and
// so keep facing the way their lanes run while they cross. hwrap: how far that moves the first link round a loop.
function buildPath(L, segs) {
  const X = [], Y = [], HX = [], HY = [], stopIdx = [];
  let sx = 0, sy = 0;
  segs.forEach((s, i) => {
    stopIdx.push(X.length);
    if (i) { const p = segs[i - 1].pts.at(-1); sx += p[0] - s.pts[0][0]; sy += p[1] - s.pts[0][1]; }
    for (const p of s.pts) { X.push(p[0]); Y.push(p[1]); HX.push(p[0] + sx); HY.push(p[1] + sy); }
  });
  if (!L.loop) stopIdx.push(X.length - 1);
  const C = new Float64Array(X.length), HC = new Float64Array(X.length);
  for (let k = 1; k < X.length; k++) { C[k] = C[k - 1] + Math.hypot(X[k] - X[k - 1], Y[k] - Y[k - 1]); HC[k] = HC[k - 1] + Math.hypot(HX[k] - HX[k - 1], HY[k] - HY[k - 1]); }
  const hwrap = [sx + X.at(-1) - X[0], sy + Y.at(-1) - Y[0]];
  return { X, Y, C, HX, HY, HC, hwrap, total: C[C.length - 1], stopD: stopIdx.map(i => C[i]), st: L.st.slice(), loop: L.loop };
}
function pointAt(P, d) {
  const C = P.C, n = C.length;
  d = clamp(d, 0, P.total);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (C[m] <= d) lo = m; else hi = m; }
  const l = C[hi] - C[lo] || 1, t = (d - C[lo]) / l;
  const tx = (P.X[hi] - P.X[lo]) / l, ty = (P.Y[hi] - P.Y[lo]) / l;
  return { x: P.X[lo] + (P.X[hi] - P.X[lo]) * t, y: P.Y[lo] + (P.Y[hi] - P.Y[lo]) * t, tx, ty };
}
function project(P, q) {
  let best = 1e18, bd = 0, btx = 1, bty = 0;
  for (let k = 0; k < P.X.length - 1; k++) {
    const ax = P.X[k], ay = P.Y[k], dx = P.X[k + 1] - ax, dy = P.Y[k + 1] - ay, l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const t = clamp(((q.x - ax) * dx + (q.y - ay) * dy) / l2, 0, 1), px = ax + dx * t, py = ay + dy * t, d2 = (q.x - px) ** 2 + (q.y - py) ** 2;
    if (d2 < best) { const l = Math.sqrt(l2); best = d2; bd = P.C[k] + l * t; btx = dx / l; bty = dy / l; }
  }
  return { d: bd, tx: btx, ty: bty, dist: Math.sqrt(best) };
}
function trainPos(T) { const q = pointAt(T.line.path, T.d); return { x: q.x + T.vis.x, y: q.y + T.vis.y, tx: q.tx, ty: q.ty }; }
// A car's heading: the chord between points half a car either side of it, as if it rode on two bogies.
// It swings round bends, turns at stops and lane changes in bundles smoothly instead of snapping
// to each short piece of the path.
function headingAt(P, d) {
  const h = TLEN * .6, C = P.C, HC = P.HC, n = C.length, ht = HC[n - 1];
  d = P.loop ? ((d % P.total) + P.total) % P.total : clamp(d, 0, P.total);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (C[m] <= d) lo = m; else hi = m; }
  const e = HC[lo] + (HC[hi] - HC[lo]) * clamp((d - C[lo]) / (C[hi] - C[lo] || 1), 0, 1);
  const at = x => {                                     // a point on the H path, x along it; a loop's goes on round
    let w = 0;
    if (P.loop && ht > 0) { w = Math.floor(x / ht); x -= w * ht; } else x = clamp(x, 0, ht);
    let a = 0, b = n - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (HC[m] <= x) a = m; else b = m; }
    const t = clamp((x - HC[a]) / (HC[b] - HC[a] || 1), 0, 1);
    return [P.HX[a] + (P.HX[b] - P.HX[a]) * t + w * P.hwrap[0], P.HY[a] + (P.HY[b] - P.HY[a]) * t + w * P.hwrap[1]];
  };
  const a = at(e - h), b = at(e + h), dx = b[0] - a[0], dy = b[1] - a[1];
  if (dx * dx + dy * dy > 1e-4) return Math.atan2(dy, dx);
  const q = pointAt(P, d); return Math.atan2(q.ty, q.tx);
}

// The stop line L calls at after cur, going on away from prev (null at the end of the line).
function nextStop(L, prev, cur) {
  const st = L.st, n = st.length, i = st.indexOf(cur), at = j => L.loop ? st[((j % n) + n) % n] : st[j];
  if (i < 0) return null;
  if (at(i - 1) === prev) return at(i + 1) || null;
  if (at(i + 1) === prev) return at(i - 1) || null;
  return null;
}
// Of two lines sharing link A->B (A has the lower id), which belongs further right of A->B (positive: L1). Follow
// both on past B, and back past A, while they keep sharing links, to the stop where they part: the one that turns
// further right there going on, or comes in from further right coming back, takes the right, so they part without
// crossing; the nearer parting decides. Lines that never part keep their G.lines order, read the way F (the bundle's
// first line) runs, so they keep the same order all along the stretch they share.
function laneCmp(L1, L2, A, B, F) {
  const part = (from, to) => {
    let prev = from, cur = to;
    for (let k = 0; k < 64; k++) {
      const n1 = nextStop(L1, prev, cur), n2 = nextStop(L2, prev, cur);
      const s1 = n1 && L1.shapeAt.get(pairKey(cur, n1)), s2 = n1 && L2.shapeAt.get(pairKey(cur, n1));
      if (n1 && n1 === n2 && s1 && s2 && s1.id === s2.id) {
        prev = cur; cur = n1; if (cur === to) return null; continue;
      }
      if (!n1 && !n2) return null;
      const d = DIR[Math.max(0, arriveIdx(L1, prev, cur))];
      const turn = (L, nx) => {
        if (!nx) return 0;
        const v = leaveDir(L, cur, nx), cx = nx.x - cur.x, cy = nx.y - cur.y, cl = Math.hypot(cx, cy) || 1;
        return d[0] * (v[1] + .5 * cy / cl) - d[1] * (v[0] + .5 * cx / cl);
      };
      const t = turn(L1, n1) - turn(L2, n2);
      return Math.abs(t) > 1e-6 ? { t, k } : null;
    }
    return null;
  };
  const f = part(A, B), b = part(B, A);
  if (f && (!b || f.k <= b.k)) return Math.sign(f.t);
  if (b) return -Math.sign(b.t);
  const i = F.st.indexOf(A), n = F.st.length, runsAB = F.st[F.loop ? (i + 1) % n : i + 1] === B;
  return (G.lines.indexOf(L1) - G.lines.indexOf(L2)) * (runsAB ? 1 : -1);
}
// A loop's one T: at the stop where it was closed, square to the line and pointing out of the bend,
// snapped to the nearest 45°; placeStubs turns it further if that way is taken.
function loopTee(L, segs) {
  const st = L.st, n = st.length, A = st[0];
  const bx = A.x, by = A.y;
  const u1 = leaveDir(L, A, st[1]), u2 = leaveDir(L, A, st[n - 1]);
  let tx = u1[0] - u2[0], ty = u1[1] - u2[1], tl = Math.hypot(tx, ty);
  if (tl < .1) { tx = u1[0]; ty = u1[1]; tl = 1; }
  let nx = -ty / tl, ny = tx / tl;
  const sx = u1[0] + u2[0], sy = u1[1] + u2[1];
  let out = -(nx * sx + ny * sy);                      // away from the inside of the bend
  if (Math.abs(out) < .05) {                           // straight through: away from the loop's middle
    let cx = 0, cy = 0; for (const S of st) { cx += S.x / n; cy += S.y / n; }
    out = nx * (A.x - cx) + ny * (A.y - cy);
  }
  if (out < 0) { nx = -nx; ny = -ny; }
  return { L, end: 'loop', S: A, p0: [bx, by], a: dirOf(nx, ny), u1, u2 };
}
// Line ends and loops get a T (a tail with a bar) that players grab. A line end's T carries straight
// on from its line; a loop's T points out of the bend. Every T points along one of the eight 45°
// directions, and none may touch a line, another T or another station: where its own way is taken,
// it turns 45° at a time, leaning toward the side of the bundle its line sits on. Where every way is
// taken (a crowded stop), it goes the way least of it is covered.
const STUB_COST = [0, 1, 3, 8], T_CLEAR = GAP + .4, T_BAR = 9, T_FROM = ST_R + 3, T_STEP = 3;
const dirOf = (x, y) => m8(Math.round(Math.atan2(y, x) / (Math.PI / 4)));
// A T as two segments, the shaft beyond the station and the bar across its tip, plus points along both
// every few pixels (how much of a T is covered is counted at these). At an interchange, whose ring is wider
// (by IX_PAD), the whole T sits that much further out, so as much of its shaft shows as anywhere else.
function teeParts(p0, k, len = HANDLE, ext = 0) {
  const [ux, uy] = DIR[k], tip = [p0[0] + ux * (len + ext), p0[1] + uy * (len + ext)];
  const parts = [[[p0[0] + ux * (T_FROM + ext), p0[1] + uy * (T_FROM + ext)], tip], [[tip[0] - uy * T_BAR, tip[1] + ux * T_BAR], [tip[0] + uy * T_BAR, tip[1] - ux * T_BAR]]];
  const pts = [];
  for (const [p, q] of parts) {
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / T_STEP));
    for (let i = 0; i <= n; i++) pts.push([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]);
  }
  return { k, tip, parts, pts };
}
// How much of T lies too near the segments in segs: the depth past T_CLEAR at each point, summed.
function teeCover(T, segs) {
  let c = 0;
  for (const [x, y] of T.pts) {
    let d = T_CLEAR;
    for (const [p, q] of segs) d = Math.min(d, distSeg(x, y, p[0], p[1], q[0], q[1]));
    c += T_CLEAR - d;
  }
  return c * T_STEP;
}
function placeStubs(reqs) {
  // everything a T must keep clear of: every link of every line, and the stations
  const legs = [];
  for (const L of G.lines) if (valid(L) && !L.closing) for (const g of L.segs) for (let i = 0; i < g.pts.length - 1; i++) {
    const a = g.pts[i], b = g.pts[i + 1];
    legs.push({ a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
  }
  const placed = [];
  const clash = (S, T) => {     // how much of T is covered by lines, placed Ts and other stations
    const R = HANDLE + 2 * ST_R + T_BAR + T_CLEAR, cx = T.tip[0], cy = T.tip[1], near = [];
    for (const g of legs) if (!(g.x1 < cx - R || g.x0 > cx + R || g.y1 < cy - R || g.y0 > cy + R)) near.push([g.a, g.b]);
    for (const o of placed) if (Math.abs(o.tip[0] - cx) < 2 * R && Math.abs(o.tip[1] - cy) < 2 * R) near.push(...o.parts);
    let c = teeCover(T, near);
    for (const Q of G.stations) if (Q !== S && Math.abs(Q.x - cx) < R + stR(Q) && Math.abs(Q.y - cy) < R + stR(Q))
      for (const [x, y] of T.pts) c += Math.max(0, stR(Q) + 5 - Math.hypot(Q.x - x, Q.y - y)) * T_STEP;
    return c;
  };
  const byS = new Map();
  for (const r of reqs) { if (!byS.has(r.S)) byS.set(r.S, []); byS.get(r.S).push(r); }
  // stations with the most Ts choose first, then in a fixed order so a T doesn't flicker between redraws
  const groups = [...byS].sort((x, y) => y[1].length - x[1].length || x[0].id - y[0].id);
  for (const [S, rs] of groups) {
    for (const r of rs) {
      // which side of its bundle the line runs on (where its lane would meet the station)
      const [ux, uy] = DIR[r.a], q = r.p0, side = r.end === 'loop' ? 0 : Math.sign(ux * (q[1] - S.y) - uy * (q[0] - S.x)), ext = stR(S) - ST_R;
      r.opts = [];
      for (let k = 0; k < 8; k++) {
        const t = m8(k - r.a), dev = Math.min(t, 8 - t);
        if (dev === 4) continue;                       // never back along its own line or into its loop
        // full length if any way is clear; a shorter T only where every way is taken at full length
        for (const len of [HANDLE, HANDLE * .72]) {
          const T = teeParts(r.p0, k, len, ext);
          T.c = STUB_COST[dev] + (dev && side && (t < 4 ? 1 : -1) !== side ? .4 : 0) + (len < HANDLE ? 20 : 0);
          T.hit = clash(S, T);
          r.opts.push(T);
        }
      }
      r.opts.sort((x, y) => (x.hit > .01) - (y.hit > .01) || x.c - y.c || x.hit - y.hit);
    }
    // the cheapest set of clear directions for this stop's Ts; failing that, the least overlap
    const order = rs.slice().sort((x, y) => x.opts.filter(o => o.hit <= .01).length - y.opts.filter(o => o.hit <= .01).length);
    const pick = []; let best = null, bc = Infinity;
    const between = T => pick.length ? teeCover(T, pick.flatMap(o => o.parts)) : 0;
    const dfs = (i, c) => {
      if (c >= bc) return;
      if (i === order.length) { bc = c; best = pick.slice(); return; }
      for (const o of order[i].opts) {
        if (pick.some(q => q.k === o.k)) continue;
        if (order.length > 4 && o.c >= 20) continue;          // keep a crowded stop's search small
        const hit = o.hit + between(o);
        pick.push(o); dfs(i + 1, c + o.c + 1000 * hit); pick.pop();
      }
    };
    dfs(0, 0);
    order.forEach((r, i) => {
      const T = best ? best[i] : r.opts[0], [ux, uy] = DIR[T.k];
      placed.push(T);
      const h = { end: r.end, x: r.p0[0], y: r.p0[1], ux, uy, tx: T.tip[0], ty: T.tip[1] };
      if (r.end === 'loop') { h.u1 = r.u1; h.u2 = r.u2; }
      r.L.hd.push(h);
    });
  }
}
function rebuildAll() {
  const old = new Map();
  for (const T of G.trains) if (!T.line.closing && T.line.path) { const q = trainPos(T); old.set(T, { x: q.x, y: q.y, hx: q.tx * T.dir, hy: q.ty * T.dir, at: T.state === 'dwell' ? T.line.path.st[T.at] : null }); }
  const solved = solveAll(); G.usedX = solved.cross; G.ports = solved.ports;
  for (const L of G.lines) {
    const r = solved.res.get(L); if (!r) continue;
    L.shapeAt = new Map(r.links.map(x => [x.k, x.s])); L.keep = new Map(r.links.map(x => [x.k, x.s.id]));
  }
  const act = G.lines.filter(valid), groups = new Map();
  const gk = (L, a, b) => { const k = pairKey(a, b); return k + ':' + L.shapeAt.get(k).id; };
  const seqOf = L => L.loop ? [...L.st, L.st[0]] : L.st;
  const ends = new Map();
  for (const L of act) { const s = seqOf(L); for (let i = 0; i < s.length - 1; i++) { const k = gk(L, s[i], s[i + 1]); if (!groups.has(k)) { groups.set(k, []); ends.set(k, s[i].id < s[i + 1].id ? [s[i], s[i + 1]] : [s[i + 1], s[i]]); } groups.get(k).push(L); } }
  for (const [k, arr] of groups) {
    if (arr.length < 2) continue;
    const [A, B] = ends.get(k), F = arr.reduce((f, L) => G.lines.indexOf(L) < G.lines.indexOf(f) ? L : f);
    arr.sort((x, y) => laneCmp(x, y, A, B, F));
  }
  const bun = new Map();
  for (const [k, arr] of groups) { const [A, B] = ends.get(k); bun.set(k, { k, A, B, sh: arr[0].shapeAt.get(pairKey(A, B)), arr, n: arr.length, lanes: new Map() }); }
  spreadLegs([...bun.values()]);
  const stubs = [];
  for (const L of G.lines) {
    if (L.closing) continue;
    if (!valid(L)) { L.segs = []; L.joins = []; L.hd = []; continue; }
    const s = seqOf(L), segs = [];
    for (let i = 0; i < s.length - 1; i++) {
      const a = s[i], b = s[i + 1], B = bun.get(gk(L, a, b)), j = B.arr.indexOf(L);
      if (!B.lanes.has(j)) B.lanes.set(j, bundleLane(B, (j - (B.n - 1) / 2) * GAP, (B.n - 1) / 2 * GAP));
      const pts = a === B.A ? B.lanes.get(j) : B.lanes.get(j).slice().reverse();
      // a lane is dotted only where its link spends a bridge or tunnel, not where it just brushes a shore
      segs.push({ a, b, pts, parts: B.sh.wet ? wetParts(pts) : [{ pts, wet: false }], hstamp: -1, holes: [] });
    }
    // under each stop the line goes on through, its lanes either side are joined straight across
    L.joins = [];
    for (let i = 0; i < segs.length - (L.loop ? 0 : 1); i++) {
      const p = segs[i].pts.at(-1), q = segs[(i + 1) % segs.length].pts[0];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > .05) L.joins.push({ pts: [p, q], parts: [{ pts: [p, q], wet: false }], hstamp: G.stations.length, holes: [] });
    }
    L.segs = segs;
    const sig = segs.map(g => g.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')).join('|') + (L.loop ? 'L' : '');
    if (sig !== L.sig) { L.sig = sig; L.path = buildPath(L, segs); L.changed = true; }
    L.hd = [];
    if (!L.loop) {
      // A T starts where its lane ends, less what a link snapped dead straight (SNAP) is set off the station: that
      // offset is only there to hide under the stop, and a T beyond it would sit off the station's middle.
      const endAt = (S, g, q) => {
        const B = bun.get(gk(L, g.a, g.b)), r = S === B.A ? B.sh.raw[0] : B.sh.raw.at(-1);
        return [q[0] - (r[0] - S.x), q[1] - (r[1] - S.y)];
      };
      const n = L.st.length, g0 = segs[0], g1 = segs[segs.length - 1];
      stubs.push({ L, end: 'head', S: L.st[0], p0: endAt(L.st[0], g0, g0.pts[0]), a: m8(leaveIdx(L, L.st[0], L.st[1]) + 4) });
      stubs.push({ L, end: 'tail', S: L.st[n - 1], p0: endAt(L.st[n - 1], g1, g1.pts.at(-1)), a: m8(leaveIdx(L, L.st[n - 1], L.st[n - 2]) + 4) });
    } else stubs.push(loopTee(L, segs));
  }
  placeStubs(stubs);
  for (const T of G.trains) if (T.line.changed && old.has(T)) remap(T, old.get(T));
  for (const L of G.lines) L.changed = false;
  G.routesDirty = true; hudDirty = true;
}
function remap(T, o) {
  const P = T.line.path;
  if (T.state === 'dwell' && o.at) {
    const i = P.st.indexOf(o.at);
    if (i >= 0) { T.at = i; T.d = P.stopD[i]; setVis(T, o); return; }
  }
  const pr = project(P, o);
  T.d = pr.d; T.dir = (pr.tx * o.hx + pr.ty * o.hy) >= 0 ? 1 : -1;
  if (T.state === 'dwell') { T.state = 'move'; T.v = 0; }
  assignNext(T); setVis(T, o);
}
function setVis(T, o) { const q = pointAt(T.line.path, T.d); T.vis = { x: o.x - q.x, y: o.y - q.y }; }
function assignNext(T) {
  const P = T.line.path, n = P.st.length;
  if (T.dir > 0) {
    let i = P.stopD.findIndex((d, k) => k < n && d > T.d + .01);
    if (i < 0 || i >= n) i = P.loop ? 0 : n - 1;
    T.tgt = i;
  } else {
    let i = -1;
    for (let k = n - 1; k >= 0; k--) if (P.stopD[k] < T.d - .01) { i = k; break; }
    if (i < 0) { if (P.loop) { T.d += P.total; i = n - 1; } else i = 0; }
    T.tgt = i;
  }
}
function newLine(st) {
  const used = new Set(G.lines.filter(l => !l.closing).map(l => l.ci));   // a deleted line gives up its colour at once
  let ci = -1; for (let i = 0; i < G.linesOwned; i++) if (!used.has(i)) { ci = i; break; }
  if (ci < 0) return null;
  const L = { id: G.nid++, ci, st: st.slice(), loop: false, flips: new Map(), keep: new Map(), shapeAt: new Map(), segs: [], hd: [], path: null, closing: false, sig: '' };
  G.lines.push(L); rebuildAll(); sfx('line'); return L;
}
function freeColor() { const used = new Set(G.lines.filter(l => !l.closing).map(l => l.ci)); for (let i = 0; i < G.linesOwned; i++) if (!used.has(i)) return i; return -1; }
function closeLine(L) {
  const mine = G.trains.filter(t => t.line === L);
  if (!L.path || !mine.length) { removeLine(L); rebuildAll(); return; }
  L.closing = true;
  // what its trains still have to drive stays on the map, faded (see ghostSegs), until they have gone
  L.segs = []; L.hd = [];
  for (const T of mine) { if (!T.leaving) T.leaving = 'stock'; T.plan = null; }   // each finishes at its next stop
  rebuildAll();
}
function removeLine(L) { const i = G.lines.indexOf(L); if (i >= 0) G.lines.splice(i, 1); hudDirty = true; G.routesDirty = true; }

// ---------- trains ----------
// Which way a train set down on a line at distance d first heads (+1 or -1 along the path): towards the stop on
// the line closest to overflowing, if any is overcrowded; otherwise towards the nearest stop, along the line,
// with riders waiting (the busier one if two are as near); null if no stop has anyone. It only picks the heading:
// from there the train calls at the stops on its way and turns at the ends like any other. The stop it stands
// at, if any, is left out, since it boards there first whichever way it faces.
function startDir(P, d) {
  const n = P.st.length; let best = null;
  for (let k = 0; k < n; k++) {
    const S = P.st[k], oc = S.oc > 0 ? S.oc : 0, w = S.wait.length;
    if (!oc && !w) continue;
    for (const dir of [1, -1]) {
      let gap = (P.stopD[k] - d) * dir;
      if (P.loop) gap = ((gap % P.total) + P.total) % P.total;
      if (gap <= .01 || (P.loop && gap >= P.total - .01)) continue;
      if (!best || oc > best.oc || (oc === best.oc && (gap < best.gap - .01 || (gap < best.gap + .01 && w > best.w)))) best = { oc, gap, w, dir };
    }
  }
  return best && best.dir;
}
// A train waiting at a stop faces the way startDir sends it, as if it had just come in from the other side. At
// either end of a line it faces off the end (at the first stop its carriages trail back along the line rather
// than off its end), and leaving, it turns round like any other (depart).
function dwellDir(P, i) {
  const n = P.st.length;
  if (!P.loop && i === 0) return -1;
  if (!P.loop && i === n - 1) return 1;
  return startDir(P, P.stopD[i]) || 1;
}
function mkTrain(L, i) {
  const P = L.path;
  return { id: G.nid++, line: L, d: P.stopD[i], dir: dwellDir(P, i), v: 0, state: 'dwell', at: i, tgt: i, dwT: 0, act: .2, cars: 0, pax: [], vis: { x: 0, y: 0 }, leaving: null };
}
function addTrainAt(L, p) {
  const P = L.path, pr = project(P, p);
  const T = { id: G.nid++, line: L, d: pr.d, dir: startDir(P, pr.d) || 1, v: 0, state: 'move', at: 0, tgt: 0, dwT: 0, act: 0, cars: 0, pax: [], vis: { x: 0, y: 0 }, leaving: null };
  assignNext(T); G.trains.push(T); hudDirty = true; return T;
}
const cap = T => CAR * (1 + T.cars);
// Room left once carriages already pulled off (still coupled until the next stop) have gone.
const capLeft = T => CAR * (1 + T.cars - (T.carOut ? T.carOut.length : 0));
// A pulled-off carriage uncouples at the train's next stop, then joins its new train or stock.
function detachCars(T) {
  for (const to of T.carOut || []) {
    T.cars--;
    if (to && G.trains.includes(to) && !to.leaving && valid(to.line)) to.cars++; else G.inv.cars++;
  }
  T.carOut = null; hudDirty = true;
}
function nextOf(P, i, dir) {
  const n = P.st.length; let j = i + dir;
  if (P.loop) return { j: (j + n) % n, dir };
  if (j < 0 || j >= n) { dir = -dir; j = i + dir; }
  return { j, dir };
}
function updTrain(T, dt) {
  const L = T.line, P = L.path;
  if (!P || (drag && drag.kind === 'train' && drag.held && drag.T === T)) return;   // in hand (slideTrain)
  const k = Math.exp(-dt * 7); T.vis.x *= k; T.vis.y *= k;   // settles onto its route, even while held below
  if (!L.closing && !valid(L)) return;                         // line cut to one stop mid-drag: wait
  if (T.state === 'dwell') {
    T.dwT += dt; T.act -= dt;
    let guard = 0;
    while (T.act <= 0 && T.state === 'dwell' && guard++ < 40) {
      if (!board(T)) { if (T.dwT >= DWELL) depart(T); else T.act = DWELL - T.dwT; }
    }
    return;
  }
  const tgtD = (P.loop && T.dir > 0 && T.tgt === 0) ? P.total : P.stopD[T.tgt];
  const rem = (tgtD - T.d) * T.dir, S = P.st[T.tgt];
  const vmax = VMAX * G.R.speed, brake = T.v * T.v / (2 * ACC);
  // Whether to stop is settled where the train would start braking: it stops only if someone gets
  // on or off there; otherwise it runs through at speed.
  if (!T.plan || T.plan.S !== S) T.plan = { S, stop: null };
  if (T.plan.stop === null && rem <= brake + .5) T.plan.stop = needStop(T, T.tgt);
  if (T.plan.stop === false) {
    T.v = Math.min(vmax, T.v + ACC * dt);
    const step = T.v * dt;
    if (step < rem) { T.d += step * T.dir; return; }
    passBy(T); T.d += (step - rem) * T.dir;
    return;
  }
  if (rem <= .05) { arrive(T); return; }
  T.v = rem <= brake + .5 ? Math.max(10, T.v - ACC * dt) : Math.min(vmax, T.v + ACC * dt);
  const step = Math.min(rem, T.v * dt);
  T.d += step * T.dir;
  if (step >= rem - 1e-6) arrive(T);
}
// Does the train have business at stop i: riders getting off, riders it can take on, or a reason
// it must halt anyway (a terminus, finishing up before it leaves, riders a departing carriage can't keep)?
function needStop(T, i) {
  const L = T.line, P = L.path, S = P.st[i];
  if (T.leaving || L.closing) return true;
  if (!P.loop && (i === 0 || i === P.st.length - 1)) return true;
  if (T.pax.length > capLeft(T)) return true;
  const nx = nextOf(P, i, T.dir);
  for (const p of T.pax) if (p.dest === S.shape || alight(p, L, i, nx)) return true;
  if (T.pax.length < capLeft(T)) for (const p of S.wait) if (boardOK(p, L, i, nx)) return true;
  return false;
}
// Through a stop without stopping: on toward the one after.
function passBy(T) {
  const P = T.line.path;
  T.d = (P.loop && T.dir > 0 && T.tgt === 0) ? 0 : P.stopD[T.tgt];
  T.at = T.tgt; T.plan = null;
  if (T.carOut && T.carOut.length) detachCars(T);
  const nx = nextOf(P, T.at, T.dir);
  T.dir = nx.dir; T.tgt = nx.j;
  if (P.loop && T.dir < 0 && T.at === 0) T.d = P.total;
}
function arrive(T) {
  const P = T.line.path;
  T.d = (P.loop && T.dir > 0 && T.tgt === 0) ? 0 : P.stopD[T.tgt];
  T.at = T.tgt; T.state = 'dwell'; T.dwT = 0; T.act = .12; T.v = 0; T.plan = null;
}
// At the end of a line a train with carriages doesn't swing round: it drives off the other way from where it
// stands, so its last car leads, as a real train's would. T.d is always the leading car, so it moves to the old
// rear and every car stays put (cars beyond the end of the line would all be drawn on the last stop, one over
// another). T.rev keeps riders drawn in the car they're in.
function depart(T) {
  const P = T.line.path, nx = nextOf(P, T.at, T.dir);
  if (!P.loop && nx.dir !== T.dir && T.cars) {
    const len = Math.min(T.cars * (TLEN + 3), Math.abs(P.stopD[nx.j] - T.d) - 1);
    if (len > 0) { T.d += nx.dir * len; T.rev = !T.rev; }
  }
  T.dir = nx.dir; T.tgt = nx.j; T.state = 'move';
  if (P.loop && T.dir < 0 && T.at === 0) T.d = P.total;
}
function board(T) {
  const L = T.line, P = L.path, S = P.st[T.at];
  const bt = S.ix ? BOARD_X : BOARD_T;
  if (T.leaving || L.closing) {
    if (T.pax.length) { const p = T.pax.pop(); if (p.dest === S.shape) deliver(S); else S.wait.push(p); T.act += bt; return true; }
    finishLeave(T); return true;
  }
  const nx = nextOf(P, T.at, T.dir);   // nx.dir: the heading it leaves in
  for (let k = 0; k < T.pax.length; k++) if (T.pax[k].dest === S.shape) { T.pax.splice(k, 1); deliver(S); T.act += bt; return true; }
  for (let k = 0; k < T.pax.length; k++) if (alight(T.pax[k], L, T.at, nx)) { S.wait.push(T.pax.splice(k, 1)[0]); T.act += bt; return true; }
  // riders beyond the room the train will have (carriages leaving at this stop) get off here, from those cars;
  // then the carriages go
  if (T.pax.length > capLeft(T)) { const p = T.rev ? T.pax.shift() : T.pax.pop(); if (p.dest === S.shape) deliver(S); else S.wait.push(p); T.act += bt; return true; }
  if (T.carOut && T.carOut.length) detachCars(T);
  if (T.pax.length < capLeft(T)) for (let k = 0; k < S.wait.length; k++) if (boardOK(S.wait[k], L, T.at, nx)) { const p = S.wait.splice(k, 1)[0]; p.from = S; T.pax.push(p); T.act += bt; return true; }
  return false;
}
function finishLeave(T) {
  if (T.carOut) detachCars(T);
  T.state = 'gone';
  const i = G.trains.indexOf(T); if (i >= 0) G.trains.splice(i, 1);
  const old = T.line, lv = T.leaving;
  if (lv && typeof lv === 'object' && G.lines.includes(lv.line) && valid(lv.line)) {
    const P2 = lv.line.path; let bi = 0, bd = 1e9;
    P2.st.forEach((S, k) => { const d = Math.hypot(S.x - lv.x, S.y - lv.y); if (d < bd) { bd = d; bi = k; } });
    const N = mkTrain(lv.line, bi); N.cars = T.cars; G.trains.push(N);
  } else { G.inv.trains++; G.inv.cars += T.cars; }
  if (old.closing && !G.trains.some(t => t.line === old)) removeLine(old);
  hudDirty = true;
}
function deliver(S) {
  G.score++; if (!G.tut) stat.riders++; sfx('ride');
  if (!G.relaxed && !G.test && !G.tut) for (const [id, u] of Object.entries(UNLOCK)) {
    if (u.from === G.m.id && G.score === u.score && !isUnlocked(id)) {
      store.set('unlocked', [...(store.get('unlocked') || []), id]);
      (G.newly = G.newly || []).push(id);
      toast(cityName(id) + ' unlocked');
    }
  }
  const r = $('#riders'); r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop');
}

// ---------- routing ----------
// Riders plan over states (line, stop, heading): "aboard here, leaving this way". Only headings
// that trains really run count: a line's trains shuttle both ways; a loop's trains keep theirs.
function lineDirs(L) {
  if (!L.loop) return 3;
  let m = 0; for (const T of G.trains) if (T.line === L && !T.leaving) m |= T.dir > 0 ? 1 : 2;
  return m || 3;
}
const has = (m, d) => (m & (d > 0 ? 1 : 2)) !== 0;
function stepOf(L, i, d) {
  const n = L.st.length; let j = i + d;
  if (L.loop) return [(j + n) % n, d];
  if (j < 0 || j >= n) { d = -d; j = i + d; }
  return [j, d];
}
function routes() {
  const sig = G.lines.map(l => l.loop ? lineDirs(l) : 0).join();
  if (!G.routesDirty && sig === G.dirSig) return;
  G.routesDirty = false; G.dirSig = sig;
  const act = G.lines.filter(valid), sid = new Map(), sS = [], at = new Map(), dirs = new Map();
  act.forEach(L => {
    const m = lineDirs(L); dirs.set(L, m); sid.set(L, sS.length);
    L.st.forEach((S, i) => { sS.push(S, S); if (!at.has(S)) at.set(S, []); for (const d of [1, -1]) if (has(m, d)) at.get(S).push([L, i, d]); });
  });
  const id = (L, i, d) => sid.get(L) + 2 * i + (d > 0 ? 0 : 1), n = sS.length, radj = Array.from({ length: n }, () => []);
  for (const L of act) {
    const m = dirs.get(L);
    L.st.forEach((S, i) => {
      const tc = S.ix ? TRANSFER * .5 : TRANSFER;
      for (const d of [1, -1]) {
        if (!has(m, d)) continue;
        const u = id(L, i, d), [j, e] = stepOf(L, i, d);
        radj[id(L, j, e)].push([u, 1]);                                   // ride on
        if (has(m, -d)) radj[id(L, i, -d)].push([u, REVERSE]);           // get off, wait for the other way
        for (const [L2, k, d2] of at.get(S)) if (L2 !== L) radj[id(L2, k, d2)].push([u, tc]);
      }
    });
  }
  const R = {};
  for (const X of new Set(G.stations.map(s => s.shape))) {
    const dist = new Float64Array(n).fill(Infinity), done = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (sS[i].shape === X) dist[i] = 0;
    for (let it = 0; it < n; it++) {
      let u = -1, best = Infinity;
      for (let i = 0; i < n; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0) break;
      done[u] = 1;
      for (const [v, c] of radj[u]) if (dist[u] + c < dist[v]) dist[v] = dist[u] + c;
    }
    R[X] = dist;
  }
  G.routes = R; G.rsid = sid; G.rat = at;
}
// Trips to X for a rider aboard line L at stop i, leaving heading d (Infinity if L isn't routed).
function ride(X, L, i, d) {
  const dist = G.routes && G.routes[X], b = G.rsid && G.rsid.get(L);
  if (!dist || b === undefined || i < 0 || i >= L.st.length) return Infinity;
  const [j, e] = stepOf(L, i, d);
  return 1 + dist[b + 2 * j + (e > 0 ? 0 : 1)];
}
// The best a rider waiting at S can do: board whichever line and heading gets them there soonest.
function bestAt(X, S, skip) {
  let b = Infinity;
  for (const [L, i, d] of (G.rat && G.rat.get(S)) || []) if (L !== skip) b = Math.min(b, ride(X, L, i, d));
  return b;
}
// A rider boards any train that gets them there within SLACK trips of the best way from this stop, so a
// line that takes a stop longer still carries them instead of passing them by. Once aboard they stay at
// least to the next stop (see alight). SLACK is below 1 + the cheapest change (an interchange's), so a
// rider who later gets off for something better and boards again is always closer than before: nobody
// hops between trains for ever.
const SLACK = 1.5;
function boardOK(p, L, i, nx) {
  if (L.closing || !nx) return false;
  const best = bestAt(p.dest, L.st[i]);
  if (!isFinite(best)) return false;
  return ride(p.dest, L, i, nx.dir) <= best + SLACK + 1e-6;
}
function alight(p, L, i, nx) {
  const X = p.dest, S = L.st[i];
  if (p.from === S) return false;   // just boarded here
  const stay = ride(X, L, i, nx.dir);
  let alt = (S.ix ? TRANSFER * .5 : TRANSFER) + bestAt(X, S, L);
  const back = stepOf(L, i, -nx.dir);
  if (back[0] !== nx.j && has(lineDirs(L), -nx.dir)) alt = Math.min(alt, REVERSE + ride(X, L, i, -nx.dir));
  return alt < stay - 1e-6;
}

// ---------- spawning ----------
// The view and the region where stations appear are the same box, a share f of the play area, centred
// on the map. It is sized for the stations there are, plus a share of one more that grows as the next
// station comes due, so the view widens slowly and the new station appears inside what is already on
// screen. It never shrinks; it reaches the whole play area at about VIEW_N stations.
const VIEW_N = 43, VIEW_MIN = .22;
// The city is complete at FULL_N stations, when the view has reached the whole play area: no more stations
// appear, and from then on riders arrive GROW faster every week, compounding. A network gains about a train and
// an upgrade a week, so growth that only added a fixed amount could be kept up with forever; this can't.
const FULL_N = VIEW_N, GROW = .15;
const grown = () => G.fullT == null ? 1 : (1 + GROW) ** ((G.t - G.fullT) / (7 * DAY));
// A city from the city editor (G.plan) has its stations where its editor put them, so its view is sized to fit
// them instead, and widens toward the next one as it comes due.
const fitF = S => Math.max((Math.abs(S.x) + 24) * 2 / G.pw, (Math.abs(S.y) + 20) * 2 / G.ph);
function viewF() {
  let f = 0;
  if (G.plan) {
    const nx = G.plan[G.planI];
    for (const S of G.stations) f = Math.max(f, fitF(S));
    if (nx) { const t0 = G.planI ? G.plan[G.planI - 1].t : 0, due = clamp(1 - (nx.t - G.t) / Math.max(DAY, nx.t - t0), 0, 1); f = Math.max(f, lerp(f, fitF(nx), due)); }
  } else {
    const gap = G.nextGap || 22, due = G.stations.length >= FULL_N ? 0 : clamp(1 - G.nextStation / gap, 0, 1);
    f = Math.sqrt((G.stations.length + due) / VIEW_N) + (G.extraF || 0);
    for (const S of G.stations) f = Math.max(f, fitF(S));   // keeps the first stations and older saves in view
  }
  G.viewMax = Math.max(G.viewMax || 0, clamp(f, VIEW_MIN, 1));
  return G.viewMax;
}
const regionF = viewF;
// Land inside the play area for region f, split into banks: pieces of land that water separates.
// Cached per region size; small slivers don't count as a bank.
function banksFor(f) {
  const key = Math.round(f * 50) / 50;
  if (G.banks && G.banks.key === key && G.banks.pw === G.pw && G.banks.ph === G.ph) return G.banks;
  const M = G.mask, hw = G.pw * key / 2 - 24, hh = G.ph * key / 2 - 20;
  const i0 = Math.max(0, Math.floor((-hw - M.x0) * M.k)), j0 = Math.max(0, Math.floor((-hh - M.y0) * M.k));
  const i1 = Math.min(M.w, Math.ceil((hw - M.x0) * M.k)), j1 = Math.min(M.h, Math.ceil((hh - M.y0) * M.k));
  const w = Math.max(0, i1 - i0), h = Math.max(0, j1 - j0), lab = new Int32Array(w * h).fill(-1), area = [], q = new Int32Array(w * h);
  const wet = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) wet.set(M.mask.subarray((j0 + y) * M.w + i0, (j0 + y) * M.w + i0 + w), y * w);
  for (let s = 0; s < w * h; s++) {
    if (lab[s] >= 0 || wet[s]) continue;
    const id = area.length; let qh = 0, qt = 0; q[qt++] = s; lab[s] = id;
    while (qh < qt) {
      const u = q[qh++], x = u % w;
      if (x + 1 < w && lab[u + 1] < 0 && !wet[u + 1]) { lab[u + 1] = id; q[qt++] = u + 1; }
      if (x > 0 && lab[u - 1] < 0 && !wet[u - 1]) { lab[u - 1] = id; q[qt++] = u - 1; }
      if (u + w < w * h && lab[u + w] < 0 && !wet[u + w]) { lab[u + w] = id; q[qt++] = u + w; }
      if (u >= w && lab[u - w] < 0 && !wet[u - w]) { lab[u - w] = id; q[qt++] = u - w; }
    }
    area.push(qt);
  }
  const total = area.reduce((a, b) => a + b, 0), big = area.map((a, i) => i).filter(i => area[i] >= total * .04);
  G.banks = { key, pw: G.pw, ph: G.ph, i0, j0, w, h, lab, area, big, total: big.reduce((a, i) => a + area[i], 0) };
  return G.banks;
}
function bankOf(B, x, y) {
  const M = G.mask, i = Math.floor((x - M.x0) * M.k) - B.i0, j = Math.floor((y - M.y0) * M.k) - B.j0;
  return i < 0 || j < 0 || i >= B.w || j >= B.h ? -1 : B.lab[j * B.w + i];
}
// Which bank the next station goes on: each bank gets stations in proportion to its land, so
// rivers and harbours sit inside the network rather than at its edge.
function pickBank(f) {
  const B = banksFor(f);
  if (B.big.length < 2) return -1;
  const n = B.big.map(() => 0); let N = 0;
  for (const S of G.stations) { const k = B.big.indexOf(bankOf(B, S.x, S.y)); if (k >= 0) { n[k]++; N++; } }
  const share = B.big.map(i => B.area[i] / B.total), need = share.map((s, k) => s * (N + 1) - n[k]);
  const short = need.map((v, k) => v >= .6 ? v : 0), w = short.some(v => v > 0) ? short : share;
  let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
  while (r > w[k] && k < w.length - 1) { r -= w[k]; k++; }
  return B.big[k];
}
function findSpot(f, bank = -1) {
  const hw = G.pw * f / 2 - 24, hh = G.ph * f / 2 - 20, B = bank >= 0 ? banksFor(f) : null;
  let best = null, bs = -1e9;
  for (let k = 0, tries = 0; k < 80 && tries < (B ? 4000 : 80); tries++) {
    const x = rnd(-hw, hw), y = rnd(-hh, hh);
    if (B && bankOf(B, x, y) !== bank) continue;
    k++;
    if (nearWater(x, y, 15)) continue;
    let nd = 1e9; for (const S of G.stations) nd = Math.min(nd, Math.hypot(S.x - x, S.y - y));
    if (nd < 62) continue;
    const sc = (G.stations.length ? -Math.abs(nd - 115) : 0) + Math.random() * 70;
    if (sc > bs) { bs = sc; best = { x, y }; }
  }
  return best;
}
function pickShape() {
  const days = G.t / DAY, sp = G.R.special;
  const capN = days < G.R.spDay ? 0 : Math.min(sp.length, 1 + Math.floor((days - G.R.spDay) / G.R.spGap));
  if (G.specialsPlaced < capN && Math.random() < .35) return sp[G.specialsPlaced++];
  if (days > 50 && G.specialsPlaced && Math.random() < .04) return sp[Math.floor(Math.random() * G.specialsPlaced)];
  const r = Math.random();
  return r < .56 ? 'circle' : r < .86 ? 'triangle' : 'square';
}
function addStation(shape, f) {
  const rf = f ?? regionF();
  let spot = findSpot(rf, pickBank(rf));
  if (!spot) spot = findSpot(rf);
  if (!spot && f) spot = findSpot(Math.min(1, f + .2));   // only the first stations pass f
  if (!spot) return null;
  return placeStation(spot.x, spot.y, shape);
}
function placeStation(x, y, shape) {
  const S = { id: G.nid++, x, y, shape, wait: [], oc: 0, ix: false, born: G.t, pt: rnd(3, 8) };
  G.stations.push(S); G.routesDirty = true; if (G.t > 0) sfx('station', shape); return S;
}
function spawnPax(S) {
  const shapes = [...new Set(G.stations.map(s => s.shape))].filter(x => x !== S.shape);
  if (!shapes.length) return;
  const w = shapes.map(x => COMMON.includes(x) ? 1 : .6);
  let r = Math.random() * w.reduce((a, b) => a + b), i = 0;
  while (r > w[i] && i < w.length - 1) { r -= w[i]; i++; }
  S.wait.push({ dest: shapes[i] });
}
// Pace: each station gets a rider every PACE.m0 seconds or so at the start, every PACE.m1 by day 84.
// Later cities also get busier every week from week 4 on (ramp), and crowds: several riders turning up
// at one station at once (burst, per day), from week 2 on.
const PACE = { m0: 26, m1: 11, crowd: [3, 5], lonely: 3 };
const busier = days => Math.min(3, 1 + G.R.ramp * Math.max(0, days - 21) / 7);
function spawnTick(dt) {
  const days = G.t / DAY, k = G.R.spawn * busier(days) * grown();
  if (G.plan) {      // a city from the city editor: its stations come on its own schedule, and it is complete after the last
    while (G.planI < G.plan.length && G.plan[G.planI].t <= G.t) { const p = G.plan[G.planI++]; placeStation(p.x, p.y, p.shape); }
    if (G.planI >= G.plan.length && G.fullT == null) { G.fullT = G.t; if (G.plan.length) toast('The city is complete: no new stations from now on, but riders keep coming faster', 4500); }
  } else if (G.stations.length >= FULL_N) {
    if (G.fullT == null) { G.fullT = G.t; toast('The city is complete: no new stations from now on, but riders keep coming faster', 4500); }
  } else if ((G.nextStation -= dt) <= 0) {
    const had = G.specialsPlaced;
    if (addStation(pickShape())) G.nextGap = G.nextStation = rnd(.8, 1.2) * lerp(30, 19, clamp(days / 70, 0, 1)) / k;
    else { G.specialsPlaced = had; G.extraF = (G.extraF || 0) + .01; G.nextStation = 1; G.nextGap = 0; }   // no room in view: widen a little, try again
  }
  const mean = lerp(PACE.m0, PACE.m1, clamp(days / 84, 0, 1)) / k;
  // riders gather faster where no line stops yet: leaving stations unconnected doesn't pay
  const on = new Set(); for (const L of G.lines) if (!L.closing) for (const S of L.st) on.add(S);
  for (const S of G.stations) { S.pt -= on.has(S) ? dt : dt * PACE.lonely; if (S.pt <= 0) { spawnPax(S); S.pt = expo(mean) + 1.5; } }
  if (G.R.burst && days >= 7) {
    if (!(G.crowdT >= 0)) G.crowdT = expo(DAY / (G.R.burst * busier(days)));
    G.crowdT -= dt;
    if (G.crowdT < 0) {
      G.crowdT = expo(DAY / (G.R.burst * busier(days)));
      const old = G.stations.filter(S => G.t - S.born > DAY);
      const S = old[Math.floor(Math.random() * old.length)];
      if (S) { const n = Math.round(rnd(PACE.crowd[0], PACE.crowd[1])); for (let i = 0; i < n; i++) spawnPax(S); }
    }
  }
}
function crowd(dt) {
  for (const S of G.stations) {
    if (G.relaxed) { S.oc = 0; continue; }   // relaxed: no overcrowding at all, so no timer, warning or overflow
    const c = S.ix ? CAP_X : CAP;
    // the timer runs faster the further a station is over capacity: one extra rider waits FAIL_T
    if (S.wait.length > c) { const r = (1 + G.R.pile * (S.wait.length - c - 1)) / (FAIL_T * G.R.fail); if (S.oc === 0 || (S.oc < .5 && S.oc + dt * r >= .5)) { sfx('warn'); G.fx.push({ x: S.x, y: S.y, t: G.t }); } S.oc += dt * r; } else S.oc = Math.max(0, S.oc - dt / (FAIL_T * G.R.fail * .75));
    if (S.oc >= 1) { gameOver(S); return; }
  }
}

// ---------- cities from the city editor ----------
// Approved editors draw cities in the city editor (editor.js, hosted site only): the water, the stations that
// arrive in each of weeks 1 to 20 and the pair of upgrades offered as each week ends. An admin publishes the
// finished ones and online.js hands them to the game (addLevels). They join the menu after the eight cities,
// each opened by the score an admin set on one of the eight, and play like any city except that the stations
// come where and when their editor put them: the starting ones at once, and each week's others spread evenly
// over that week in the order they were placed. After the last one the city is complete (see FULL_N).
// Every city from the editor is played on the landscape play area, PW by PH, which is the area it was drawn on.
const EXTENT = [-1190, -743.8, 1190, 743.8], LEVEL_WEEKS = 20;
const SHAPES = COMMON.concat(['pentagon', 'star', 'diamond', 'cross', 'hexagon', 'drop']);
const PACES = {      // how riders arrive: as in London, Seattle, Hong Kong and Sydney
  calm:   { spawn: 1,    ramp: 0,   burst: 0,  pile: 0,   fail: 1 },
  busy:   { spawn: 1.09, ramp: .06, burst: .5, pile: .1,  fail: .95 },
  hectic: { spawn: 1.2,  ramp: .15, burst: 1,  pile: .25, fail: .85 },
  brutal: { spawn: 1.35, ramp: .25, burst: .8, pile: .2,  fail: .85 },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function levelRules(L) {
  const st = L.start || {}, n = (v, d, a, b) => clamp(Number.isFinite(+v) && v !== null && v !== '' ? Math.round(+v) : d, a, b);
  const offers = Array.from({ length: LEVEL_WEEKS }, (_, i) => { const p = String((L.offers || [])[i] || ''); return /^[LXCI]{2}$/.test(p) && p[0] !== p[1] ? p : 'CI'; });
  return { lines: n(st.lines, 3, 1, MAX_LINES), trains: n(st.trains, 3, 1, 9), cross: n(st.cross, 3, 0, 20), speed: L.speed === 'fast' ? 1.1 : 1,
    ...(PACES[L.pace] || PACES.calm), spDay: Infinity, spGap: 1, special: [], offers: offers.join(' '), blurb: String(L.blurb || '').slice(0, 200) };
}
// The stations a level lists, cleaned up: each with its week (1 to 20) and whether it is there from the start.
function levelStations(L) {
  return (Array.isArray(L.stations) ? L.stations : []).filter(s => s && Number.isFinite(s.x) && Number.isFinite(s.y) && SHAPES.includes(s.shape)).map(s => {
    const week = clamp(Math.round(s.week) || 1, 1, LEVEL_WEEKS);
    return { x: clamp(s.x, -PW / 2, PW / 2), y: clamp(s.y, -PH / 2, PH / 2), shape: s.shape, week, start: !!s.start && week === 1 };
  });
}
// When each station after the starting ones arrives: n in a week come at 1/(n+1), 2/(n+1) ... of the way through it.
function levelPlan(L) {
  const all = levelStations(L), plan = [];
  for (let w = 1; w <= LEVEL_WEEKS; w++) {
    const wk = all.filter(s => s.week === w && !s.start);
    wk.forEach((s, i) => plan.push({ t: DAY * 7 * (w - 1 + (i + 1) / (wk.length + 1)), x: s.x, y: s.y, shape: s.shape }));
  }
  return plan;
}
function levelMap(id, L, info = {}) {
  const by = info.author ? 'by ' + String(info.author).slice(0, 20) : '';
  return { id, name: String(L.title || '').trim().slice(0, 40) || 'Untitled city', country: [String(L.region || '').trim().slice(0, 40), by].filter(Boolean).join(' · ') || 'Made in the city editor',
    cross: L.cross === 'bridge' ? 'bridge' : 'tunnel', extent: EXTENT.slice(), water: (Array.isArray(L.water) ? L.water : []).filter(r => Array.isArray(r) && r.length >= 6 && r.every(Number.isFinite)),
    custom: L, rules: levelRules(L), palette: PALETTES[L.palette] ? L.palette : 'london', ver: levelVer(L) };
}
// A short fingerprint of what a game in progress depends on (water, stations, upgrades, start), so a saved game
// of a city whose editor has since changed it isn't resumed on the new map.
function levelVer(L) {
  const t = JSON.stringify([L.water, L.stations, L.offers, L.start, L.pace, L.speed, L.cross]);
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
// Published cities from online.js: [{ id, level, author, unlock: { from, score } | null }], in menu order. Each call
// replaces the last list. The id is the city's leaderboard name.
function addLevels(list) {
  for (let i = MAPS.length - 1; i >= 0; i--) if (MAPS[i].custom) { delete UNLOCK[MAPS[i].id]; MAPS.splice(i, 1); }
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x.id !== 'string' || !/^[a-z0-9-]{1,32}$/.test(x.id) || !x.level || typeof x.level !== 'object' || MAPS.some(m => m.id === x.id)) continue;
    try { MAPS.push(levelMap(x.id, x.level, x)); } catch (e) { console.warn('Underline: skipped a city that would not load', x.id, e); continue; }
    const u = x.unlock;
    if (u && CITY_ORDER.includes(u.from) && u.score > 0) UNLOCK[x.id] = { from: u.from, score: Math.round(u.score) };
  }
  if (!G) buildMenu();
}
// A test game: a city from the editor played without saving, without a best score or the leaderboard, and without
// unlocking anything. Its menu button says opts.back and calls opts.onExit, which takes the player back.
let TEST = null;
const mapOf = id => MAPS.find(m => m.id === id) || (TEST && TEST.id === id ? TEST : null) || (TUT && TUT.id === id ? TUT : null);
function testLevel(L, opts = {}) {
  TEST = levelMap('test', L, opts);
  startCity('test', true, { back: opts.back || 'Back', onExit: opts.onExit || null });
}
function leaveTest() {
  const t = G && G.test; if (!t) return;
  G = null; drag = null; TEST = null;
  closeVeil(); $('#viewbar').hidden = true; $('#hud').hidden = true;
  if (t.onExit) t.onExit(); else { showMenu(); buildMenu(); }
}

// ---------- game flow ----------
// Every game starts in standard mode; relaxed mode is only reached by continuing after a station overflows.
function startCity(id, fresh = true, test = null) {
  const m = mapOf(id); if (!m) return;
  saveSeen = undefined; superseded = false; editDue = false;
  prepMap(m); COLORS = PALETTES[m.palette || m.id] || PALETTES.london;
  G = { m, R: m.rules || RULES[m.id] || RULES.london, test, relaxed: false, t: 0, day: 0, speed: 1, lastSpeed: 1, over: null, modal: null, paused: false,
    stations: [], lines: [], trains: [], score: 0, nid: 1, fx: [], linesOwned: 0, inv: {}, crossTotal: 0,
    nextStation: 22, nextGap: 22, extraF: 0, viewMax: 0, fullT: null, routes: null, routesDirty: true, specialsPlaced: 0, segCache: new Map(), mask: null, plan: null, planI: 0 };
  G.linesOwned = G.R.lines; G.inv = { trains: G.R.trains, cars: 0, ix: 0 }; G.crossTotal = G.R.cross;
  Object.assign(G, { gid: newId(), base: [], sid: newId(), n: 0, body: '', at: null });   // a new game (restore gives an opened one its own)
  const tall = !m.custom && innerHeight > innerWidth * 1.15; G.pw = tall ? 900 : PW; G.ph = tall ? 1400 : PH;
  G.mask = buildMask(m);
  if (m.custom) { for (const s of levelStations(m.custom)) if (s.start) placeStation(s.x, s.y, s.shape); G.plan = levelPlan(m.custom); }
  else if (m.tut) G.plan = [];   // the tutorial places its own (tutStation)
  else for (const sh of shuffle(COMMON.slice())) addStation(sh, VIEW_MIN);
  drag = null; cam.ready = false; hudDirty = true; UNDO.stack = []; UNDO.pending = null;
  hideWelcome(); $('#menu').hidden = true; $('#hud').hidden = false; closeVeil(); $('#viewbar').hidden = true;
  $('#cityName').textContent = m.name + (test ? ' (test)' : '');
  setSpeed(1);
  if (fresh) autosave();   // the new game is the saved one from the start (a test game is never saved)
}
const playAgain = () => G.tut ? startTutorial() : startCity(G.m.id, true, G.test);
function snapshot() {
  if (!G || G.over || G.test || G.tut) return null;
  // a line still being drawn gets its train when the drag ends, so a save taken mid-drag leaves it out
  const live = l => !l.closing && l.st.length >= (l.loop ? 3 : 2) && !(drag && drag.fresh && drag.L === l);
  const inv = { ...G.inv }, pend = T => T.carOut ? T.carOut.length : 0, inc = new Map();
  const kept = G.trains.filter(t => live(t.line) && t.leaving !== 'stock'), keptIx = new Map(kept.map((t, i) => [t, i]));
  const target = to => to && keptIx.has(to) && !to.leaving;
  // A carriage pulled off a train that is saved as it is stays pending, to uncouple at that train's next stop
  // where riders the smaller train can't hold get off. (Settling it now would leave them aboard a train too
  // small for them.) From a train that isn't saved as itself, it is settled now: onto its new train, or to stock.
  for (const T of G.trains) if (!keptIx.has(T)) for (const to of T.carOut || []) {
    if (target(to)) inc.set(to, (inc.get(to) || 0) + 1); else inv.cars++;
  }
  // a train finishing up on a deleted line but promised to a new one is saved as already there
  const promised = T => !live(T.line) && !!T.leaving && typeof T.leaving === 'object' && G.lines.includes(T.leaving.line) && live(T.leaving.line);
  for (const T of G.trains) if ((!live(T.line) && !promised(T)) || T.leaving === 'stock') { inv.trains++; inv.cars += T.cars - pend(T) + (inc.get(T) || 0); }
  const arrived = G.trains.filter(promised).map(T => {
    const L2 = T.leaving.line, P2 = L2.path; let bi = 0, bd = 1e9;
    P2.st.forEach((S, k) => { const d = Math.hypot(S.x - T.leaving.x, S.y - T.leaving.y); if (d < bd) { bd = d; bi = k; } });
    return { line: L2.id, d: P2.stopD[bi], dir: dwellDir(P2, bi), v: 0, state: 'dwell', at: bi, tgt: bi, dwT: 0, act: .2, cars: T.cars - pend(T) + (inc.get(T) || 0), pax: [], to: null };
  });
  return { v: 1, map: G.m.id, ver: G.m.ver, relaxed: G.relaxed, pw: G.pw, ph: G.ph, t: G.t, day: G.day, speed: G.speed, lastSpeed: G.lastSpeed, score: G.score, nid: G.nid, linesOwned: G.linesOwned, inv,
    crossTotal: G.crossTotal, nextStation: G.nextStation, nextGap: G.nextGap, extraF: G.extraF, viewMax: G.viewMax, fullT: G.fullT, crowdT: G.crowdT, specialsPlaced: G.specialsPlaced, planI: G.planI, modal: G.modal,
    stations: G.stations.map(s => ({ id: s.id, x: s.x, y: s.y, shape: s.shape, wait: s.wait.map(p => p.dest), oc: s.oc, ix: s.ix, born: s.born, pt: s.pt })),
    lines: G.lines.filter(live).map(l => ({ id: l.id, ci: l.ci, st: l.st.map(x => x.id), loop: l.loop, flips: [...l.flips].map(([k, v]) => [k, +v]), keep: [...(l.keep || [])] })),
    trains: kept.map(t => ({ line: t.line.id, d: t.d, dir: t.dir, v: t.v, state: t.state, at: t.at, tgt: t.tgt, dwT: t.dwT, act: t.act, cars: t.cars + (inc.get(t) || 0), pax: t.pax.map(p => p.dest),
      out: (t.carOut || []).map(to => target(to) ? keptIx.get(to) : -1), rev: !!t.rev, to: t.leaving && t.leaving.line ? { line: t.leaving.line.id, x: t.leaving.x, y: t.leaving.y } : null })).concat(arrived) };
}
// Missing fields (an older or damaged save) fall back to a new game's values; restore throws only on a save
// too broken to rebuild, and resumeSave catches that.
function restore(d) {
  if (!validSave(d)) return false;
  startCity(d.map, false);
  const ids = [...d.stations, ...d.lines].map(x => x.id).filter(Number.isFinite);
  Object.assign(G, { relaxed: !!d.relaxed, pw: d.pw || PW, ph: d.ph || PH, t: d.t, day: d.day, score: d.score, nid: Math.max(d.nid || 1, ...ids.map(i => i + 1)),
    linesOwned: d.linesOwned ?? G.linesOwned, inv: { trains: 0, cars: 0, ix: 0, ...d.inv }, crossTotal: d.crossTotal ?? G.crossTotal, nextStation: d.nextStation ?? G.nextStation,
    nextGap: d.nextGap || 22, extraF: d.extraF || 0, viewMax: d.viewMax || 0, fullT: d.fullT ?? null, crowdT: d.crowdT, specialsPlaced: d.specialsPlaced || 0, lastSpeed: d.lastSpeed || 1 });
  if (G.plan) G.planI = Number.isFinite(d.planI) ? clamp(d.planI, 0, G.plan.length) : G.plan.filter(p => p.t <= d.t).length;
  G.stations = d.stations.map(s => ({ ...s, oc: s.oc || 0, wait: (s.wait || []).map(x => ({ dest: x })) }));
  const byId = new Map(G.stations.map(s => [s.id, s]));
  G.lines = d.lines.map(l => ({ id: l.id, ci: l.ci, st: l.st.map(i => byId.get(i)).filter(Boolean), loop: l.loop, flips: new Map((l.flips || []).map(f => Array.isArray(f) ? [f[0], +f[1]] : [f, 1])), keep: new Map(l.keep || []), shapeAt: new Map(), segs: [], hd: [], path: null, closing: false, sig: '' }))
    .filter(l => l.st.length >= (l.loop ? 3 : 2));
  G.trains = []; rebuildAll();
  const lineById = new Map(G.lines.map(l => [l.id, l])), made = [];
  for (const t of d.trains) {
    const L = lineById.get(t.line); if (!L || !L.path) { made.push(null); G.inv.trains++; G.inv.cars += t.cars || 0; continue; }
    const n = L.path.st.length;
    G.trains.push({ id: G.nid++, line: L, d: clamp(t.d || 0, 0, L.path.total), dir: t.dir === -1 ? -1 : 1, v: t.v || 0, state: t.state || 'move', at: clamp(t.at || 0, 0, n - 1), tgt: clamp(t.tgt || 0, 0, n - 1), dwT: t.dwT || 0, act: t.act || 0, cars: t.cars || 0,
      pax: (t.pax || []).map(x => ({ dest: x })), vis: { x: 0, y: 0 }, rev: !!t.rev, leaving: t.to && lineById.get(t.to.line) ? { line: lineById.get(t.to.line), x: t.to.x, y: t.to.y } : null });
    made.push(G.trains[G.trains.length - 1]);
  }
  // carriages pulled off before the save: they uncouple at the train's next stop (-1: to stock)
  d.trains.forEach((t, k) => {
    const T = made[k]; if (!T || !Array.isArray(t.out) || !t.out.length) return;
    T.carOut = t.out.slice(0, T.cars).map(i => made[i] && made[i] !== T ? made[i] : null);
  });
  G.routesDirty = true; hudDirty = true; cam.ready = false;
  setSpeed(d.speed || 0);
  if (d.modal) { G.modal = d.modal; showWeek(); }
  // this tab plays on from the save as a new session; saving it again unchanged isn't progress
  const L = lineOf(d);
  Object.assign(G, { gid: L.gid, base: L.path, sid: newId(), n: 0, at: Number.isFinite(d.at) ? d.at : null });
  const sn = snapshot(); G.body = sn ? bodyOf(sn) : '';
  return true;
}
// Online features (online.js, GitHub Pages only) plug in through window.ULX; the game runs the same without it.
const ULX = () => window.ULX || {};
function bestOf(id) {
  const loc = store.get('best.' + id), on = ULX().best?.(id);
  return on && (!loc || on.score > loc.score) ? on : loc;
}
const cityName = id => (mapOf(id) || {}).name || id;
// Open from the start, reached by score (before any relaxed continuation, on this browser or the signed-in account),
// or already played before unlocks existed.
function isUnlocked(id) {
  const u = UNLOCK[id];
  if (!u || (store.get('unlocked') || []).includes(id)) return true;
  const b = bestOf(u.from, false);
  return !!(b && b.score >= u.score) || !!bestOf(id, false) || !!bestOf(id, true);
}
// ---------- lifetime stats ----------
// Time spent in a game and riders delivered, kept on this browser. online.js sends what's new
// (statsOut) to the player's account. A running game counts while the player has touched the game
// in the last 10 minutes; a paused one, in the last 2.
const stat = { sec: 0, riders: 0 };   // since the last save
let lastInput = 0;
['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(ev => window.addEventListener(ev, () => { lastInput = performance.now(); }, { passive: true, capture: true }));
function saveStats() {
  if (SIM) { stat.sec = stat.riders = 0; return; }
  if (!stat.sec && !stat.riders) return;
  for (const k of ['stats', 'statsOut']) { const t = store.get(k) || { sec: 0, riders: 0 }; t.sec += stat.sec; t.riders += stat.riders; store.set(k, t); }
  stat.sec = 0; stat.riders = 0;
}
function lifetime() { const t = store.get('stats') || { sec: 0, riders: 0 }; return { sec: t.sec + stat.sec, riders: t.riders + stat.riders }; }
function countTime(real) {
  if (!G || G.over || G.tut || document.hidden) return;   // a tutorial isn't counted
  const running = G.speed > 0 && !G.paused && !G.modal;
  if (performance.now() - lastInput < (running ? 600000 : 120000)) stat.sec += Math.min(real, 1);
}
// ---------- saving ----------
// One saved game per city, in localStorage under underline.save.<city id>, so several cities can be in progress at
// once; starting a city afresh replaces that city's save, never another's. The game saves when a city starts, every
// 8 in-game hours while it runs, after every change the player makes (a line drawn or changed, a train, carriage or
// interchange placed, an upgrade picked), paused or not, whenever the player pauses, and on the way out: back to the
// main menu, or the page hidden, frozen or closed. A save identical to the one already stored isn't written again.
// Each tab remembers what it last read from or wrote to its city's slot (saveSeen). If the slot holds anything else
// when this tab goes to save, another tab has saved that city since, and this tab stops saving (superseded), so a tab
// left open in the background can't put an older game over newer progress when it is hidden or closed. Coming
// back to it asks which game to keep (staleCard).
// A save also says which game it is and how it got there, so two copies of a city's save (one per device) can be
// told apart (lineOrder): gid is made when the city is started afresh, and path lists the sessions that played it,
// a session being one tab's turn at the game from starting or opening it, as [session, saves with progress made];
// for a session that another took over from, the count is where it handed over. at: when it last saved progress.
const SAVE_KEY = 'underline.save';
const slotKey = id => SAVE_KEY + '.' + id;
let saveSeen;            // undefined: nothing read or written yet in this game, so its first save may replace whatever is there
let superseded = false, staleOpen = false, saveWarned = false, editDue = false, menuStale = false;
const parseSave = json => { try { return JSON.parse(json); } catch (e) { return null; } };
const fnv = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
// Before every city had its own, one game was saved, under underline.save: it moves to its city's slot.
(function moveOldSave() {
  if (SIM) return;
  try {
    const raw = localStorage.getItem(SAVE_KEY); if (raw == null) return;
    if (raw === 'null') { localStorage.removeItem(SAVE_KEY); return; }   // how older versions cleared it
    const d = parseSave(raw), id = d && typeof d.map === 'string' && /^[a-z0-9-]{1,32}$/.test(d.map) ? d.map : null;
    if (id && localStorage.getItem(slotKey(id)) == null) localStorage.setItem(slotKey(id), raw);
    else localStorage.setItem('underline.saveBad', raw);   // unreadable, or the city has a newer one: set aside
    localStorage.removeItem(SAVE_KEY);
  } catch (e) { /* storage unavailable */ }
})();
function validSave(d) {
  const m = d && MAPS.find(x => x.id === d.map);
  return !!d && d.v === 1 && !!m && (!m.custom || d.ver === m.ver) && [d.t, d.day, d.score].every(Number.isFinite) &&   // not a city its editor has changed since
    Array.isArray(d.stations) && Array.isArray(d.lines) && Array.isArray(d.trains);
}
// Cities with a save on this browser (whether or not this browser can open it).
function savedIds() {
  const out = [], pre = SAVE_KEY + '.';
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } } catch (e) { /* storage unavailable */ }
  return out;
}
const slotText = id => { try { return localStorage.getItem(slotKey(id)); } catch (e) { return null; } };
function readSave(id) { const d = parseSave(slotText(id)); return validSave(d) && d.map === id ? d : null; }
// The games in progress this browser can open, the one saved last first.
const savedGames = () => savedIds().map(readSave).filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0));
// Writes this tab's game to its city's slot (json, or null to empty it). False only when the browser refused to store it.
function writeSave(json) {
  if (superseded || SIM || !G) return true;
  const id = G.m.id;
  try {
    const cur = localStorage.getItem(slotKey(id));
    if (saveSeen !== undefined && cur !== saveSeen) { superseded = true; return true; }   // another tab saved since
    if (json === cur) { saveSeen = json; return true; }
  } catch (e) { return false; }
  if (!putSlot(id, json)) return false;
  saveSeen = json;
  ULX().saved?.(id);   // online: a copy goes to the account
  return true;
}
function putSlot(id, json) {
  const key = slotKey(id);
  try {
    const cur = localStorage.getItem(key);
    if (json === cur) return true;
    if (json === null) localStorage.removeItem(key);
    else {
      try { localStorage.setItem(key, json); } catch (e) {
        // storage full: clear this city's old save, the set-aside one and the copy of published editor cities (online.js
        // loads them again) to make room; put the old save back if that isn't enough
        localStorage.removeItem(key); localStorage.removeItem('underline.saveBad'); localStorage.removeItem('underline.levels');
        try { localStorage.setItem(key, json); } catch (e2) { if (cur !== null) try { localStorage.setItem(key, cur); } catch (e3) { /* gone */ } throw e2; }
      }
    }
    return true;
  } catch (e) { return false; }
}
// The save as a game: without whether it was running, or its lineage.
const bodyOf = s => { const { speed, lastSpeed, gid, path, at, ...rest } = s; return JSON.stringify(rest); };
// A save's lineage. One saved before saves carried it is named by its text, and played by no session yet.
function lineOf(d) {
  if (!d || typeof d !== 'object') return null;
  const path = Array.isArray(d.path) ? d.path.filter(p => Array.isArray(p) && typeof p[0] === 'string' && Number.isFinite(p[1])) : [];
  return { gid: typeof d.gid === 'string' ? d.gid : 'h' + fnv(JSON.stringify(d)), path };
}
// Whether game x is game y as it was at some point (or is now): the same game, played by the same sessions, and
// x's last session no further on than y had it.
function before(x, y) {
  if (x.gid !== y.gid) return false;
  const k = x.path.length;
  if (!k) return true;
  if (y.path.length < k) return false;
  for (let i = 0; i < k - 1; i++) if (x.path[i][0] !== y.path[i][0] || x.path[i][1] !== y.path[i][1]) return false;
  return x.path[k - 1][0] === y.path[k - 1][0] && x.path[k - 1][1] <= y.path[k - 1][1];
}
// How two saves of a city stand: 'same' (the same point of one game), 'behind' (a is b's game at an earlier point),
// 'ahead' (b is a's at an earlier point), or 'split' (different games, or one game played on separately from some
// point); null if either isn't a save. Online, that decides whether a copy on the account can simply replace this
// browser's, or this browser's the account's, or the player has to pick.
function lineOrder(ta, tb) {
  const a = lineOf(parseSave(ta)), b = lineOf(parseSave(tb));
  if (!a || !b) return null;
  const ab = before(a, b), ba = before(b, a);
  return ab && ba ? 'same' : ab ? 'behind' : ba ? 'ahead' : 'split';
}
function autosave() {
  saveStats();
  const s = snapshot(); if (!s) return;
  const body = bodyOf(s), moved = body !== G.body, n = G.n + (moved ? 1 : 0), at = moved ? Date.now() : G.at;
  Object.assign(s, { gid: G.gid, path: n ? G.base.concat([[G.sid, n]]) : G.base, at });
  if (!writeSave(JSON.stringify(s))) { if (!saveWarned) { saveWarned = true; toast('This browser isn’t letting the game save: it’s blocking or out of storage', 6000); } return; }
  if (moved) { G.n = n; G.body = body; G.at = at; }
}
function clearSave() { writeSave(null); }
// Opens a city's saved game. One this version can't open is set aside (underline.saveBad) and cleared, so the menu
// never keeps offering a game that won't load.
function resumeSave(id = savedGames()[0]?.map) {
  const raw = slotText(id), d = parseSave(raw);
  let ok = false;
  try { ok = !!d && d.map === id && restore(d); } catch (e) { console.error('Underline: the saved game failed to load', e); ok = false; }
  if (ok) { saveSeen = raw; return true; }
  G = null; drag = null; showMenu();
  if (!SIM) try { if (raw) localStorage.setItem('underline.saveBad', raw); localStorage.removeItem(slotKey(id)); ULX().saved?.(id); } catch (e) { /* storage unavailable */ }
  buildMenu();
  if (raw) toast('The saved game couldn’t be opened, so it was cleared', 4000);
  return false;
}
// Another tab saved this city after this one: pause, and let the player load that save or carry on with this game.
function staleCard() {
  const id = G.m.id, sv = readSave(id);
  G.paused = true;
  openVeil(`<h2>Saved in another tab</h2><p>Underline saved ${esc(G.m.name)} from another tab after this one, so this tab stopped saving rather than put an older game over it.</p>
    <p>${sv ? `The saved game is week ${Math.floor(sv.day / 7) + 1}, ${DAYN[sv.day % 7]}${sv.relaxed ? ' (relaxed)' : ''}, ${sv.score} riders.` : `No ${esc(G.m.name)} game is saved now.`}</p>
    <div class="row">${sv ? '<button class="btn pri" id="stLoad">Load the saved game</button>' : ''}<button class="btn${sv ? '' : ' pri'}" id="stKeep">Keep playing this one</button><button class="btn" id="toCities">Main menu</button></div>
    <p class="small">Keep playing this one and it becomes the saved game instead.</p>`);
  staleOpen = true;
  if (sv) $('#stLoad').onclick = () => resumeSave(id);
  $('#stKeep').onclick = () => { superseded = false; saveSeen = undefined; G.paused = false; closeVeil(); autosave(); };
  $('#toCities').onclick = toMenu;
  $('#card .btn').focus();
}
window.addEventListener('storage', e => {
  if (e.key !== null && !e.key.startsWith(SAVE_KEY + '.')) return;
  if (!G) menuStale = true;   // the menu's saved games are out of date
  else if ((e.key === null || e.key === slotKey(G.m.id)) && e.newValue !== saveSeen) superseded = true;
});
// ---------- cloud saves ----------
// Signed in on the hosted site, online.js keeps a copy of each city's saved game on the account, and brings in games
// saved there from other devices. One that carries on from this browser's (lineOrder) simply replaces it, even the
// game being played here if it hasn't moved on since; so does one when this browser's hasn't changed since it last
// matched the account's and isn't open. Where the two went different ways, the player picks one (cloudCard). It
// hears of every change to a slot (ULX().saved, above) and reaches the slots through UL.save (at the end).
const liveGame = () => !!G && !G.test && !G.tut && !G.over;   // a game that is saved to its city's slot
const liveCity = id => liveGame() && G.m.id === id;
let cloudAsk = null, cloudOpen = false;   // the question waiting to be asked: { city, cloud: the account's save, at: when it was saved, pick(which) }
// Puts the account's game in a city's slot, opening it in place of that city's game being played here (note: say so).
function useSave(id, json, note) {
  if (!putSlot(id, json)) return false;
  if (liveCity(id)) {
    if (json === null) { G = null; drag = null; showMenu(); buildMenu(); }
    else if (resumeSave(id) && note) toast(`Picked up your ${G.m.name} game where you left it on another device`, 3600);
  } else menuStale = true;   // the menu's saved games are drawn again
  return true;
}
function askCloud(o) {
  cloudAsk = o;
  if (cloudOpen) { cloudOpen = false; if (o) cloudCard(); else { closeVeil(); if (G && !G.over) G.paused = false; } }
}
const agoText = at => {
  const m = Math.max(0, Math.round((Date.now() - at) / 60000));
  return !Number.isFinite(m) ? '' : m < 1 ? 'just now' : m < 60 ? m + (m === 1 ? ' minute ago' : ' minutes ago')
    : m < 1440 ? Math.round(m / 60) + (m < 90 ? ' hour ago' : ' hours ago') : Math.round(m / 1440) + (m < 2160 ? ' day ago' : ' days ago');
};
const timeOf = at => (typeof at === 'number' ? at : Date.parse(String(at).replace(/(\.\d{3})\d+/, '$1')));   // Postgres gives microseconds
const whenText = at => {
  if (!Number.isFinite(at)) return '';
  const d = new Date(at), today = new Date().toDateString() === d.toDateString();
  return agoText(at) + ' (' + (today ? 'today, ' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) + ', ')
    + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + ')';
};
// A saved game's network over its city: the water, then each line straight from stop to stop, then the stations,
// framed on where the stations are.
function drawSavePreview(c, d) {
  const m = mapOf(d.map); if (!m) return;
  prepMap(m);
  const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(160, r.width), h = Math.max(100, r.height || w / 1.6);
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const xs = d.stations.map(q => q.x), ys = d.stations.map(q => q.y);
  let x0 = Math.min(...xs) - 70, x1 = Math.max(...xs) + 70, y0 = Math.min(...ys) - 70, y1 = Math.max(...ys) + 70;
  if (!xs.length) { x0 = -PW / 2; x1 = PW / 2; y0 = -PH / 2; y1 = PH / 2; }
  const s = Math.min(w / Math.max(320, x1 - x0), h / Math.max(200, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const x = c.getContext('2d');
  x.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - cx * s), dpr * (h / 2 - cy * s));
  x.fillStyle = PAPER; x.fillRect(cx - w / s, cy - h / s, 2 * w / s, 2 * h / s);
  x.fillStyle = WATER; x.fill(m.p2d, 'evenodd');
  x.strokeStyle = SHORE; x.lineWidth = 2.5; x.stroke(m.p2d);
  const pal = PALETTES[m.palette || m.id] || PALETTES.london, byId = new Map(d.stations.map(q => [q.id, q]));
  x.lineCap = x.lineJoin = 'round';
  for (const l of d.lines) {
    const pts = l.st.map(i => byId.get(i)).filter(Boolean); if (pts.length < 2) continue;
    x.beginPath(); pts.forEach((q, i) => i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y)); if (l.loop) x.closePath();
    x.strokeStyle = '#fff'; x.lineWidth = LW + 3; x.stroke();
    x.strokeStyle = pal[l.ci] || INK; x.lineWidth = LW; x.stroke();
  }
  for (const q of d.stations) {
    shapePath(x, q.shape, q.x, q.y, ST_R * .8); x.fillStyle = q.ix ? '#fff' : INK; x.fill();
    x.lineWidth = 3; x.strokeStyle = q.ix ? INK : '#fff'; x.stroke();
  }
}
// The city's two games, this browser's and the account's, side by side: each with its map, how far it got and
// when it was saved, and a button to keep it. Keeping one replaces the other, here and on the account.
function cloudCard() {
  const o = cloudAsk, id = o.city, live = liveCity(id), m = mapOf(id), name = m ? esc(m.name) : 'this city';
  if (live) { G.paused = true; autosave(); }
  const mine = parseSave(slotText(id)), theirs = parseSave(o.cloud);
  const kin = mine && theirs && lineOf(mine).gid === lineOf(theirs).gid;   // one game, played on separately
  const ahead = (d, e) => validSave(d) && (!validSave(e) || d.t > e.t);
  const opt = (k, d, who, when, btn) => {
    const ok = validSave(d), more = ahead(d, k === 'local' ? theirs : mine);
    return `<div class="cvopt"><p class="cvwho">${who}</p><canvas class="cvmap" data-k="${k}" aria-hidden="true"></canvas>
      <p class="cvwhat">${ok ? `<b>Week ${Math.floor(d.day / 7) + 1}, ${DAYN[d.day % 7]}${d.relaxed ? ' (relaxed)' : ''}</b><br>${d.score} riders, ${d.lines.length} line${d.lines.length === 1 ? '' : 's'}`
        : d ? '<b>A game this browser can’t open yet</b>' : '<b>No game</b>'}</p>
      <p class="cvwhen">${when ? 'Saved ' + when : ''}</p>
      <button class="btn${more ? ' pri' : ''}" id="${k === 'local' ? 'cvLocal' : 'cvCloud'}">${btn}</button></div>`;
  };
  const localAt = mine && Number.isFinite(mine.at) ? mine.at : NaN, cloudAt = theirs && Number.isFinite(theirs.at) ? theirs.at : timeOf(o.at);
  openVeil(`<h2>Two ${name} games</h2>
    <p>${live ? 'The game you’re playing here' : 'This device'} and your account have different ${name} games saved, ${kin ? 'played on separately from the same start' : 'started separately'}, so one can’t carry on from the other. Choose the one to keep.</p>
    <div class="cvpick">${opt('local', mine, live ? 'Playing here' : 'This device', whenText(localAt), live ? 'Keep the game you’re playing' : 'Keep this device’s game')}${opt('cloud', theirs, 'Your account, from another device', whenText(cloudAt), 'Keep the account’s game')}</div>
    <p class="small">The game you don’t keep is deleted, on this device and on your account, and can’t be brought back.</p><p class="small cvmsg" id="cvMsg" role="alert" hidden></p>`);
  $('#card').classList.add('cvcard');
  cloudOpen = true;
  document.querySelectorAll('#card .cvmap').forEach(c => { const d = c.dataset.k === 'local' ? mine : theirs; if (validSave(d)) drawSavePreview(c, d); else c.classList.add('none'); });
  const say = t => { const el = $('#cvMsg'); el.textContent = t; el.hidden = false; };   // over the card: a toast would be under it
  const done = which => {
    if (cloudAsk !== o) return;
    // opening a game this browser can't open would clear it, here and then on the account
    if (which === 'cloud' && live && o.cloud !== null && !validSave(theirs)) { say('That game can’t be opened on this browser yet.'); return; }
    if (which === 'cloud' && !useSave(id, o.cloud)) { say('This browser isn’t letting the game save: it’s blocking or out of storage.'); return; }
    cloudAsk = null; cloudOpen = false;
    if (which === 'local' || !G) { closeVeil(); if (G) G.paused = false; }
    o.pick(which);
  };
  $('#cvCloud').onclick = () => done('cloud');
  $('#cvLocal').onclick = () => done('local');
  ($('#card .cvopt .btn.pri') || $('#cvCloud')).focus({ preventScroll: true });   // the card opens at its heading
}
function showMenu() { closeVeil(); $('#viewbar').hidden = true; $('#hud').hidden = true; $('#menu').hidden = false; }
function toMenu() { if (G && G.test) { leaveTest(); return; } if (G && G.tut) { tutExit(); return; } autosave(); G = null; drag = null; showMenu(); buildMenu(); }
function setSpeed(s, byPlayer = false) {
  if (!G) return;
  G.speed = s; if (s) { G.lastSpeed = s; forgetUndo(); } hudDirty = true;
  ['sp0', 'sp1', 'sp2'].forEach((id, i) => $('#' + id).setAttribute('aria-pressed', String(i === s)));
  if (byPlayer && !s) autosave();   // the player paused
}
// Weekly upgrades: each city has a fixed list, the same in every game, so a score never depends on the luck of
// the draw. Entry n is the pair offered at the end of week n: L a new line, X two more crossings, C a carriage,
// I an interchange. Past the end of the list its last pair repeats. A line offered once all MAX_LINES are owned
// becomes whichever of carriage or interchange the pair doesn't already offer.
const UPGRADE = { L: 'line', X: 'cross', C: 'carriage', I: 'interchange' };
function offersFor(week) {
  const list = G.R.offers.split(' '), pair = [...list[Math.min(week, list.length) - 1]].map(ch => UPGRADE[ch]);
  return pair.map(c => c === 'line' && G.linesOwned >= MAX_LINES ? (pair.includes('carriage') ? 'interchange' : 'carriage') : c);
}
function weekEnd() {
  G.inv.trains++;
  G.modal = { week: G.day / 7, choices: offersFor(G.day / 7) };
  G.saveDue = true;   // saved with the choice open, whichever frame the 8-hour save fell in
  hudDirty = true; showWeek(); sfx('week');
}
const LABEL = { line: 'New line', carriage: 'Carriage', interchange: 'Interchange', cross: '' };
// a line under the upgrades that need one (a new line and more crossings say what they are)
const DESC = { line: '', carriage: 'Six more seats on any train.', interchange: 'Holds 18 riders, who board and change lines faster.', cross: '' };
function choiceIcon(c) {
  if (c === 'line') return `<svg viewBox="0 0 56 40"><path d="M6 30h18l12-12h14" fill="none" stroke="${COLORS[Math.min(G.linesOwned, MAX_LINES - 1)]}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  if (c === 'carriage') return `<svg viewBox="0 0 56 40"><rect x="4" y="13" width="22" height="14" rx="3" fill="${INK}"/><rect x="30" y="13" width="22" height="14" rx="3" fill="none" stroke="${INK}" stroke-width="2.5" stroke-dasharray="4 3"/></svg>`;
  if (c === 'interchange') return `<svg viewBox="0 0 56 40"><circle cx="28" cy="20" r="16" fill="#fff" stroke="${INK}" stroke-width="3"/><circle cx="28" cy="20" r="8" fill="${INK}"/></svg>`;
  return crossIcon(56, 40);
}
function crossIcon(w, h) {
  return G.m.cross === 'bridge'
    ? `<svg viewBox="0 0 56 40" width="${w}" height="${h}"><path d="M4 28h48" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M8 28q20-22 40 0" fill="none" stroke="${INK}" stroke-width="3"/><path d="M4 34q6-3 12 0t12 0 12 0 12 0" fill="none" stroke="${SHORE}" stroke-width="2.5"/></svg>`
    : `<svg viewBox="0 0 56 40" width="${w}" height="${h}"><path d="M10 34V22a18 18 0 0 1 36 0v12" fill="none" stroke="${INK}" stroke-width="4"/><path d="M18 34V24a10 10 0 0 1 20 0v10" fill="none" stroke="${INK}" stroke-width="2.5"/></svg>`;
}
function showWeek() {
  const n = G.modal.week, cr = G.m.cross;
  LABEL.cross = `2 ${cr}s`;
  openVeil(`<h2>Week ${n} done</h2><p>+1 train. Pick an upgrade:</p>
    <div class="choices">${G.modal.choices.map(c => `<button class="choice" data-c="${c}">${choiceIcon(c)}<b>${LABEL[c]}</b>${DESC[c] ? `<span>${DESC[c]}</span>` : ''}</button>`).join('')}</div>`);
  document.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => {
    const c = b.dataset.c;
    if (c === 'line') G.linesOwned = Math.min(MAX_LINES, G.linesOwned + 1);
    else if (c === 'carriage') G.inv.cars++;
    else if (c === 'interchange') G.inv.ix++;
    else G.crossTotal += 2;
    G.modal = null; hudDirty = true; closeVeil(); editDue = true;
  }));
  const f = document.querySelector('.choice'); if (f) f.focus();
}
function gameOver(S) {
  G.over = { S, at: performance.now() }; sfx('over');
  const test = G.test, bk = 'best.' + G.m.id, prev = test ? null : bestOf(G.m.id);
  const rec = { score: G.score, days: Math.floor(G.t / DAY) };
  const isBest = !test && (!prev || G.score > prev.score);
  if (!test) clearSave();
  if (isBest) store.set(bk, rec);
  const info = { city: G.m.id, name: G.m.name, score: G.score, days: rec.days, isBest };
  saveStats();
  if (!test) ULX().over?.(info);
  setTimeout(() => {
    if (!G || !G.over) return;
    const d = Math.floor(G.t / DAY), wk = Math.floor(d / 7), dd = d % 7;
    const nm = esc(G.m.name);
    openVeil(`<h2>A station overflowed</h2><p>Riders waited too long and ${nm}'s network shut down.${test ? ' This was a test game: it isn\'t saved or ranked.' : ''}</p>
      <div class="stat">${G.score}</div><p>riders carried in ${wk} week${wk === 1 ? '' : 's'} and ${dd} day${dd === 1 ? '' : 's'}${isBest ? ', a new best for ' + nm : prev ? ' (best ' + prev.score + ')' : ''}.
      ${G.stations.length} stations, ${G.lines.filter(l => !l.closing).length} lines, ${G.trains.length + G.inv.trains} trains.</p>
      ${G.newly ? `<p class="unl"><svg class="lock" width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><rect x="1.5" y="7.5" width="13" height="9.5" rx="2" fill="currentColor"/><path d="M4.5 7.5V5a3.5 3.5 0 0 1 7 0" fill="none" stroke="currentColor" stroke-width="2"/></svg><span><b>${G.newly.map(id => esc(cityName(id))).join(' and ')} unlocked.</b> Find ${G.newly.length > 1 ? 'them' : 'it'} in the main menu.</span></p>` : ''}
      <div class="row"><button class="btn pri" id="again">Play again</button><button class="btn" id="viewMap">View map</button><button class="btn" id="relax">Continue in relaxed mode</button><button class="btn" id="toCities">${test ? esc(test.back) : 'Main menu'}</button></div>
`);
    $('#again').onclick = playAgain;
    $('#viewMap').onclick = () => viewMap(true);
    $('#relax').onclick = continueRelaxed;
    $('#toCities').onclick = toMenu;
    $('#again').focus();
    if (!test) ULX().card?.($('#card'), info);
  }, 1600);
}
// After a station overflows: the same network carries on and no station can overflow again. The score at the
// overflow is the one that was ranked and saved as a best; what is carried after it isn't ranked and unlocks nothing.
function continueRelaxed() {
  if (!G || !G.over) return;
  G.relaxed = true; G.over = null; G.fx = [];
  for (const S of G.stations) S.oc = 0;
  closeVeil(); hudDirty = true;
  autosave();
}
// After a loss: the whole network as it stood at the overflow, frozen (nothing moves once G.over is set),
// with the results card out of the way; the overflowed station keeps its red ring. The card stays as it
// was (its leaderboard part included) and comes back from the bar, Escape or the menu button.
function viewMap(on) {
  if (!G || !G.over) return;
  G.over.view = on;
  $('#veil').hidden = on; $('#viewbar').hidden = !on;
  (on ? $('#viewBack') : $('#viewMap'))?.focus();
}
function pauseMenu() {
  if (G && G.over && G.over.view) { viewMap(false); return; }
  if (!G || G.over || G.modal) return;
  G.paused = true; autosave();
  openVeil(`<h2 style="margin-bottom:18px">Paused</h2>
    <div class="row"><button class="btn pri" id="resume">Resume</button><button class="btn" id="restart">${G.tut ? 'Restart tutorial' : 'Restart'}</button><button class="btn" id="toCities">${G.test ? esc(G.test.back) : G.tut ? 'Exit tutorial' : 'Main menu'}</button></div>`, true);
  $('#resume').onclick = () => { G.paused = false; closeVeil(); };
  $('#restart').onclick = playAgain;
  $('#toCities').onclick = toMenu;
  if (!G.test && !G.tut) ULX().pause?.($('#card'), G.m.id);   // online: the city's leaderboard, over the paused game
  $('#resume').focus();
}
function openVeil(html, fit = false) { staleOpen = cloudOpen = false; $('#card').innerHTML = html; $('#card').classList.toggle('fit', fit); $('#card').classList.remove('cvcard'); $('#veil').hidden = false; }
function closeVeil() { staleOpen = cloudOpen = false; $('#veil').hidden = true; $('#card').innerHTML = ''; $('#card').classList.remove('cvcard'); }
const controlsHTML = () => $('#controls').content.querySelector('ul').innerHTML;
// Settings, from the main menu: account (online.js fills it in), lifetime stats and the controls.
let settingsOpen = false;
function openSettings() {
  saveStats();
  const t = lifetime(), n = v => Math.floor(v).toLocaleString();
  openVeil(`<h2>Settings</h2>
    <div id="setAcct"></div>
    <h3>Lifetime</h3>
    <div class="stats"><div><b id="stMin">${n(t.sec / 60)}</b><span>minutes played</span></div><div><b id="stRid">${n(t.riders)}</b><span>riders delivered</span></div></div>
    <p class="small" id="stNote">Played on this browser.</p>
    <h3>Welcome screen</h3>
    <label class="tog"><input type="checkbox" id="setWelcome"${welcomeOn() ? ' checked' : ''}><span>Open Underline on the welcome screen</span></label>
    <div class="row" style="margin-top:12px"><button class="btn" id="setTut">Play the tutorial</button></div>
    <div id="setAdmin"></div>
    <details class="ctl"><summary>Controls</summary><ul>${controlsHTML()}</ul></details>
    <div class="row" style="margin-top:18px"><button class="btn pri" id="setDone">Done</button></div>`);
  settingsOpen = true;
  $('#setDone').onclick = closeSettings;
  $('#setWelcome').onchange = e => store.set('welcome', e.target.checked);
  $('#setTut').onclick = startTutorial;
  $('#setDone').focus();
  ULX().settings?.($('#card'));
}
function closeSettings() { if (!settingsOpen) return; settingsOpen = false; closeVeil(); $('#settingsBtn').focus(); }
$('#settingsBtn').onclick = openSettings;
$('#tutBtn').onclick = startTutorial;
$('#wTut').onclick = startTutorial;
$('#wSkip').onclick = $('#wGo').onclick = () => { hideWelcome(); $('#settingsBtn').focus({ preventScroll: true }); };

// ---------- simulation ----------
function tick(dt) {
  if (G.tut) { G.t += dt; tutSpawn(dt); routes(); for (const T of G.trains.slice()) if (T.state !== 'gone') updTrain(T, dt); tutCrowd(dt); return; }
  if (Math.floor((G.t + dt) / SAVE_EVERY) > Math.floor(G.t / SAVE_EVERY)) G.saveDue = true;   // saved after this frame's ticks
  G.t += dt;
  const day = Math.floor(G.t / DAY);
  if (day > G.day) { G.day = day; if (day % 7 === 0) weekEnd(); }
  spawnTick(dt);
  routes();
  for (const T of G.trains.slice()) if (T.state !== 'gone') updTrain(T, dt);
  crowd(dt);
}

// ---------- camera ----------
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
// The view: the region box fitted between the HUD's top and bottom panels (smaller on phones and short
// screens, see index.html), never closer than CAM_MAX so the first few stations aren't blown up on big screens.
const CAM_MAX = 2.5;
function camGoal() {
  const f = regionF(), narrow = W <= 640, short = !narrow && H <= 500;
  let top = narrow ? 70 : short ? 62 : 80, left = 14;
  const bot = narrow ? 124 : short ? 66 : 84, side = 14, b = G.tut && G.tut.box;
  if (b) { if (b.pos === 'side') left = b.right + 12; else top = Math.max(top, b.bottom + 12); }   // clear of the tutorial's panel
  const aw = Math.max(100, W - left - side), ah = Math.max(100, H - top - bot);
  return { s: Math.min(CAM_MAX, aw / (G.pw * f + 30), ah / (G.ph * f + 30)), ox: left + aw / 2, oy: top + ah / 2 };
}
function updCam(dt) {
  const g = camGoal();
  if (G.over && !G.over.view) { const S = G.over.S, s2 = g.s * 1.35; g.ox = g.ox - S.x * s2 * .6; g.oy = g.oy - S.y * s2 * .6; g.s = s2; }
  if (!cam.ready) { Object.assign(cam, g); cam.ready = true; return; }
  const k = 1 - Math.exp(-dt * 2.5);
  cam.s += (g.s - cam.s) * k; cam.ox += (g.ox - cam.ox) * k; cam.oy += (g.oy - cam.oy) * k;
}
const toWorld = (sx, sy) => ({ x: (sx - cam.ox) / cam.s, y: (sy - cam.oy) / cam.s });

// ---------- picking ----------
function stationAt(p, extra = 0) {
  let best = null, bd = Infinity;
  for (const S of G.stations) { const d = Math.hypot(S.x - p.x, S.y - p.y); if (d < stR(S) + px(7) + extra && d - stR(S) < bd) { bd = d - stR(S); best = S; } }
  return best;
}
// How far p is from each car of T, measured to the car's rotated body (0 on it): f(c, dist), c = 0 the lead car.
function carDists(T, p, f) {
  const P = T.line.path; if (!P) return;
  for (let c = 0; c <= T.cars; c++) {
    let d = T.d - T.dir * c * (TLEN + 3);
    if (P.loop) d = ((d % P.total) + P.total) % P.total;
    const q = pointAt(P, d), dx = p.x - q.x - T.vis.x, dy = p.y - q.y - T.vis.y;
    const u = Math.abs(dx * q.tx + dy * q.ty) - TLEN / 2, v = Math.abs(-dx * q.ty + dy * q.tx) - TWID / 2;
    f(c, Math.hypot(Math.max(0, u), Math.max(0, v)));
  }
}
const trainAt = (p, slack = 4) => { const h = trainCarAt(p, slack); return h ? h.T : null; };
// The car nearest p within a few pixels of slack, of a train that passes `ok` if given.
function trainCarAt(p, slack = 4, ok = null) {
  let best = null, bd = 1e9;
  for (const T of G.trains) if (!ok || ok(T)) carDists(T, p, (c, out) => { if (out <= px(slack) && out < bd) { bd = out; best = { T, c }; } });
  return best;
}
// The train a carriage dropped at p joins: the one it's dropped on; else, dropped on a line, the train on that line
// nearest the drop point (to the nearest of its cars), whatever else is near; else one just beside the drop point.
// A train's body is wider than the gap between lanes, so a drop on a train counts only where that train's line is
// as near as any other: on a lane in a bundle, the line under the pointer decides. Never a train on its way off its
// line; null if none. A carriage pulled off a train may come back to it (the caller leaves it where it is).
function carTarget(p) {
  const ok = T => !T.leaving && !T.line.closing, on = trainCarAt(p, 1, ok), sg = segAt(p);
  const lineD = L => L.segs.reduce((m, g) => Math.min(m, distPoly(p, g.pts)), Infinity);
  if (on && (!sg || sg.L === on.T.line || lineD(on.T.line) <= lineD(sg.L) + 1)) return on.T;
  if (sg) {
    let best = null, bd = Infinity;
    for (const T of G.trains) if (T.line === sg.L && ok(T)) carDists(T, p, (c, out) => { if (out < bd) { bd = out; best = T; } });
    return best;
  }
  const near = trainCarAt(p, 12, ok); return near ? near.T : null;
}
function segAt(p) {
  let best = null, bd = LW / 2 + px(9);
  for (const L of G.lines) { if (!valid(L)) continue; for (const s of L.segs) { const d = distPoly(p, s.pts); if (d < bd) { bd = d; best = { L, a: s.a, b: s.b }; } } }
  return best;
}
function handleAt(p) {
  for (const L of G.lines) if (valid(L)) for (const h of L.hd) if (Math.hypot(p.x - h.tx, p.y - h.ty) < 10 + px(9) || distSeg(p.x, p.y, h.x + h.ux * ST_R, h.y + h.uy * ST_R, h.tx, h.ty) < 5 + px(6)) return { L, end: h.end };
  return null;
}
// A train finishing its last trip on its way back to stock: a new line can claim it instead.
const headingHome = T => T.leaving === 'stock' || (!!T.leaving && typeof T.leaving === 'object' && (!G.lines.includes(T.leaving.line) || T.leaving.line.closing));
const lastTrain = T => !T.line.closing && G.trains.filter(t => t.line === T.line && !t.leaving).length <= 1;
// An empty train can be slid along its own line by hand (slideTrain), even a line's last one.
const slides = T => !T.pax.length && valid(T.line);
function pick(p) {
  const h = handleAt(p); if (h) return { kind: 'handle', ...h };
  let S = null; for (const s of G.stations) if (Math.hypot(s.x - p.x, s.y - p.y) <= ST_R) S = s;
  if (S) return { kind: 'station', S };
  const hit = trainCarAt(p);
  if (hit && !hit.T.leaving) {
    // a carriage comes off on its own; the lead car moves the whole train
    const T = hit.T;
    if (hit.c >= 1 && T.cars > (T.carOut ? T.carOut.length : 0)) return { kind: 'car', T };
    return { kind: lastTrain(T) && !slides(T) ? 'lone' : 'train', T };
  }
  S = stationAt(p); if (S) return { kind: 'station', S };
  const sg = segAt(p); if (sg) return { kind: 'seg', ...sg };
  return null;
}

// ---------- editing ----------
function startDrag(p) {
  const h = pick(p);
  if (!h) return;
  if (h.kind === 'handle') drag = h.end === 'loop' ? { kind: 'tee', L: h.L, start: p, hover: stationAt(p), p } : { kind: 'extend', L: h.L, end: h.end, hover: stationAt(p), p };
  else if (h.kind === 'station') {
    if (freeColor() < 0) { toast('All lines are in use. Drag a line’s end to extend it.'); return; }
    if (G.inv.trains <= 0 && !G.trains.some(headingHome)) { toast('No spare trains: a new line needs one'); flashItem('train'); return; }
    drag = { kind: 'new', S: h.S, ci: freeColor(), hover: h.S, p };
  } else if (h.kind === 'train') {
    const T = h.T, held = slides(T);
    drag = { kind: 'train', T, p, start: p, held, slide: held, moved: false, lone: lastTrain(T), dir0: T.dir, stop: -1 };
  }
  else if (h.kind === 'lone') drag = { kind: 'lone', start: p, p };
  else if (h.kind === 'car') drag = { kind: 'car', T: h.T, start: p, p };
  else if (h.kind === 'seg') drag = { kind: 'seg', L: h.L, a: h.a, b: h.b, changed: false, moved: false, start: p, hover: null, p };
}
const endStation = (L, end) => end === 'tail' ? L.st[L.st.length - 1] : L.st[0];
// The station under the pointer during a drag. Edits happen on entering a station; once entered it
// stays "under" until the pointer is clearly clear of it, so jitter at its edge can't toggle it.
function hoverAt(d, p) {
  const S = stationAt(p);
  if (S || !d.hover) return S;
  return Math.hypot(p.x - d.hover.x, p.y - d.hover.y) < ST_R + px(15) ? d.hover : null;
}
function moveDrag(p) {
  drag.p = p;
  const d = drag;
  if (d.kind === 'new') {
    const S2 = hoverAt(d, p);
    if (S2 === d.hover) return;
    d.hover = S2;
    if (S2 && S2 !== d.S) {
      if (!editOK(null, [d.S, S2], false, S2)) return;
      const L = newLine([d.S, S2]);
      if (L) drag = { kind: 'extend', L, end: 'tail', hover: S2, p, fresh: true };
    }
  } else if (d.kind === 'extend') {
    const S2 = hoverAt(d, p);
    if (S2 === d.hover) return;
    d.hover = S2;
    if (!S2) return;
    const L = d.L, st = L.st, tail = d.end === 'tail', endS = endStation(L, d.end);
    if (S2 === endS) {                                 // back over the stop this end hangs from: drop it
      if (st.length > 1) { if (tail) st.pop(); else st.shift(); rebuildAll(); }
      return;
    }
    const other = tail ? st[0] : st[st.length - 1];
    if (S2 === other && st.length >= 3) {
      if (!editOK(L, st, true, S2)) return;
      L.loop = true; if (!tail) st.reverse();
      rebuildAll(); if (d.fresh && !firstTrain(L)) closeLine(L);
      drag = { kind: 'done' }; return;
    }
    if (st.includes(S2)) return;
    const next = tail ? [...st, S2] : [S2, ...st];
    if (!editOK(L, next, false, S2)) return;
    if (tail) st.push(S2); else st.unshift(S2);
    rebuildAll();
  } else if (d.kind === 'tee') {
    // A loop's T: the link on the side you pull toward lets go of the station and becomes a loose end.
    const vx = p.x - d.start.x, vy = p.y - d.start.y;
    if (Math.hypot(vx, vy) < px(10)) return;
    const L = d.L, st = L.st, h = L.hd.find(x => x.end === 'loop');
    if (!L.loop || !h) { drag = { kind: 'done' }; return; }
    const A = st[0], toNext = vx * (h.u1[0] - h.u2[0]) + vy * (h.u1[1] - h.u2[1]) > 0;
    L.loop = false;
    if (toNext) st.push(st.shift());                   // A–st[1] lets go: [st1 … A], loose at the head
    rebuildAll();
    drag = { kind: 'extend', L, end: toNext ? 'head' : 'tail', hover: Math.hypot(p.x - A.x, p.y - A.y) < ST_R + px(15) ? A : stationAt(p), p };
    moveDrag(p);
  } else if (d.kind === 'train' && d.held) {
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > px(4)) d.moved = true;
    if (d.moved) slideTrain(d, p);
  } else if (d.kind === 'lone') {
    if (!d.warned && Math.hypot(p.x - d.start.x, p.y - d.start.y) > px(6)) { d.warned = true; toast('A line keeps at least one train'); }
  } else if (d.kind === 'seg') {
    if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) > px(6)) d.moved = true;
    if (!d.moved) return;
    const S2 = hoverAt(d, p);
    if (S2 === d.hover) return;
    d.hover = S2;
    if (S2) segHover(S2);
  }
}
// Dragging link a–b (b follows a along the line) onto a station.
function segHover(S2) {
  const d = drag, L = d.L, st = L.st, n = st.length;
  const ia = st.indexOf(d.a), ib = st.indexOf(d.b);
  if (ia < 0 || ib < 0) { drag = { kind: 'done' }; return; }
  if (S2 === d.a || S2 === d.b) {
    // Over a stop the held link is attached to: that stop comes off.
    const loose = end => { rebuildAll(); drag = { kind: 'extend', L, end, hover: S2, p: d.p }; };
    if (L.loop) {
      if ((ia === n - 1 && ib === 0 && S2 === d.b) || n <= 3) {
        // the link lets go of S2 and the loop opens there; keep dragging the loose end
        if (ib > 0) st.push(...st.splice(0, ib));      // rotate so b leads and a trails
        L.loop = false; loose(S2 === d.b ? 'tail' : 'head'); return;
      }
    } else if (S2 === st[0] || S2 === st[n - 1]) {
      // a terminus: the link lets go of it and becomes the line's loose end
      const head = S2 === st[0];
      if (head) st.shift(); else st.pop();
      loose(head ? 'head' : 'tail'); return;
    }
    // a stop in the middle: it drops out and the line closes up around it
    const i = st.indexOf(S2), next = st.filter(s => s !== S2);
    if (!editOK(L, next, L.loop)) return;
    st.splice(i, 1);
    const m = st.length;
    if (S2 === d.b) { const ja = st.indexOf(d.a); d.b = st[(ja + 1) % m]; }
    else { const jb = st.indexOf(d.b); d.a = st[(jb - 1 + m) % m]; }
    d.changed = true; rebuildAll(); return;
  }
  if (st.includes(S2)) return;
  const next = st.slice(); next.splice(ia + 1, 0, S2);
  if (!editOK(L, next, L.loop, S2)) return;
  st.splice(ia + 1, 0, S2);
  d.a = S2; d.changed = true; rebuildAll();
}
// An empty train in hand slides along its own line under the pointer, live (it stops running while held): while
// its line is the one nearest the pointer, and near it, the train stands where the pointer is along the line, its
// carriages behind it on the line. Near a stop it sits on the stop, facing off the end at either end of a line. Off
// its line it waits where it was last put, faded, while the pointer carries it to another line or back to stock.
function slideTrain(d, p) {
  const T = d.T, L = T.line, P = L.path; if (!P || !valid(L)) { d.slide = false; return; }
  const pr = project(P, p);
  let other = Infinity;
  for (const M of G.lines) if (M !== L && valid(M)) for (const g of M.segs) other = Math.min(other, distPoly(p, g.pts));
  d.slide = pr.dist <= LW / 2 + px(16) && pr.dist <= other + .5;
  if (!d.slide) return;
  let at = pr.d, dir = d.dir0, stop = -1, near = ST_R;
  for (let i = 0; i < P.st.length; i++) for (const e of P.loop && i === 0 ? [0, P.total] : [P.stopD[i]]) if (Math.abs(pr.d - e) < near) { near = Math.abs(pr.d - e); stop = i; at = e; }
  if (stop >= 0 && !P.loop && (stop === 0 || stop === P.st.length - 1)) dir = dwellDir(P, stop);
  const len = T.cars * (TLEN + 3);
  if (!P.loop && stop < 0) at = dir > 0 ? clamp(at, Math.min(len, P.total), P.total) : clamp(at, 0, Math.max(0, P.total - len));
  T.d = at; T.dir = dir; T.vis = { x: 0, y: 0 }; d.stop = stop; d.slid = true;
}
// Let go where it was slid to: it calls at the stop it sits on, or else runs on to the next stop the way it faces.
function settleTrain(T, d) {
  T.v = 0; T.plan = null; T.vis = { x: 0, y: 0 };
  if (d.stop >= 0) { T.at = T.tgt = d.stop; T.state = 'dwell'; T.dwT = 0; T.act = .12; }
  else { T.state = 'move'; assignNext(T); }
}
// A new line comes with a train from stock.
function firstTrain(L) {
  if (!L.path) return false;
  if (G.inv.trains > 0) { G.trains.push(mkTrain(L, 0)); G.inv.trains--; hudDirty = true; return true; }
  // none in stock: claim one that's finishing its last trip; it joins this line when that trip is done
  const T = G.trains.find(headingHome);
  if (!T) return false;
  T.leaving = { line: L, x: L.st[0].x, y: L.st[0].y };
  toast('Its train joins once it finishes its last trip');
  hudDirty = true; return true;
}
function endDrag(p) {
  const d = drag; drag = null;
  if (!d) return;
  editDue = true;
  if (d.kind === 'extend') {
    const L = d.L;
    if (L.st.length < 2) closeLine(L);
    else if (d.fresh && !firstTrain(L)) closeLine(L);
  } else if (d.kind === 'seg') {
    if (!d.changed && !d.bad && d.L.st.includes(d.a) && d.L.st.includes(d.b)) {
      // flip the bend: ask for the other shape; neighbours adapt if they must (not after a refused move)
      const L = d.L, k = pairKey(d.a, d.b), sh = L.shapeAt.get(k);
      if (!sh || !shapesOf(d.a, d.b).oneBend) return;   // dead straight: nothing to flip
      const had = L.flips.has(k), was = L.flips.get(k);
      L.flips.set(k, sh.cls ^ 1);
      const r = solveAll().res.get(L), now = r && r.links.find(x => x.k === k);
      if (!now || now.s.cls === sh.cls) {
        if (had) L.flips.set(k, was); else L.flips.delete(k);
        sfx('no'); toast('This link can’t bend the other way here'); return;
      }
      rebuildAll();
    }
  } else if (d.kind === 'train') {
    const T = d.T, sg = segAt(p);
    if (!G.trains.includes(T) || T.leaving) return;
    if (d.held && d.slid) settleTrain(T, d);            // slid along its line: it carries on from there
    if (d.held && d.slide) return;
    if (Math.hypot(p.x - d.T._x, p.y - d.T._y) < px(8) && !sg) return;
    if (d.lone && (!sg || sg.L !== T.line)) { toast('A line keeps at least one train'); return; }
    if (sg && sg.L !== T.line) T.leaving = { line: sg.L, x: p.x, y: p.y };
    else if (!sg) T.leaving = 'stock';
    hudDirty = true;
  } else if (d.kind === 'car') {
    // Onto a train or a line: it joins that train, or the line's train nearest where it's dropped (carTarget).
    // Back on (or nearest to) its own train, or on a line with no train to take it: it stays. Anywhere else: back to
    // stock. It uncouples at the train's next stop.
    const T = d.T;
    if (!G.trains.includes(T) || T.leaving || T.cars <= (T.carOut ? T.carOut.length : 0)) return;
    if (Math.hypot(p.x - d.start.x, p.y - d.start.y) < px(8)) return;
    const to = carTarget(p);
    if (to === T || (!to && segAt(p))) return;
    (T.carOut = T.carOut || []).push(to || null);
    sfx('line'); hudDirty = true;
  } else if (d.kind === 'item') {
    if (d.what === 'train' && G.inv.trains > 0) {
      const sg = segAt(p); if (sg) { addTrainAt(sg.L, p); G.inv.trains--; }
    } else if (d.what === 'cars' && G.inv.cars > 0) {
      const T = carTarget(p);
      if (T) { T.cars++; G.inv.cars--; } else toast('Drop a carriage on a train');
    } else if (d.what === 'ix' && G.inv.ix > 0) {
      const S = stationAt(p, 6);
      if (S && !S.ix) { S.ix = true; G.inv.ix--; rebuildAll(); }
    }
    hudDirty = true;
  }
}

// ---------- undo ----------
// While paused, each change (a line drawn, changed or removed, a bend flipped, a train or carriage moved or placed,
// an interchange placed) can be taken back, newest first, one at a time, with the arrow left of the line tags or
// Ctrl+Z. There is no redo. Before each edit what it may change is copied (undoSnap: the lines, trains, stations'
// interchanges and the stock, the very objects with their fields copied, so taking it back puts everything exactly
// as it was); once the edit is done the copy is kept only if something did change (editSig). Running the game
// again, or starting another, forgets them all. Not in the tutorial, whose steps watch what the player does.
const UNDO = { stack: [], pending: null };
const undoOK = () => !!G && G.speed === 0 && !G.tut && !G.over && !G.modal;
const canUndo = () => undoOK() && UNDO.stack.length > 0 && !drag;
function undoSnap() {
  return {
    lines: G.lines.map(L => [L, { ...L, st: L.st.slice(), flips: new Map(L.flips) }]),
    trains: G.trains.map(T => [T, { ...T, pax: T.pax.slice(), vis: { ...T.vis }, carOut: T.carOut ? T.carOut.slice() : null, plan: null }]),
    ix: G.stations.map(S => [S, S.ix]), inv: { ...G.inv }, nid: G.nid,
  };
}
const editSig = () => JSON.stringify([
  G.lines.map(L => [L.id, L.st.map(S => S.id), L.loop, L.closing, [...L.flips]]),
  G.trains.map(T => [T.id, T.line.id, +T.d.toFixed(2), T.dir, T.state, T.cars, T.leaving ? T.leaving.line ? T.leaving.line.id : T.leaving : 0, (T.carOut || []).map(t => t ? t.id : 0)]),
  G.inv, G.stations.map(S => +!!S.ix)]);
function beginEdit() { UNDO.pending = undoOK() ? { snap: undoSnap(), sig: editSig() } : null; }
function endEdit() {
  const q = UNDO.pending; UNDO.pending = null; hudDirty = true;
  if (!q || !undoOK() || editSig() === q.sig) return;
  UNDO.stack.push(q.snap); if (UNDO.stack.length > 200) UNDO.stack.shift();
}
function forgetUndo() { if (UNDO.stack.length || UNDO.pending) { UNDO.stack = []; UNDO.pending = null; hudDirty = true; } }
function undo() {
  if (!canUndo()) return;
  const u = UNDO.stack.pop();
  // each object gets back the fields it had (and loses any it has gained since)
  const put = (o, f) => { for (const k of Object.keys(o)) if (!(k in f)) delete o[k]; return Object.assign(o, f); };
  G.lines = u.lines.map(([L, f]) => put(L, f));
  G.trains = u.trains.map(([T, f]) => put(T, f));
  for (const [S, ix] of u.ix) S.ix = ix;
  G.inv = { ...u.inv }; G.nid = u.nid;
  rebuildAll(); sfx('line'); editDue = true; hudDirty = true;
}

// ---------- input ----------
function evPoint(e) { const r = cv.getBoundingClientRect(); return toWorld(e.clientX - r.left, e.clientY - r.top); }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  touch = e.pointerType === 'touch';
  if (!G || G.over || G.modal || G.paused || drag) return;
  if (e.button !== undefined && e.button !== 0) return;
  const p = evPoint(e);
  beginEdit(); startDrag(p);
  if (drag) {
    cv.setPointerCapture(e.pointerId);
    if (drag.kind === 'train') { const q = trainPos(drag.T); drag.T._x = q.x; drag.T._y = q.y; }
    cv.style.cursor = 'grabbing';
  }
});
cv.addEventListener('pointermove', e => {
  if (!G) return;
  const p = evPoint(e);
  if (drag && drag.kind !== 'item') {
    // Walk the pointer's path in small steps, so a fast flick (or merged pointer events on a busy
    // machine) can't jump over a station without it being picked up or dropped.
    const q = drag.p || p, n = Math.min(200, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) / px(4)));
    for (let i = 1; i <= n && drag && drag.kind !== 'done'; i++) moveDrag(i === n ? p : { x: q.x + (p.x - q.x) * i / n, y: q.y + (p.y - q.y) * i / n });
    return;
  }
  if (drag) return;
  const h = G.over || G.modal ? null : pick(p);
  cv.style.cursor = !h || h.kind === 'lone' ? 'default' : h.kind === 'station' ? 'pointer' : 'grab';
});
const up = e => { if (drag && drag.kind !== 'item') { const p = evPoint(e); if (drag.kind === 'done') { drag = null; editDue = true; } else endDrag(p); cv.style.cursor = 'default'; endEdit(); } };
cv.addEventListener('pointerup', up);
cv.addEventListener('pointercancel', up);
$('#inv').addEventListener('pointerdown', e => {
  const b = e.target.closest('.item');
  if (!b || !G || G.over || G.modal || G.paused || drag) return;
  const k = b.dataset.k;
  if (k === 'cross') return;
  if ((k === 'train' && G.inv.trains <= 0) || (k === 'cars' && G.inv.cars <= 0) || (k === 'ix' && G.inv.ix <= 0)) return;
  e.preventDefault();
  beginEdit(); drag = { kind: 'item', what: k, p: evPoint(e) };
  const mv = ev => { if (drag && drag.kind === 'item') drag.p = evPoint(ev); };
  const end = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (drag && drag.kind === 'item') { endDrag(evPoint(ev)); endEdit(); } };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
});
// Paused, clicking a line's tag removes the line, as taking it off all its stations would: its trains finish
// their trips first (closeLine).
function tabRemove(e) {
  const t = e.target.closest('.tab.used');
  if (!t || !G || G.over || G.modal || G.paused || drag) return;
  const L = G.lines.find(l => l.ci === +t.dataset.ci && !l.closing); if (!L) return;
  if (G.speed !== 0) { toast('Pause to remove a line'); return; }
  beginEdit(); closeLine(L); endEdit(); sfx('line'); editDue = true; hudDirty = true;
}
$('#tabs').addEventListener('click', tabRemove);
$('#undoBtn').onclick = undo;
$('#tabs').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.tab.used')) { e.preventDefault(); e.stopPropagation(); tabRemove(e); } });
$('#sp0').onclick = () => setSpeed(0, true);
$('#sp1').onclick = () => setSpeed(1);
$('#sp2').onclick = () => setSpeed(2);
$('#menuBtn').onclick = pauseMenu;
$('#viewBack').onclick = () => viewMap(false);
function soundUI() { const b = $('#sndBtn'); b.setAttribute('aria-pressed', String(SND.on)); b.setAttribute('aria-label', SND.on ? 'Sound on' : 'Sound off'); b.classList.toggle('off', !SND.on); }
$('#sndBtn').onclick = () => { SND.on = !SND.on; store.set('sound', SND.on); soundUI(); sfx('line'); };
soundUI();
window.addEventListener('keydown', e => {
  if (!G) {
    if (e.key === 'Escape') { if (WEL.on && !settingsOpen) hideWelcome(); else closeSettings(); }
    // Enter presses Continue on the welcome screen as soon as it shows, without waiting for the animation
    else if (e.key === 'Enter' && !e.isComposing && WEL.on && !settingsOpen && $('#veil').hidden && $('#welcome').dataset.back) { e.preventDefault(); $('#wGo').click(); }
    return;
  }
  if (e.code === 'Space' && !G.modal && !G.over && !G.paused) { e.preventDefault(); setSpeed(G.speed ? 0 : G.lastSpeed || 1, true); }
  else if ((e.key === '1' || e.key === '2') && !G.modal && !G.over && !G.paused) setSpeed(+e.key);
  else if (e.key === 'Escape') { if (staleOpen || cloudOpen) return; if (G.paused) { G.paused = false; closeVeil(); } else pauseMenu(); }
  else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !G.paused && canUndo()) { e.preventDefault(); undo(); }
});
window.addEventListener('resize', resize);
// The view sizes itself, so a game can't be zoomed: no trackpad pinch or ctrl+wheel, no Safari gesture
// zoom (pinching the map is already off through touch-action).
window.addEventListener('wheel', e => { if (G && e.ctrlKey) e.preventDefault(); }, { passive: false });
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => { if (G) e.preventDefault(); }, { passive: false });

// ---------- HUD ----------
let toastT = 0;
function toast(msg, ms = 1900) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function flashItem(k) { const b = document.querySelector(`.item[data-k="${k}"]`); if (b) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); } }
const ICON = {
  train: `<svg width="30" height="20" viewBox="0 0 30 20"><rect x="2" y="4" width="26" height="12" rx="3" fill="${INK}"/><circle cx="8.5" cy="10" r="2.3" fill="#fff"/><rect x="12.8" y="7.8" width="4.4" height="4.4" fill="#fff"/><path d="M21.5 7.4l2.6 4.7h-5.2z" fill="#fff"/></svg>`,
  cars: `<svg width="30" height="20" viewBox="0 0 30 20"><rect x="2" y="5" width="12" height="10" rx="2" fill="${INK}"/><rect x="16" y="5" width="12" height="10" rx="2" fill="none" stroke="${INK}" stroke-width="2"/></svg>`,
  ix: `<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff" stroke="${INK}" stroke-width="2.2"/><circle cx="12" cy="12" r="5" fill="${INK}"/></svg>`,
};
let lastHud = '';
function hud() {
  if (!G) return;
  const ct = G.tut ? G.tut.clock : G.t, day = Math.floor(ct / DAY), wd = day % 7, frac = (ct / DAY) % 1;   // a tutorial's clock stands still until it is run on
  const short = W < 480, key = (Math.floor(day / 7) + 1) + ':' + wd + short;
  if (key !== lastHud) {
    lastHud = key;
    $('#weekNo').textContent = 'Week ' + (Math.floor(day / 7) + 1);
    $('#dayName').textContent = short ? DAYN[wd].slice(0, 3) : DAYN[wd];
  }
  document.querySelectorAll('#days i').forEach((c, i) => c.style.setProperty('--f', i < wd ? 1 : i === wd ? frac.toFixed(3) : 0));
  const sc = $('#score'); if (sc.textContent !== String(G.score)) sc.textContent = G.score;
  if (!hudDirty) return;
  hudDirty = false;
  const crossLeft = G.crossTotal - (G.usedX || 0), cn = G.m.cross;
  const items = [['train', G.inv.trains, 'Trains: drag onto a line'], ['cars', G.inv.cars, 'Carriages: drag onto a train'], ['ix', G.inv.ix, 'Interchanges: drag onto a station'], ['cross', crossLeft, cn[0].toUpperCase() + cn.slice(1) + 's left']];
  $('#inv').innerHTML = items.filter(([k, n]) => k === 'train' || k === 'cross' || n > 0 || (k === 'cars' && G.inv.cars) || (k === 'ix' && G.inv.ix))
    .map(([k, n, label]) => `<button class="item${k === 'cross' ? ' static' : ''}" data-k="${k}" title="${label}" aria-label="${label}: ${n}"${n <= 0 && k !== 'cross' ? ' aria-disabled="true"' : ''}>${k === 'cross' ? crossIcon(28, 20) : ICON[k]}<b>${n}</b></button>`).join('');
  // paused, a line in use can be removed by clicking its tag (see #tabs below)
  let h = ''; const del = G.speed === 0 && !G.over;
  for (let i = 0; i < G.linesOwned; i++) {
    const L = G.lines.find(l => l.ci === i && !l.closing) || G.lines.find(l => l.ci === i), used = L && !L.closing;
    h += `<span class="tab ${!L ? 'free' : L.closing ? 'closing' : 'used'}" data-ci="${i}" style="--c:${COLORS[i]}" title="${!L ? 'Free line' : !used ? 'Closing' : del ? 'Click to remove this line' : 'In use (pause to remove it)'}"${used && del ? ' role="button" tabindex="0" aria-label="Remove this line"' : ''}></span>`;
  }
  $('#tabList').innerHTML = h; $('#tabs').classList.toggle('del', del);
  $('#undoBtn').hidden = !(undoOK() && UNDO.stack.length);
}

// ---------- render ----------
function polyPath(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]); }
function strokeCased(pts, color, w) {
  polyPath(pts); ctx.strokeStyle = CASE; ctx.lineWidth = w + 3.2; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}
// Split a polyline into land and water runs; over water (a tunnel or bridge) a line is dotted. The dots are
// spread evenly over each water run, the first and last a full gap from the solid ends, so no dot sits on a
// solid stretch. A run too short for one dot that way takes a little from the dry stretches either side
// (each keeps at least DRY_MIN), and a scrap of land between two water runs is dotted over with them.
const DOT = LW * 1.9, DRY_MIN = ST_R + 4;
const plen = P => { let s = 0; for (let k = 1; k < P.length; k++) s += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return s; };
// [the first s of P, the rest], sharing the point at s
function cutAt(P, s) {
  for (let k = 1; k < P.length; k++) {
    const [x0, y0] = P[k - 1], [x1, y1] = P[k], l = Math.hypot(x1 - x0, y1 - y0);
    if (s <= l) { const t = l ? s / l : 0, q = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]; return [[...P.slice(0, k), q], [q, ...P.slice(k)]]; }
    s -= l;
  }
  return [P.slice(), [P.at(-1)]];
}
function dotsAlong(P) {
  const L = plen(P), n = Math.max(2, Math.min(Math.round(L / DOT), Math.floor(L / (DOT * .9)))), out = [];
  for (let i = 1; i < n; i++) { const q = cutAt(P, L * i / n)[1][0]; out.push(q); }
  return out;
}
function wetParts(pts) {
  const parts = wetRuns(pts);
  // dot over scraps of land between two water runs
  for (let i = 1; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!p.wet && parts[i - 1].wet && parts[i + 1].wet && plen(p.pts) < 2 * DOT) {
      parts.splice(i - 1, 3, { wet: true, pts: [...parts[i - 1].pts, ...p.pts.slice(1), ...parts[i + 1].pts.slice(1)] }); i--;
    }
  }
  // room for at least one dot a full gap from each solid end
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i]; if (!w.wet) continue;
    const A = parts[i - 1], B = parts[i + 1];
    let need = 2 * DOT - plen(w.pts);
    if (need <= 0 || (!A && !B)) continue;
    const share = A && B ? need / 2 : need;
    if (A) { const t = Math.min(share, Math.max(0, plen(A.pts) - DRY_MIN)); if (t > 0) { const [keep, cut] = cutAt(A.pts, plen(A.pts) - t); A.pts = keep; w.pts = [...cut, ...w.pts.slice(1)]; need -= t; } }
    if (B) { const t = Math.min(need, Math.max(0, plen(B.pts) - DRY_MIN)); if (t > 0) { const [cut, keep] = cutAt(B.pts, t); B.pts = keep; w.pts = [...w.pts, ...cut.slice(1)]; } }
  }
  for (const p of parts) if (p.wet) p.dots = dotsAlong(p.pts);
  return parts.filter(p => p.pts.length > 1);
}
function wetRuns(pts) {
  const S = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2.5));
    for (let i = k ? 1 : 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; S.push([x, y, isWater(x, y)]); }
  }
  for (let i = 0; i < S.length; i++) if (S[i][2] && !(S[i - 1] && S[i - 1][2]) && !(S[i + 1] && S[i + 1][2])) S[i][2] = false;   // specks, as crossCount ignores them
  if (!S.some(q => q[2])) return [{ pts, wet: false }];
  const out = []; let cur = null;
  for (const q of S) {
    if (!cur || cur.wet !== q[2]) { const last = cur && cur.pts.at(-1); cur = { wet: q[2], pts: last ? [last] : [] }; out.push(cur); }
    cur.pts.push([q[0], q[1]]);
  }
  return out.filter(p => p.pts.length > 1);
}
// Where a link runs over or right past a station it doesn't stop at, that stretch is drawn hollow.
function holesFor(sg) {
  const out = [], R = ST_R + 16, near = ST_R + LW / 2 + 4, P = sg.pts;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of P) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  for (const S of G.stations) {
    if (S === sg.a || S === sg.b || S.x < x0 - R || S.x > x1 + R || S.y < y0 - R || S.y > y1 + R || distPoly(S, P) > near) continue;
    let cur = null;
    for (let k = 0; k < P.length - 1; k++) {
      const [ax, ay] = P[k], [bx, by] = P[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
      for (let i = k ? 1 : 0; i <= n; i++) {
        const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        if (Math.hypot(x - S.x, y - S.y) < R && !isWater(x, y)) { if (!cur) { cur = []; out.push(cur); } cur.push([x, y]); } else cur = null;   // dry stretches only: crossings stay dotted
      }
    }
  }
  return out.filter(h => h.length > 1);
}
// A deleted line (or one cut to a single stop mid-drag) shows only what its trains still drive: for each,
// the stretch from its last carriage to the stop where it finishes, taken from the very path it runs on.
function ghostSegs(L) {
  const P = L.path; if (!P) return [];
  const span = [];
  for (const T of G.trains) {
    if (T.line !== L) continue;
    const rear = T.d - T.dir * (T.cars * (TLEN + 3) + TLEN / 2 + 1);
    const end = T.state === 'dwell' ? T.d + T.dir * (TLEN / 2 + 1) : (P.loop && T.dir > 0 && T.tgt === 0) ? P.total : P.stopD[T.tgt];
    let a = Math.min(rear, end), b = Math.max(rear, end);
    if (!P.loop) { a = Math.max(0, a); b = Math.min(P.total, b); span.push([a, b]); continue; }
    if (a < 0) { span.push([a + P.total, P.total]); a = 0; }
    if (b > P.total) { span.push([0, b - P.total]); b = P.total; }
    span.push([a, b]);
  }
  span.sort((x, y) => x[0] - y[0]);
  const merged = [];
  for (const [a, b] of span) { const m = merged.at(-1); if (m && a <= m[1] + .5) m[1] = Math.max(m[1], b); else if (b > a + .5) merged.push([a, b]); }
  return merged.map(([a, b]) => {
    const p = pointAt(P, a), q = pointAt(P, b), pts = [[p.x, p.y]];
    for (let k = 0; k < P.C.length; k++) if (P.C[k] > a && P.C[k] < b) pts.push([P.X[k], P.Y[k]]);
    pts.push([q.x, q.y]);
    return { pts, parts: wetParts(pts), holes: [], hstamp: G.stations.length };
  });
}
// Draw links: casings, then colour, then dotted water crossings, then hollows past stations.
function drawSegs(segs, col) {
  ctx.strokeStyle = CASE; ctx.lineWidth = LW + 3.2;
  for (const sg of segs) for (const p of sg.parts) if (!p.wet) { polyPath(p.pts); ctx.stroke(); }
  ctx.strokeStyle = col; ctx.lineWidth = LW;
  for (const sg of segs) for (const p of sg.parts) if (!p.wet) { polyPath(p.pts); ctx.stroke(); }
  const dots = []; for (const sg of segs) for (const p of sg.parts) if (p.wet) dots.push(...p.dots);
  if (dots.length) for (const [r, c] of [[(LW + 3.2) / 2, CASE], [LW / 2, col]]) {
    ctx.beginPath(); for (const [x, y] of dots) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = c; ctx.fill();
  }
  ctx.strokeStyle = PAPER; ctx.lineWidth = LW - 3.4;
  for (const sg of segs) {
    if (sg.hstamp !== G.stations.length) { sg.holes = holesFor(sg); sg.hstamp = G.stations.length; }
    for (const h of sg.holes) { polyPath(h); ctx.stroke(); }
  }
}
// The map (dots + water) is cached in a screen-sized layer and only redrawn when the camera
// has zoomed or panned noticeably; in between it is drawn with a small corrective transform.
const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
let lcam = null;
function drawStatic() {
  const s = cam.s;
  if (!lcam || lcam.m !== G.m || layer.width !== cv.width || layer.height !== cv.height || Math.abs(s / lcam.s - 1) > .004 || Math.abs(cam.ox - lcam.ox) > 2 || Math.abs(cam.oy - lcam.oy) > 2) {
    layer.width = cv.width; layer.height = cv.height;
    const c = lctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    c.setTransform(DPR * s, 0, 0, DPR * s, DPR * cam.ox, DPR * cam.oy);
    const x0 = -cam.ox / s, y0 = -cam.oy / s, x1 = (W - cam.ox) / s, y1 = (H - cam.oy) / s, step = 50;
    c.fillStyle = 'rgba(26,31,41,.07)';
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) c.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
    const wp = G.m.p2d;
    c.fillStyle = WATER; c.fill(wp, 'evenodd');
    c.save(); c.clip(wp, 'evenodd');
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 12; c.stroke(wp);
    c.strokeStyle = SHORE; c.lineWidth = 1.5; c.stroke(wp);
    c.restore();
    lcam = { s, ox: cam.ox, oy: cam.oy, m: G.m };
  }
  const k = s / lcam.s;
  ctx.setTransform(k, 0, 0, k, DPR * (cam.ox - lcam.ox * k), DPR * (cam.oy - lcam.oy * k));
  ctx.drawImage(layer, 0, 0);
}
function render(now) {
  if (SIM) return;     // the editor's hidden play-test copy draws nothing
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  if (!G) return;
  const s = cam.s;
  drawStatic();
  ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * cam.ox, DPR * cam.oy);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // lines: what is left of lines being taken away, then each line whole (its links, the joins under its stops) and
  // the Ts at its ends
  for (const L of G.lines) {
    const col = COLORS[L.ci];
    if (!valid(L)) { ctx.globalAlpha = L.closing ? .5 : .35; drawSegs(ghostSegs(L), col); ctx.globalAlpha = 1; continue; }
    const act = drag && drag.kind === 'seg' && drag.L === L && drag.moved ? L.segs.find(sg => sg.a === drag.a && sg.b === drag.b) : null;
    drawSegs((L.joins || []).concat(L.segs.filter(sg => sg !== act)), col);
    if (act) { ctx.globalAlpha = .25; drawSegs([act], col); ctx.globalAlpha = 1; }
    for (const h of L.hd) {
      if (drag && drag.kind === 'extend' && drag.L === L && drag.end === h.end) continue;
      const px = -h.uy * 9, py = h.ux * 9;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.tx, h.ty); ctx.moveTo(h.tx + px, h.ty + py); ctx.lineTo(h.tx - px, h.ty - py);
      ctx.strokeStyle = CASE; ctx.lineWidth = LW + 3.2; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = LW; ctx.stroke();
    }
  }
  drawDragUnder();
  // trains
  for (const T of G.trains) drawTrain(T);
  // stations
  const blink = (Math.sin(now / 160) + 1) / 2;
  for (const S of G.stations) {
    const age = G.t - S.born, k = age < .5 ? smooth(clamp(age / .5, 0, 1)) * 1.12 - .12 * smooth(clamp((age - .35) / .15, 0, 1)) : 1;
    if (age < 1.6) { ctx.beginPath(); ctx.arc(S.x, S.y, ST_R + age * 22, 0, 7); ctx.strokeStyle = `rgba(26,31,41,${.35 * (1 - age / 1.6)})`; ctx.lineWidth = 2; ctx.stroke(); }
    if (S.oc > 0) {
      const R = ST_R + 11;
      ctx.beginPath(); ctx.arc(S.x, S.y, R, 0, 7); ctx.strokeStyle = 'rgba(229,72,77,.18)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.beginPath(); ctx.arc(S.x, S.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.oc); ctx.strokeStyle = ALERT; ctx.lineWidth = 5; ctx.lineCap = 'butt'; ctx.stroke(); ctx.lineCap = 'round';
    }
    if (S.ix) { ctx.beginPath(); ctx.arc(S.x, S.y, (ST_R + IX_PAD) * k, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke(); }
    const r = ST_R * .82 * k;
    if (r > .5) { shapePath(ctx, S.shape, S.x, S.y, r); ctx.lineWidth = 4.5; ctx.strokeStyle = CASE; ctx.stroke(); ctx.fillStyle = INK; ctx.fill(); }
    if (G.over && G.over.S === S) { ctx.beginPath(); ctx.arc(S.x, S.y, ST_R + 18 + blink * 10, 0, 7); ctx.strokeStyle = ALERT; ctx.lineWidth = 3; ctx.stroke(); }
    // waiting riders
    const n = S.wait.length, show = Math.min(n, 12), bx = S.x + ST_R + (S.ix ? 12 : 7);
    for (let i = 0; i < show; i++) {
      const cx = bx + (i % 6) * 7.4, cy = S.y - 4.2 + Math.floor(i / 6) * 8.4;
      shapePath(ctx, S.wait[i].dest, cx, cy, 2.7); ctx.fillStyle = INK; ctx.fill();
    }
    if (n > 12) { ctx.fillStyle = INK; ctx.font = '600 9px "Barlow Condensed", sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText('+' + (n - 12), bx + 6 * 7.4, S.y + 4.2); }
  }
  // overcrowding: a red ring grows and fades from the timer when it starts and at the halfway warning
  G.fx = G.fx.filter(f => G.t - f.t < 1.6);
  for (const f of G.fx) { const a = (G.t - f.t) / 1.6; ctx.beginPath(); ctx.arc(f.x, f.y, ST_R + 11 + a * 24, 0, 7); ctx.strokeStyle = `rgba(229,72,77,${.6 * (1 - a)})`; ctx.lineWidth = 2; ctx.stroke(); }
  drawDragOver();
  if (G.tut) tutDraw(now);
}
function drawTrain(T) {
  const L = T.line, P = L.path; if (!P) return;
  const col = COLORS[L.ci];
  ctx.globalAlpha = T.leaving ? .55 : valid(L) ? 1 : .35;   // faint while its line is cut to one stop mid-drag
  if (drag && drag.kind === 'train' && drag.T === T && !drag.slide) ctx.globalAlpha = .35;   // sliding, it's drawn as it is
  const base = ctx.globalAlpha, keep = T.cars - (T.carOut ? T.carOut.length : 0), pin = paxInk(col);
  for (let c = 0; c <= T.cars; c++) {
    let d = T.d - T.dir * c * (TLEN + 3);
    if (P.loop) d = ((d % P.total) + P.total) % P.total;
    const q = pointAt(P, d), x = q.x + T.vis.x, y = q.y + T.vis.y;
    // carriages already pulled off ride along faded until the next stop; the one in hand is fainter still
    ctx.globalAlpha = c > keep ? base * .5 : (c === keep && c > 0 && drag && drag.kind === 'car' && drag.T === T) ? base * .35 : base;
    ctx.save(); ctx.translate(x, y); ctx.rotate(headingAt(P, d));
    ctx.beginPath(); ctx.roundRect(-TLEN / 2, -TWID / 2, TLEN, TWID, 3.2);
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    const k = T.rev ? T.cars - c : c, pax = T.pax.slice(k * CAR, k * CAR + CAR);
    pax.forEach((p, i) => { shapePath(ctx, p.dest, -7.4 + (i % 3) * 7.4, -3.2 + Math.floor(i / 3) * 6.4, 2.3); ctx.fillStyle = pin; ctx.fill(); });
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function rubber(pts, color, bad) {
  if (bad) { ctx.save(); ctx.setLineDash([LW * 1.2, LW * 1.1]); strokeCased(pts, ALERT, LW * .8); ctx.restore(); }
  else drawSegs([{ pts, parts: wetParts(pts), holes: [], hstamp: G.stations.length }], color);
}
// Previews use the same shapes the line will take: 90° at most at a stop, off the water if possible.
function drawDragUnder() {
  const d = drag; if (!d || !d.p) return;
  const over = stationAt(d.p);
  if (d.bad && over === d.bad && d.badPts) { for (const pts of d.badPts) rubber(pts, null, true); return; }
  if (d.kind === 'new') {
    if (over === d.S) return;
    rubber(freeShape(d.S, d.p), COLORS[d.ci]);
  } else if (d.kind === 'extend') {
    const L = d.L, st = L.st, S = endStation(L, d.end); if (!S || over === S) return;
    const R = st.length > 1 ? (d.end === 'tail' ? st[st.length - 2] : st[1]) : null;
    ctx.globalAlpha = .85; rubber(freeShape(S, d.p, R ? arriveIdx(L, R, S) : -1), COLORS[L.ci]); ctx.globalAlpha = 1;
  } else if (d.kind === 'seg' && d.moved) {
    const L = d.L, st = L.st, n = st.length, ia = st.indexOf(d.a), ib = st.indexOf(d.b);
    if (ia < 0 || ib < 0) return;
    const prev = ia > 0 ? st[ia - 1] : L.loop ? st[n - 1] : null, next = ib < n - 1 ? st[ib + 1] : L.loop ? st[0] : null;
    const a = freeShape(d.a, d.p, prev && prev !== d.b ? arriveIdx(L, prev, d.a) : -1);
    const b = freeShape(d.p, d.b, -1, next && next !== d.a ? leaveIdx(L, d.b, next) : -1);
    rubber(a.concat(b.slice(1)), COLORS[L.ci]);
  }
}
function drawDragOver() {
  const d = drag; if (!d || !d.p || (d.kind === 'train' && d.slide)) return;
  const { x, y } = d.p;
  // a carriage in hand: the train it would join is outlined (carTarget, as on dropping it)
  const carried = (d.kind === 'item' && d.what === 'cars' && G.inv.cars > 0) || (d.kind === 'car' && Math.hypot(x - d.start.x, y - d.start.y) >= px(8));
  const to = carried ? carTarget(d.p) : null;
  if (to && to !== d.T) {
    const P = to.line.path;
    for (let c = 0; c <= to.cars; c++) {
      let dd = to.d - to.dir * c * (TLEN + 3);
      if (P.loop) dd = ((dd % P.total) + P.total) % P.total;
      const q = pointAt(P, dd);
      ctx.save(); ctx.translate(q.x + to.vis.x, q.y + to.vis.y); ctx.rotate(headingAt(P, dd));
      ctx.beginPath(); ctx.roundRect(-TLEN / 2 - 3, -TWID / 2 - 3, TLEN + 6, TWID + 6, 6); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.restore();
    }
  }
  // A train or carriage held over a line lies along it, in a faded tint of the line it would join: for a train the
  // line under the pointer (as dropping it uses), for a carriage the line of the train it would join (carTarget).
  let onto = null;
  if (d.kind === 'train' || (d.kind === 'item' && d.what === 'train' && G.inv.trains > 0)) { const sg = segAt(d.p); if (sg) onto = sg.L; }
  else if (to) onto = to.line;
  const lie = onto && onto.path ? headingAt(onto.path, project(onto.path, d.p).d) : 0;
  const car = (fill, stroke, w) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(lie); ctx.globalAlpha = .9;
    ctx.beginPath(); ctx.roundRect(-TLEN / 2, -TWID / 2, TLEN, TWID, 3.2); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha = 1;
  };
  const held = d.kind === 'train' || (d.kind === 'car' && Math.hypot(x - d.start.x, y - d.start.y) >= px(8)) || (d.kind === 'item' && d.what !== 'ix');
  if (held && onto) car(fade(COLORS[onto.ci], .45), COLORS[onto.ci], 2);
  else if (d.kind === 'train' || (d.kind === 'car' && held)) car(COLORS[d.T.line.ci], CASE, 1.4);
  else if (d.kind === 'item' && d.what !== 'ix') car(d.what === 'train' ? INK : 'rgba(26,31,41,.55)');
  else if (d.kind === 'item') {
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = .9;
    ctx.beginPath(); ctx.arc(0, 0, ST_R + IX_PAD, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

// ---------- menu ----------
function drawPreview(c, m) {
  prepMap(m);
  const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(200, r.width), h = w / 1.6;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const x = c.getContext('2d'), s = w / (PW * 1.08);
  x.setTransform(dpr * s, 0, 0, dpr * s, dpr * w / 2, dpr * h / 2);
  x.fillStyle = PAPER; x.fillRect(-PW, -PH, PW * 2, PH * 2);
  x.fillStyle = WATER; x.fill(m.p2d, 'evenodd');
  x.strokeStyle = SHORE; x.lineWidth = 2.5; x.stroke(m.p2d);
}
const LOCK = '<svg class="lock" width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><rect x="1.5" y="7.5" width="13" height="9.5" rx="2" fill="currentColor"/><path d="M4.5 7.5V5a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
// The main menu. With one game in progress, its Resume card comes first, ahead of the cities. With more, the cities
// keep their usual order and each one with a game in progress shows it, with Resume and Restart, in its own place.
function buildMenu() {
  const g = $('#cities'), saves = savedGames(), byCity = new Map(saves.map(d => [d.map, d])), one = saves.length === 1;
  menuStale = false;
  const saved = (d, m, made, head) => `<div class="cityc resume${made}" data-resume="${m.id}"><canvas aria-hidden="true"></canvas><span class="tx"><span class="nm">${head}</span><span class="ct">Saved game${d.relaxed ? ', relaxed' : ''}: week ${Math.floor(d.day / 7) + 1}, ${DAYN[d.day % 7]}</span><span class="blurb">${d.score} riders so far on ${d.lines.length} line${d.lines.length === 1 ? '' : 's'}.</span>
    <span class="rbtns"><button class="btn pri" data-act="resume">Resume</button><button class="btn" data-act="restart">Restart</button></span></span></div>`;
  const sm = one && MAPS.find(m => m.id === saves[0].map);
  const resume = sm ? saved(saves[0], sm, '', 'Resume ' + esc(sm.name)) : '';
  const cities = CITY_ORDER.map(id => MAPS.find(m => m.id === id)).filter(Boolean).concat(MAPS.filter(m => !CITY_ORDER.includes(m.id)));
  const soon = '<div class="cityc soon"><div class="soonart" aria-hidden="true"><svg viewBox="0 0 160 90"><path d="M14 68h44l28-28h60" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 12"/><circle cx="14" cy="68" r="8" fill="none" stroke="currentColor" stroke-width="4"/><rect x="78" y="32" width="16" height="16" fill="none" stroke="currentColor" stroke-width="4"/><path d="M146 30l9 16h-18z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/></svg></div><span class="tx"><span class="nm">Coming soon</span><span class="blurb">More cities are on the way.</span></span></div>'.repeat(MAPS.some(m => m.custom) ? 0 : COMING_SOON);   // cities from the editor take its place
  const head = EDITOR_CITIES === 'section' && cities.find(m => m.custom);
  g.innerHTML = resume + cities.map(m => {
    const R = m.rules || RULES[m.id] || RULES.london, b = bestOf(m.id), made = m.custom ? ' made' : '';
    if (m === head) return '<div class="gridhead"><h2>Made by players</h2></div>' + tile(m, R, b, made);
    return tile(m, R, b, made);
  }).join('') + soon;
  function tile(m, R, b, made) {
    if (!one && byCity.has(m.id)) return saved(byCity.get(m.id), m, made, esc(m.name));
    if (!isUnlocked(m.id)) {
      const u = UNLOCK[m.id], fb = bestOf(u.from);
      return `<div class="cityc locked${made}" data-locked="${m.id}"><canvas aria-hidden="true"></canvas><span class="tx"><span class="nm">${LOCK}${esc(m.name)}</span><span class="ct">${esc(m.country)}</span><span class="blurb">${esc(R.blurb)}</span><span class="best">Score ${u.score} in ${esc(cityName(u.from))} to unlock${fb ? ` (your best there: ${fb.score})` : ''}.</span></span></div>`;
    }
    return `<button class="cityc${made}" data-id="${m.id}"><canvas aria-hidden="true"></canvas><span class="tx"><span class="nm">${esc(m.name)}</span><span class="ct">${esc(m.country)}</span><span class="blurb">${esc(R.blurb)}</span><span class="best">${b ? 'Best: ' + b.score + ' riders' : 'Not played yet'}</span></span></button>`;
  }
  g.querySelectorAll('[data-resume]').forEach(rb => {
    const id = rb.dataset.resume;
    rb.querySelector('[data-act=resume]').onclick = () => resumeSave(id);
    rb.querySelector('[data-act=restart]').onclick = () => startCity(id);   // the new game replaces the city's save
    drawPreview(rb.querySelector('canvas'), MAPS.find(m => m.id === id));
  });
  g.querySelectorAll('.cityc[data-id]').forEach(b => {
    b.addEventListener('click', () => startCity(b.dataset.id));
    drawPreview(b.querySelector('canvas'), MAPS.find(m => m.id === b.dataset.id));
  });
  g.querySelectorAll('.cityc[data-locked]').forEach(b => drawPreview(b.querySelector('canvas'), MAPS.find(m => m.id === b.dataset.locked)));
  ULX().menu?.();
}

// ---------- welcome ----------
// Underline opens on a welcome screen, signed in or not, unless the player turned it off in Settings (store
// 'welcome' false): an animation, then the tutorial, which the screen leads to, or Skip, to the main menu. It is
// left out when the page comes back from signing in, when a game was carried over, and in the editor's hidden copy.
// The animation is Seattle: the city's real water, and a network drawn over it line by line around the name (wSea).
const WEL = { on: false, t0: 0, scene: null, key: '', raf: 0, still: false };
const welcomeOn = () => store.get('welcome') !== false;
function showWelcome() {
  const el = $('#welcome');
  WEL.still = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  WEL.on = true; WEL.t0 = performance.now(); WEL.scene = null; WEL.key = '';
  el.classList.remove('out'); el.hidden = false;
  $('#menu').inert = true;   // the menu waits behind it
  welMode();
  cancelAnimationFrame(WEL.raf); WEL.raf = requestAnimationFrame(welFrame);
  $('.wbox').focus({ preventScroll: true });   // the next Tab reaches the tutorial button
}
// Signed in, a player who has played a level before (on this browser, or on the account's leaderboards) is
// welcomed back with one Continue to the main menu in place of the tutorial. online.js knows who is signed in;
// it calls UL.account() as that changes, and until the session is confirmed goes by whether one is stored.
function playedBefore() {
  if (savedGames().length || lifetime().sec >= 60) return true;
  try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith('underline.best.')) return true; } catch (e) { }
  return !!ULX().played?.();
}
function welMode() {
  const back = !!ULX().signedIn?.() && playedBefore();
  $('#wTut').hidden = back; $('#wGo').hidden = !back;
  $('#wSkip').style.visibility = back ? 'hidden' : '';   // keeps its room, so nothing on the screen moves
  $('#wNote').style.visibility = !back && store.get('tutDone') ? '' : 'hidden';   // not on the Continue screen
  $('#welcome').dataset.back = back ? '1' : '';
}
function hideWelcome() {
  if (!WEL.on) return;
  WEL.on = false; cancelAnimationFrame(WEL.raf);
  const el = $('#welcome');
  $('#menu').inert = false;
  if (WEL.still) { el.hidden = true; return; }
  el.classList.add('out'); setTimeout(() => { if (!WEL.on) el.hidden = true; }, 400);
}
function welFrame(now) {
  if (!WEL.on) return;
  const c = $('#wcv'), dpr = Math.min(2, window.devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  // where the words are, laid out (their entrance animations move them a little; this ignores that)
  const bx = $('.wbox').getBoundingClientRect(), at = el => { const r = { x: bx.left + el.offsetLeft, y: bx.top + el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }; r.r = r.x + r.w; r.b = r.y + r.h; r.cx = r.x + r.w / 2; r.cy = r.y + r.h / 2; return r; };
  const B = { title: at($('#wTitle')), kick: at($('.wkick')), btns: at($('.wbtns')), box: at($('.wbox')) };
  B.box.x = bx.left; B.box.y = bx.top; B.box.r = bx.right; B.box.b = bx.bottom; B.box.cx = bx.left + bx.width / 2; B.box.cy = bx.top + bx.height / 2;
  const key = [w, h, dpr, B.title.x, B.title.y, B.title.w, B.btns.y].map(Math.round).join();
  if (key !== WEL.key) { WEL.key = key; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); WEL.scene = wSea(w, h, B); }
  const x = c.getContext('2d'), t = WEL.still ? 40 : ((now || performance.now()) - WEL.t0) / 1000;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  x.lineCap = 'round'; x.lineJoin = 'round';
  WEL.scene(x, t);
  if (!WEL.still) WEL.raf = requestAnimationFrame(welFrame);
}
window.addEventListener('resize', () => { if (WEL.on && WEL.still) requestAnimationFrame(welFrame); });
document.fonts?.ready?.then(() => { if (WEL.on && WEL.still) requestAnimationFrame(welFrame); });

// Drawing for the welcome animations, in CSS pixels, in the game's own look: paths with corners rounded as the
// game rounds them, measured along so part of one can be drawn and trains placed on it.
const W_SH = ['circle', 'triangle', 'square'];
const wMod = (a, n) => ((a % n) + n) % n;
function wPath(pts, rad = 12) {
  const p = roundCorners(pts, rad), cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, cum, len: cum[cum.length - 1] };
}
function wAt(P, d) {
  d = clamp(d, 0, P.len);
  let lo = 1, hi = P.p.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (P.cum[m] < d) lo = m + 1; else hi = m; }
  const a = P.p[lo - 1], b = P.p[lo], k = (d - P.cum[lo - 1]) / ((P.cum[lo] - P.cum[lo - 1]) || 1);
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, a: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
// How far along P the point nearest (x, y) is, and how far from P it is.
function wNear(P, x, y) {
  let best = { d: 0, off: Infinity };
  for (let i = 1; i < P.p.length; i++) {
    const [ax, ay] = P.p[i - 1], [bx, by] = P.p[i], vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1;
    const k = clamp(((x - ax) * vx + (y - ay) * vy) / l2, 0, 1), off = Math.hypot(ax + vx * k - x, ay + vy * k - y);
    if (off < best.off) best = { d: P.cum[i - 1] + k * Math.sqrt(l2), off };
  }
  return best;
}
function wTrace(x, P, d0, d1) {
  x.beginPath();
  const s = wAt(P, d0); x.moveTo(s.x, s.y);
  for (let i = 1; i < P.p.length - 1; i++) if (P.cum[i] > d0 && P.cum[i] < d1) x.lineTo(P.p[i][0], P.p[i][1]);
  const e = wAt(P, d1); x.lineTo(e.x, e.y);
}
// The stretch d0..d1 of a line, cased: solid on land, dotted where it crosses water (wet: [[from, to], ...] along P).
function wLine(x, P, d0, d1, col, lw, wet = []) {
  if (d1 - d0 < .5) return;
  const dry = []; let at = d0;
  for (const [a, b] of wet) { if (b <= at || a >= d1) continue; if (a > at) dry.push([at, a]); at = Math.max(at, b); }
  if (at < d1) dry.push([at, d1]);
  for (const [c, w] of [[CASE, lw + 3.2 * lw / LW], [col, lw]]) {
    x.strokeStyle = c; x.lineWidth = w;
    for (const [a, b] of dry) { wTrace(x, P, a, b); x.stroke(); }
  }
  const dots = [], gap = lw * 1.9;
  for (const [a, b] of wet) {
    const n = Math.max(1, Math.round((b - a) / gap) - 1);
    for (let i = 1; i <= n; i++) { const d = a + (b - a) * i / (n + 1); if (d >= d0 && d <= d1) dots.push(wAt(P, d)); }
  }
  for (const [r, c] of [[(lw + 3.2 * lw / LW) / 2, CASE], [lw / 2, col]]) {
    x.beginPath(); for (const q of dots) { x.moveTo(q.x + r, q.y); x.arc(q.x, q.y, r, 0, Math.PI * 2); }
    x.fillStyle = c; x.fill();
  }
}
// Where along P (rounded) the water is: runs of [from, to] where isWet(x, y).
function wWet(P, isWet) {
  const out = []; let from = null;
  for (let d = 0; d <= P.len + 2; d += 2) {
    const q = wAt(P, Math.min(d, P.len)), w = isWet(q.x, q.y);
    if (w && from === null) from = d; else if (!w && from !== null) { out.push([from, d]); from = null; }
  }
  if (from !== null) out.push([from, P.len]);
  return out;
}
function wTrain(x, P, d, dir, col, k, cars = 0, pax = 0) {
  const pin = paxInk(col);
  for (let c = 0; c <= cars; c++) {
    const q = wAt(P, d - dir * c * (TLEN + 3) * k);
    x.save(); x.translate(q.x, q.y); x.rotate(q.a);
    x.beginPath(); x.roundRect(-TLEN * k / 2, -TWID * k / 2, TLEN * k, TWID * k, 3.2 * k);
    x.fillStyle = col; x.fill(); x.strokeStyle = INK; x.lineWidth = 1.6 * k; x.stroke();
    for (let i = 0; i < Math.min(CAR, pax - c * CAR); i++) {
      shapePath(x, W_SH[(i * 2 + c) % 3], (-7.4 + (i % 3) * 7.4) * k, (-3.2 + Math.floor(i / 3) * 6.4) * k, 2.3 * k);
      x.fillStyle = pin; x.fill();
    }
    x.restore();
  }
}
// A station {x, y, sh, ix}; pop runs 0 to 1 as it appears, growing in with a little overshoot and a ring, as in a game.
function wStation(x, s, k, pop = 1) {
  const R = ST_R;
  if (pop <= 0) return;
  const g = pop >= 1 ? 1 : smooth(clamp(pop / .45, 0, 1)) * 1.14 - .14 * smooth(clamp((pop - .45) / .25, 0, 1));
  if (pop < 1) { x.beginPath(); x.arc(s.x, s.y, R * k + pop * 24 * Math.min(k, 1.5), 0, 7); x.strokeStyle = `rgba(26,31,41,${.35 * (1 - pop)})`; x.lineWidth = 2 * k; x.stroke(); }
  if (s.ix) { x.beginPath(); x.arc(s.x, s.y, (R + IX_PAD) * k * g, 0, 7); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = INK; x.lineWidth = 2.6 * k; x.stroke(); }
  shapePath(x, s.sh, s.x, s.y, R * .82 * k * g);
  x.lineWidth = 4.5 * k; x.strokeStyle = CASE; x.stroke(); x.fillStyle = INK; x.fill();
}
// n riders waiting at a station, a row of them above it to the right, each for one of the other shapes.
function wRiders(x, s, n, k) {
  const other = W_SH.filter(z => z !== s.sh), bx = s.x + ST_R * .55 * k, by = s.y - (ST_R + (s.ix ? IX_PAD : 0) + 7) * k;
  for (let i = 0; i < n; i++) {
    shapePath(x, other[(i + (s.seed || 0)) % other.length], bx + (i % 6) * 7.4 * k, by - Math.floor(i / 6) * 8.4 * k, 2.7 * k);
    x.fillStyle = INK; x.fill();
  }
}
// A train running along a line and back, standing `dwell` seconds at each stop (distances along the line, its two
// ends first and last): the timetable, then where it is at time t and how long since it last left stop i.
function wTimetable(stops, v, dwell, endDwell = dwell) {
  const n = stops.length, seq = [...Array(n).keys()].concat([...Array(Math.max(0, n - 2)).keys()].map(i => n - 2 - i)), ev = [];
  let T = 0;
  seq.forEach((a, j) => {
    const b = seq[(j + 1) % seq.length], dw = a === 0 || a === n - 1 ? endDwell : dwell, dir = Math.sign(stops[b] - stops[a]) || 1;
    ev.push({ s: a, t0: T, t1: T + dw, dir }); T += dw;
    const dur = Math.abs(stops[b] - stops[a]) / v + .45;
    ev.push({ a, b, t0: T, t1: T + dur, dir }); T += dur;
  });
  return { stops, ev, T };
}
function wWhere(S, t) {
  const ph = wMod(t, S.T), e = S.ev.find(q => ph < q.t1) || S.ev[S.ev.length - 1];
  if (e.s !== undefined) return { d: S.stops[e.s], dir: e.dir, at: e.s, k: (ph - e.t0) / (e.t1 - e.t0 || 1), leg: S.ev.indexOf(e) };
  return { d: lerp(S.stops[e.a], S.stops[e.b], smooth((ph - e.t0) / (e.t1 - e.t0))), dir: e.dir, at: -1, leg: S.ev.indexOf(e) };
}
function wSince(S, i, t) {
  const ph = wMod(t, S.T); let best = Infinity;
  for (const e of S.ev) if (e.s === i) best = Math.min(best, ph >= e.t0 && ph < e.t1 ? 0 : wMod(ph - e.t1, S.T));
  return best;
}
const wEase = (t, a, b) => smooth(clamp((t - a) / (b - a), 0, 1));
// When a line drawn with wEase from a to b reaches fraction f of its length.
function wReach(f, a, b) { let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (smooth(m) < f) lo = m; else hi = m; } return a + (b - a) * lo; }

// Seattle's water, for the welcome animation: the game's own Seattle map, in its map units.
let W_SEA = null;
function wSeaMap() {
  if (W_SEA) return W_SEA;
  const m = MAPS.find(q => q.id === 'seattle'); if (!m) return null;
  prepMap(m);
  const polys = m.water.map(r => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    return { r, x0, y0, x1, y1 };
  });
  // inside an odd number of rings (islands are rings inside the water); a ring wholly to one side can't change that
  const wet = (x, y) => {
    let c = false;
    for (const P of polys) {
      if (y < P.y0 || y > P.y1 || x < P.x0 || x > P.x1) continue;
      const r = P.r, n = r.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (r[j] - r[i]) * (y - yi) / (yj - yi) + r[i]) c = !c; }
    }
    return c;
  };
  return W_SEA = { p2d: m.p2d, wet };
}
// A polyline moved sideways by off (to the left of the way it runs; y down, so up when it runs east), corners mitred.
function wOffset(pts, off) {
  const nrm = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; };
  return pts.map((b, i) => {
    const a = pts[i - 1], c = pts[i + 1], n1 = a ? nrm(a, b) : nrm(b, c), n2 = c ? nrm(b, c) : n1;
    const mx = n1[0] + n2[0], my = n1[1] + n2[1], d = (mx * n1[0] + my * n1[1]) || 1;
    return [b[0] + mx * off / d, b[1] + my * off / d];
  });
}
// The part of a polyline inside the rectangle (x0, y0)-(x1, y1), for one that goes in and out once; null if it misses.
function wTrim(pts, x0, y0, x1, y1) {
  const inside = p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  const cut = (p, q) => {                              // where p (inside) to q leaves the rectangle
    let t = 1;
    for (const [d, lo, hi, a] of [[q[0] - p[0], x0, x1, p[0]], [q[1] - p[1], y0, y1, p[1]]]) {
      if (d > 0) t = Math.min(t, (hi - a) / d); else if (d < 0) t = Math.min(t, (lo - a) / d);
    }
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  // a path can cross the rectangle between two points outside it: sample each segment to find the first and last inside
  const fine = [];
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); for (let j = 0; j < n; j++) fine.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, i]); }
  fine.push([...pts.at(-1), pts.length - 1]);
  const f = fine.findIndex(inside), l = fine.findLastIndex(inside);
  if (f < 0) return null;
  const A = f > 0 ? cut(fine[f], fine[f - 1]) : pts[0], Z = l < fine.length - 1 ? cut(fine[l], fine[l + 1]) : pts.at(-1);
  return [A, ...pts.slice(fine[f][2] + 1, fine[l][2] + 1).filter((p, i, arr) => true), Z].filter((p, i, arr) => !i || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > .01);
}
// The welcome animation. Central Seattle, between Elliott Bay and Lake Washington, is set under the name (the name
// spans about 420 map units, from the bay to the lake) and the routes (wSeaRoutes) are drawn in map units around it,
// dotted wherever they bridge water; a line or a stop the screen has no room for is left out.
function wSea(w, h, B) {
  const SEA = wSeaMap(); if (!SEA) return () => { };
  const T = B.title, k = clamp(Math.min(w, h * 1.3) / 900, .72, 1.15), gap = GAP * k;
  const s = Math.max(T.w / 420, w / 2300, h / 1400), X0 = -15, YB = -5, yb = T.b + 10 * k + gap;
  const ox = T.cx - X0 * s, oy = yb - YB * s, M = ([a, b]) => [ox + a * s, oy + b * s];
  const g = gap / s, xa = X0 - (T.w / 2 + 8 * k) / s, xb = X0 + (T.w / 2 + 8 * k) / s;
  const wet = (px, py) => SEA.wet((px - ox) / s, (py - oy) / s);
  // the free bands above and below the words, and the room beside them, in map units
  const wy = py => YB + (py - yb) / s, wx = px => X0 + (px - T.cx) / s;
  // (a band too thin for a line and its stops gets none)
  const lay = { g, xa, xb, YB, top: B.kick.y > 70 * k ? wy(B.kick.y / 2 - 6) : null, bot: h - B.box.b > 70 * k ? wy((B.box.b + h) / 2 + 6) : null,
    tt: wy(T.y), kt: wy(B.kick.y), br: wx(B.btns.r), bb: wy(B.btns.b), vb: wy(h) };   // the name's top, the kicker's, the buttons' right and foot, the screen's foot
  const defs = wSeaRoutes(lay), m = 40;
  const lines = defs.lines.map(L => {
    const pts = wTrim(wOffset(L.route, L.lane * g).map(M), -m, -m, w + m, h + m);
    if (!pts) return null;
    const P = wPath(pts, 16 * k);
    return { ...L, P, wet: wWet(P, wet), st: [] };
  });
  // a stop on dry land: where it was asked for or the nearest dry spot along its line, with room either side
  const dryAt = (L, px, py) => {
    const d0 = wNear(L.P, px, py).d, ok = d => [0, -14, 14].every(e => !wet(wAt(L.P, d + e * k).x, wAt(L.P, d + e * k).y));
    for (let e = 0; e < 140 * k; e += 4) for (const d of [d0 + e, d0 - e]) if (d > 20 && d < L.P.len - 20 && ok(d)) return d;
    return null;
  };
  const stations = [];
  defs.stations.forEach(([want, a, b, sh, ix], i) => {
    const on = want.filter(li => lines[li]), L0 = lines[on[0]], [px, py] = M([a, b]);   // the first line listed places it
    if (!L0 || px < 16 || px > w - 16 || py < 16 || py > h - 16) return;
    const d = dryAt(L0, px, py); if (d === null) return;
    const q = wAt(L0.P, d), S = { x: q.x, y: q.y, sh, ix: !!ix, seed: i, pop: Infinity, on: [] };
    if (on.some(li => wNear(lines[li].P, S.x, S.y).off > gap * 1.6)) return;   // moved off a line it was to share
    S.ix = on.length > 1 && S.ix;
    for (const li of on) { const L = lines[li], d = wNear(L.P, S.x, S.y).d; L.st.push({ S, d }); }
    stations.push(S);
  });
  for (const [i, L] of lines.entries()) {
    if (!L) continue;
    L.st.sort((p, q) => p.d - q.d);
    L.st.forEach((q, j) => { q.S.pop = Math.min(q.S.pop, wReach(q.d / L.P.len, L.t0, L.t0 + L.dur) - .05); q.S.on.push({ L: i, j: j + 1 }); });
    L.tt = wTimetable([0, ...L.st.map(q => q.d), L.P.len], 100 * k, .65, 1.3);
  }
  const halo = { x: B.box.cx, y: (B.title.y + B.title.b) / 2, rx: T.w / 2 + 70 * k, ry: (B.title.b - B.kick.y) / 2 + 40 * k };
  const trainsOf = (L, t) => [0, 1].map(m => t - L.t0 - L.dur - m * L.tt.T / 2).filter(tl => tl >= 0);
  return (x, t) => {
    x.globalAlpha = wEase(t, 0, .6);
    x.save(); x.transform(s, 0, 0, s, ox, oy);
    x.fillStyle = WATER; x.fill(SEA.p2d, 'evenodd');
    x.clip(SEA.p2d, 'evenodd'); x.lineJoin = 'round';
    x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 12; x.stroke(SEA.p2d);
    x.strokeStyle = SHORE; x.lineWidth = 1.5; x.stroke(SEA.p2d);
    x.restore();
    // a soft clearing of paper over the water behind the words (the lines stay on top of it)
    x.save(); x.translate(halo.x, halo.y); x.scale(halo.rx / halo.ry, 1);
    const gr = x.createRadialGradient(0, 0, 0, 0, 0, halo.ry);
    gr.addColorStop(0, 'rgba(236,238,231,.9)'); gr.addColorStop(.6, 'rgba(236,238,231,.8)'); gr.addColorStop(1, 'rgba(236,238,231,0)');
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, halo.ry, 0, 7); x.fill(); x.restore();
    x.globalAlpha = 1;
    for (const L of lines) if (L) wLine(x, L.P, 0, L.P.len * wEase(t, L.t0, L.t0 + L.dur), L.col, LW * k, L.wet);
    lines.forEach((L, i) => L && trainsOf(L, t).forEach((tl, m) => { const q = wWhere(L.tt, tl); wTrain(x, L.P, q.d, q.dir, L.col, k, (i + m) % 2, 2 + (q.leg + i + m) % 5); }));
    for (const S of stations) {
      wStation(x, S, k, clamp((t - S.pop) / .7, 0, 1));
      let since = Infinity, live = false;
      for (const o of S.on) for (const tl of trainsOf(lines[o.L], t)) { live = true; since = Math.min(since, wSince(lines[o.L].tt, o.j, tl), tl); }
      if (live) wRiders(x, S, Math.min(4, Math.floor(since / 1.4)), k);
    }
  };
}
// The routes, in Seattle's map units (x east, y south; the name's middle at x -15, the bundle's middle lane at YB):
// each line's route and its lane in the bundle (+1 the top), and the stops: [lines, x, y, shape, interchange]. The
// trunk's blue and red come from Magnolia, I-5 from the University District over the Ship Canal Bridge and round Lake
// Union's south end and the U, I-90 from West Seattle over the lake to Mercer Island, and 520 runs along the top. I-5
// can't go straight down through the name, which spans the city from the bay to the lake, so it rides the bundle under
// the name through downtown and leaves it for the south beside the buttons, crossing the trunk's two lines (on a phone,
// where the buttons fill the width and there is only water beside them, it ends downtown).
function wSeaRoutes({ g, xa, xb, YB, top, bot, tt, kt, br, bb, vb }) {
  const nw = -190, cA = xa - (YB - nw);                // the trunk from Magnolia, and where it turns down to the bundle
  const xd = br + 28, south = xd < 150;                 // where I-5 leaves for the south: east of the buttons, if that's land
  const y5 = YB - g, xv = xa - .3 * g, yv = tt - 6;     // I-5 under the name (the top lane), and round the U's top corner
  const yh = kt - 18, x2 = xv + (yv - yh);              // and along above the name to it
  const end5 = south ? [[xd, y5], [xd, 900]] : [[Math.min(110, xb - 70), y5]];
  const lines = [
    { col: '#386BA9', lane: 0, route: [[-900, nw], [cA, nw], [xa, YB], [400, YB], [510, YB - 110], [900, YB - 110]] },
    { col: '#E5412D', lane: -1, route: [[-900, nw], [cA, nw], [xa, YB], [900, YB]] },
    { col: '#0F8C8C', lane: 0, route: [[0, -900], [0, yh], [x2, yh], [xv, yv], [xv, y5], ...end5] },
  ];
  const stations = [
    [[0, 1], -455, nw, 'circle', 1], [[0, 1], cA + 40, nw + 40, 'triangle', 1],
    [[1], 470, YB, 'square'], [[0], 455, YB - 55, 'triangle'],
    [[0, 1, 2], south ? xd : end5[0][0], YB, 'square', 1],   // where I-5 leaves the bundle (placed by the middle lane)
    [[2], -130, yh, 'triangle'],
  ];
  // I-90: West Seattle over the Duwamish to SODO, up to the bridge (meeting I-5) and over the lake to Mercer Island
  const iy = Math.max(190, bb + 30);
  if (south) stations.push([[2], xd, (Math.max(iy, bb) + vb) / 2, 'triangle']);
  if (bot !== null) {
    const xe = south ? Math.min(40, xd - 40) : 40, n = lines.length;
    lines.push({ col: '#6B367E', lane: 0, route: [[-900, bot], [xe - (bot - iy), bot], [xe, iy], [900, iy]] });
    stations.push([[n], -400, bot, 'triangle'], [[n], -90, bot, 'square'], [[n], 420, iy, 'circle']);
    if (south) stations.push([[n, 2], xd, iy, 'circle', 1]);
  }
  // 520: Fremont and the University, then down to the bridge to the Eastside
  if (top !== null) {
    const dn = clamp(-205 - top, 0, 60), n = lines.length;
    lines.push({ col: '#1D7C41', lane: 0, route: [[-900, top], [190, top], [190 + dn, top + dn], [900, top + dn]] });
    stations.push([[n, 2], 0, top, 'circle', 1], [[n], -330, top, 'square'], [[n], 120, top, 'triangle'], [[n], 470, top + dn, 'square']);
  }
  // in order: the trunk's two lines come in briskly, then each line takes half as long again as the one before, the
  // first of them 2.2 s in and each after as the last slows to a stop, the last finished 20 seconds in (none taking
  // over 9 seconds, so where the screen has room for only one or two more they are done sooner)
  const m = lines.length - 2, r = 1.5, o = .6, S = 2.2;
  const base = Math.min((20 - S + (m - 1) * o) * (r - 1) / (r ** m - 1), 9 / r ** (m - 1));
  let t0 = S;
  lines.forEach((L, i) => {
    if (i < 2) { L.t0 = .55 + i * .42; L.dur = 1.5; return; }
    L.dur = base * r ** (i - 2); L.t0 = t0; t0 += L.dur - o;
  });
  return { lines, stations };
}


// ---------- tutorial ----------
// A guided first game on a small made-up city, a step at a time. Each step says what to do and, where it asks for a
// move, a hand shows it on the map; the step goes on once the player has made it (or presses Skip, which makes it for
// them). Steps that only explain go on with Next. Stations appear when a step needs them, riders come slowly, no
// station can overflow, the clock stands still until the week's end is shown, and nothing is saved, ranked or added
// to the lifetime stats. It opens from the welcome screen, the main menu's Tutorial button and Settings.
let TUT = null;
// Where its stations appear (tall screens get the plan turned a quarter, the river along the bottom).
const TUT_ST = { a: [-180, 15, 'circle'], b: [-40, 15, 'triangle'], c: [40, -55, 'square'], d: [-110, 85, 'square'], e: [-205, -80, 'triangle'], f: [-85, -90, 'circle'], g: [210, -10, 'star'] };
function tutMap(tall) {
  const T = ([x, y]) => tall ? [y, x] : [x, y];
  const mid = roundCorners([[110, -760], [115, -300], [140, -120], [135, 40], [160, 200], [185, 760]], 160);
  const bank = side => mid.map(([x, y]) => T([x + side * 25, y]));
  return { id: 'tutorial', name: 'Tutorial', country: '', cross: 'tunnel', extent: EXTENT.slice(), palette: 'london', tut: true,
    water: [bank(-1).concat(bank(1).reverse()).flat()],
    rules: { lines: 3, trains: 3, cross: 2, speed: 1, spawn: 1, ramp: 0, burst: 0, pile: 0, fail: 1, spDay: Infinity, spGap: 1, special: [], offers: 'CI', blurb: '' } };
}
function startTutorial() {
  hideWelcome(); if (settingsOpen) { settingsOpen = false; closeVeil(); }
  const tall = innerHeight > innerWidth * 1.15;
  TUT = tutMap(tall);
  startCity('tutorial', false);
  if (!G || !G.m.tut) return;
  G.tut = { tall, i: -1, st: {}, clock: 0, clockTo: null, doneAt: null, g0: 0, key: '', box: null };
  $('#coach').hidden = false;
  tutGo(0);
}
// Back from the tutorial: to the main menu, or straight into a game (then = a city id, or 'resume' for the game saved last).
function tutExit(then) {
  G = null; drag = null; TUT = null;
  $('#coach').hidden = true; $('#toast').style.top = '';
  document.querySelectorAll('.tutglow').forEach(e => e.classList.remove('tutglow'));
  if (then === 'resume') { const sv = savedGames()[0]; if (sv && resumeSave(sv.map)) return; }
  else if (then) { startCity(then); return; }
  showMenu(); buildMenu();
}
const TS = k => G.tut.st[k];
function tutStation(k) {
  if (TS(k)) return TS(k);
  const [x, y, sh] = TUT_ST[k], S = G.tut.tall ? placeStation(y, x, sh) : placeStation(x, y, sh);
  S.pt = rnd(3, 6); return G.tut.st[k] = S;
}
function tutRiders(k, dest, n) { const S = TS(k); if (S) for (let i = 0; i < n; i++) S.wait.push({ dest }); G.routesDirty = true; }
const lineWith = (...S) => G.lines.find(L => valid(L) && S.every(s => s && L.st.includes(s)));
const onLine = S => !!S && G.lines.some(L => valid(L) && L.st.includes(S));
// The line end (its T) nearest station S, of any line that isn't a loop.
function endNear(S) {
  let best = null, bd = Infinity;
  for (const L of G.lines) if (valid(L) && !L.loop) for (const h of L.hd) {
    if (h.end === 'loop') continue;
    const E = endStation(L, h.end), d = Math.hypot(E.x - S.x, E.y - S.y);
    if (d < bd) { bd = d; best = { L, h }; }
  }
  return best;
}
// The middle of the link from a to b on L (or of L's first link, if they aren't next to each other on it).
function linkMid(L, a, b) {
  const sg = L.segs.find(g => (g.a === a && g.b === b) || (g.a === b && g.b === a)) || L.segs[0];
  if (!sg) return null;
  const pts = sg.pts, half = plen(pts) / 2; let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (acc + l >= half) { const f = (half - acc) / (l || 1); return { x: lerp(pts[k - 1][0], pts[k][0], f), y: lerp(pts[k - 1][1], pts[k][1], f) }; }
    acc += l;
  }
  return { x: pts[0][0], y: pts[0][1] };
}
// The middle of a stock item (a train, carriage or interchange at the bottom left), on the map.
function itemPt(k) {
  const b = document.querySelector(`#inv .item[data-k="${k}"]`); if (!b) return null;
  const r = b.getBoundingClientRect(), c = cv.getBoundingClientRect();
  return toWorld(r.left + r.width / 2 - c.left, r.top + r.height / 2 - c.top);
}
// What Skip does in place of the player: the same edits their move would have made.
function tutExtend(S) {
  const e = endNear(S); if (!e || e.L.st.includes(S)) return;
  if (e.h.end === 'tail') e.L.st.push(S); else e.L.st.unshift(S);
  rebuildAll();
}
function tutLine(st) {
  if (freeColor() < 0) return null;
  if (G.inv.trains <= 0 && !G.trains.some(headingHome)) G.inv.trains = 1;
  const L = newLine(st); if (L && !firstTrain(L)) { closeLine(L); return null; }
  return L;
}
const TUT_STEPS = [
  { title: 'Stations and riders', info: true,
    text: 'This is a city. The little shapes beside each station are riders. Each one wants to get to a station of that shape.',
    enter() { tutStation('a'); tutStation('b'); tutRiders('a', 'triangle', 2); tutRiders('b', 'circle', 1); },
    rings: () => [TS('a'), TS('b')] },
  { title: 'Draw a line',
    text: 'Drag from the circle station to the triangle station.',
    done: () => !!lineWith(TS('a'), TS('b')),
    auto: () => tutLine([TS('a'), TS('b')]),
    ghost: () => [TS('a'), TS('b')] },
  { title: 'Trains',
    text: () => `Your line came with a train. It picks riders up and drops them off where they want to go. Delivered: ${clamp(G.score - G.tut.s0, 0, 3)} of 3.`,
    enter() { G.tut.s0 = G.score; if (!lineWith(TS('a'), TS('b'))) tutLine([TS('a'), TS('b')]); tutRiders('b', 'circle', 1); },
    done: () => G.score - G.tut.s0 >= 3,
    auto() { G.tut.s0 = G.score - 3; } },
  { title: 'Extend a line',
    text: 'A new station! Drag the end of your line, the T shape, onto the square.',
    enter() { tutStation('c'); tutRiders('a', 'square', 1); },
    done: () => onLine(TS('c')),
    auto: () => tutExtend(TS('c')),
    ghost: () => { const e = endNear(TS('c')); return e && [{ x: e.h.tx, y: e.h.ty }, TS('c')]; } },
  { title: 'Add a stop in between',
    text: 'Grab your line between the circle and the triangle, and drag it onto the new square.',
    enter() { tutStation('d'); tutRiders('d', 'circle', 1); },
    done: () => onLine(TS('d')),
    auto() {
      const a = TS('a'), b = TS('b'), d = TS('d'), L = lineWith(a, b);
      const i = L ? L.st.indexOf(a) : -1, j = L ? L.st.indexOf(b) : -1;
      if (L && Math.abs(i - j) === 1) { L.st.splice(Math.max(i, j), 0, d); rebuildAll(); } else tutExtend(d);
    },
    ghost: () => { const L = lineWith(TS('a'), TS('b')) || lineWith(TS('a')); return L && [linkMid(L, TS('a'), TS('b')), TS('d')]; } },
  { title: 'A second line',
    text: 'Each colour at the bottom is a line you can use. Draw a new one: drag from the new triangle, through the circle, to the square.',
    enter() { tutStation('e'); tutStation('f'); tutRiders('e', 'square', 1); tutRiders('f', 'triangle', 1); },
    glow: () => ['#tabs'],
    done: () => G.lines.filter(valid).length >= 2 && onLine(TS('e')) && onLine(TS('f')),
    auto() { if (!tutLine([TS('e'), TS('f'), TS('c')])) { tutExtend(TS('f')); tutExtend(TS('e')); } },
    ghost: () => [TS('e'), TS('f'), TS('c')] },
  { title: 'Cross the river',
    text: () => { const n = Math.max(0, G.crossTotal - (G.usedX || 0)); return `Lines can tunnel under water. You have ${n} tunnel${n === 1 ? '' : 's'}, shown at the bottom left. Extend a line across the river to the star.`; },
    enter() { tutStation('g'); tutRiders('a', 'star', 1); tutRiders('f', 'star', 1); if (G.crossTotal - (G.usedX || 0) < 1) { G.crossTotal++; hudDirty = true; } },
    glow: () => ['#inv .item[data-k="cross"]'],
    done: () => onLine(TS('g')),
    auto: () => tutExtend(TS('g')),
    ghost: () => { const e = endNear(TS('g')); return e && [{ x: e.h.tx, y: e.h.ty }, TS('g')]; } },
  { title: 'Pause and play',
    text: () => G.tut.paused ? 'While paused you can still draw and change lines. Press play to carry on, or fast-forward to go twice as fast.' : 'Press the pause button at the top right, or the space bar.',
    enter() { G.tut.paused = false; },
    tick() { if (G.speed === 0) G.tut.paused = true; },
    glow: () => G.tut.paused ? ['#sp1', '#sp2'] : ['#sp0'],
    done: () => G.tut.paused && G.speed > 0,
    auto() { G.tut.paused = true; setSpeed(1); } },
  { title: 'Too many riders',
    text: () => G.tut.added ? 'That’s it. The ring shrinks away once six or fewer are waiting.' : 'Riders are piling up here. The red ring is a countdown: if it fills, the game is over. Drag your spare train from the bottom left onto this line.',
    enter() {
      const S = TS('b'); G.tut.added = false; G.tut.n0 = G.trains.length;
      while (S.wait.length < 11) spawnPax(S);
      S.oc = Math.max(S.oc, .3); G.fx.push({ x: S.x, y: S.y, t: G.t }); sfx('warn');
      if (G.inv.trains < 1) G.inv.trains = 1;
      if (G.speed === 0) setSpeed(1);
      hudDirty = true; G.routesDirty = true;
    },
    tick() { if (G.trains.length > G.tut.n0) G.tut.added = true; },
    glow: () => G.tut.added ? [] : ['#inv .item[data-k="train"]'],
    done: () => G.tut.added && TS('b').wait.length <= CAP && TS('b').oc <= 0,
    auto() {
      const L = lineWith(TS('b'));
      if (!G.tut.added && L && G.inv.trains > 0) { addTrainAt(L, TS('b')); G.inv.trains--; }
      G.tut.added = true; const S = TS('b'); S.wait.length = Math.min(S.wait.length, CAP); S.oc = 0; G.routesDirty = true;
    },
    ghost: () => { if (G.tut.added) return null; const L = lineWith(TS('b')); return L && [itemPt('train'), linkMid(L, TS('b'), L.st[L.st.indexOf(TS('b')) + 1] || L.st[L.st.indexOf(TS('b')) - 1])]; },
    rings: () => G.tut.added ? [] : [TS('b')] },
  { title: 'End of the week',
    text: 'Every week ends with a new train and a choice of upgrade. Pick one.',
    enter() { G.tut.picked = false; G.tut.clockTo = 7 * DAY; },
    done: () => G.tut.picked,
    noSkip: true },
  { title: 'Use your upgrade',
    text: () => G.tut.up === 'cars' ? 'Drag the carriage from the bottom left onto a train. It carries six more riders.' : 'Drag the interchange from the bottom left onto the square where your two lines meet. It holds more riders, and they change lines faster there.',
    enter() { if (!G.inv.cars && !G.inv.ix) G.inv.cars = 1; G.tut.up = G.inv.cars > 0 ? 'cars' : 'ix'; hudDirty = true; },
    glow: () => [`#inv .item[data-k="${G.tut.up}"]`],
    done: () => G.tut.up === 'cars' ? G.trains.some(T => T.cars > 0) : G.stations.some(S => S.ix),
    auto() {
      if (G.tut.up === 'cars') { const T = G.trains.find(t => !t.leaving); if (T) { T.cars++; G.inv.cars--; } }
      else { TS('c').ix = true; G.inv.ix--; rebuildAll(); }
      hudDirty = true;
    },
    ghost() {
      if (G.tut.up !== 'cars') return [itemPt('ix'), TS('c')];
      const T = G.trains.find(t => !t.leaving && t.line.path); return T && [itemPt('cars'), trainPos(T)];
    } },
  { title: 'Good to know', info: true,
    text: '<ul><li>Drag a line’s end back over its last stop to shorten it.</li><li>Drag a line’s end onto its first stop to make a loop.</li><li>Drag a train onto another line to move it there.</li><li>While paused, click a colour at the bottom to take that line away.</li></ul>',
    html: true },
  { title: 'You’re ready', info: true, last: true,
    text: 'New stations keep appearing, faster every week. Keep every station moving for as long as you can.',
    enter() { store.set('tutDone', true); } },
];
function tutGo(i) {
  const tu = G.tut; if (!tu) return;
  tu.i = clamp(i, 0, TUT_STEPS.length - 1); tu.doneAt = null; tu.g0 = performance.now() / 1000; tu.key = '';
  const sp = TUT_STEPS[tu.i];
  sp.enter?.();
  hudDirty = true;
  tutCoach(true);
}
// The panel: which step, what to do, and Next (steps that only explain), Skip (steps that ask for a move) or the way out.
function tutCoach(force) {
  const tu = G.tut, sp = TUT_STEPS[tu.i], c = $('#coach');
  const text = typeof sp.text === 'function' ? sp.text() : sp.text, done = tu.doneAt != null;
  const key = tu.i + '|' + text + '|' + done;
  if (key !== tu.key || force) {
    tu.key = key;
    const bar = TUT_STEPS.map((s, j) => `<i class="${j < tu.i || (j === tu.i && done) ? 'done' : j === tu.i ? 'now' : ''}"></i>`).join('');
    const sv = sp.last ? savedGames()[0] : null, sm = sv && MAPS.find(m => m.id === sv.map);
    const btns = sp.last ? `<button class="btn pri" id="cGo">${sm ? 'Resume ' + esc(sm.name) : 'Play London'}</button><button class="btn" id="cMenu">Main menu</button>`
      : sp.info ? '<button class="btn pri" id="cNext">Next</button>' : '';
    const skip = !sp.info && !sp.noSkip && !done ? '<button class="clink" id="cSkip">Skip step</button>' : '';
    c.innerHTML = `<div class="chead"><span class="cstep">${tu.i + 1} of ${TUT_STEPS.length}</span><span class="cbar" aria-hidden="true">${bar}</span>${skip}<button class="clink" id="cExit">Exit</button></div>
      <h3>${done ? '<span class="ctick" aria-hidden="true">✓</span>' : ''}${esc(sp.title)}</h3>${sp.html ? `<div class="ctext">${text}</div>` : `<p class="ctext">${esc(text)}</p>`}
      ${btns ? `<div class="crow">${btns}</div>` : ''}`;
    $('#cExit').onclick = () => tutExit();
    if ($('#cNext')) $('#cNext').onclick = () => tutGo(tu.i + 1);
    if ($('#cSkip')) $('#cSkip').onclick = () => { if (drag) return; sp.auto?.(); hudDirty = true; editDue = true; };
    if ($('#cGo')) $('#cGo').onclick = () => tutExit(sm ? 'resume' : 'london');
    if ($('#cMenu')) $('#cMenu').onclick = () => tutExit();
    if (force) ($('#cNext') || $('#cGo'))?.focus({ preventScroll: true });
  }
  const want = new Set(done ? [] : sp.glow?.() || []);
  document.querySelectorAll('.tutglow').forEach(e => { if (![...want].some(s => e.matches(s))) e.classList.remove('tutglow'); });
  for (const s of want) document.querySelectorAll(s).forEach(e => e.classList.add('tutglow'));
  tutPlace();
}
// Where the panel goes: down the left on a short, wide screen; else between the top panels if there is room, or under them.
// The camera keeps the map clear of it (camGoal), and messages show under it.
function tutPlace() {
  const c = $('#coach'), tl = $('#hud .tl').getBoundingClientRect(), tr = $('#hud .tr').getBoundingClientRect(), room = tr.left - tl.right - 24;
  const key = [W, H, tl.right, tl.bottom, tr.left, tr.bottom, c.offsetHeight].join();
  if (key === G.tut.placed) return;
  G.tut.placed = key;
  let pos;
  if (H <= 560 && W > H) { pos = 'side'; c.style.width = Math.min(300, W * .36) + 'px'; c.style.left = tl.left + 'px'; c.style.top = tl.bottom + 8 + 'px'; c.style.transform = 'none'; }
  else if (room >= 400) { pos = 'top'; c.style.width = Math.min(480, room) + 'px'; c.style.left = (tl.right + tr.left) / 2 + 'px'; c.style.top = tl.top + 'px'; c.style.transform = 'translateX(-50%)'; }
  else { pos = 'under'; c.style.width = Math.min(520, W - 24) + 'px'; c.style.left = W / 2 + 'px'; c.style.top = Math.max(tl.bottom, tr.bottom) + 8 + 'px'; c.style.transform = 'translateX(-50%)'; }
  const r = c.getBoundingClientRect();
  G.tut.box = { pos, top: r.top, bottom: r.bottom, right: r.right }; G.tut.placed = key.replace(/[^,]*$/, c.offsetHeight);
  $('#toast').style.top = pos === 'side' ? '' : r.bottom + 10 + 'px';
}
function tutWeek() {
  G.inv.trains++;
  G.modal = { week: 1, choices: ['carriage', 'interchange'] };
  hudDirty = true; showWeek(); sfx('week');
}
// Every frame of a tutorial game, running or not: the step's own checks, the clock run to the week's end, and moving on.
function tutUpdate(dt) {
  const tu = G.tut, sp = TUT_STEPS[tu.i];
  sp.tick?.();
  if (tu.clockTo != null && !G.modal && !G.paused) {
    tu.clock = Math.min(tu.clockTo, tu.clock + dt * 7 * DAY / 1.8);
    if (tu.clock >= tu.clockTo) { tu.clockTo = null; tutWeek(); tu.weekOpen = true; }
  }
  if (tu.weekOpen && !G.modal) { tu.weekOpen = false; tu.picked = true; }
  if (tu.doneAt == null && sp.done && !drag && !G.modal && sp.done()) { tu.doneAt = performance.now(); sfx('ride'); }
  if (tu.doneAt != null && performance.now() - tu.doneAt > 1000 && !drag) { tutGo(tu.i + 1); return; }
  tutCoach();
}
// Riders in a tutorial: a few at a time, now and then, at every station (fewer where no line stops yet).
function tutSpawn(dt) {
  const on = new Set(); for (const L of G.lines) if (valid(L)) for (const S of L.st) on.add(S);
  for (const S of G.stations) {
    if ((S.pt -= dt) > 0) continue;
    S.pt = rnd(4.5, 8);
    if (S.wait.length < (on.has(S) ? 3 : 2)) spawnPax(S);
  }
}
// Overcrowding in a tutorial shows its ring but never ends the game.
function tutCrowd(dt) {
  for (const S of G.stations) {
    if (S.wait.length > (S.ix ? CAP_X : CAP)) S.oc = Math.min(.85, S.oc + dt * .05);
    else S.oc = Math.max(0, S.oc - dt * .25);
  }
}
// The guide on the map: pulsing rings round stations to look at, and a hand that presses on the first point, drags
// through the others and lets go, over and over, while the player isn't dragging.
function tutDraw(now) {
  const tu = G.tut; if (!tu || G.modal || G.paused || G.over) return;
  const sp = TUT_STEPS[tu.i], z = 1 / cam.s, t = now / 1000, BLUE = '31,111,222';
  for (const S of (tu.doneAt == null && sp.rings?.()) || []) {
    if (!S) continue;
    for (const o of [0, .7]) { const a = ((t + o) % 1.4) / 1.4; ctx.beginPath(); ctx.arc(S.x, S.y, stR(S) + 5 * z + a * 20 * z, 0, 7); ctx.strokeStyle = `rgba(${BLUE},${.55 * (1 - a)})`; ctx.lineWidth = 2.5 * z; ctx.stroke(); }
  }
  if (drag || tu.doneAt != null || !sp.ghost) return;
  const pts = sp.ghost(); if (!pts || pts.length < 2 || pts.some(p => !p)) return;
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const len = cum[cum.length - 1], at = d => { let i = 1; while (i < pts.length - 1 && cum[i] < d) i++; const k = clamp((d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), 0, 1); return { x: lerp(pts[i - 1].x, pts[i].x, k), y: lerp(pts[i - 1].y, pts[i].y, k) }; };
  const ph = (t - tu.g0) % 2.8, move = smooth(clamp((ph - .45) / 1.35, 0, 1)), fade = ph > 2.25 ? 1 - (ph - 2.25) / .55 : ph < .2 ? ph / .2 : 1;
  ctx.save();
  ctx.setLineDash([7 * z, 8 * z]); ctx.lineDashOffset = -t * 30 * z;
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.strokeStyle = `rgba(${BLUE},.5)`; ctx.lineWidth = 2.5 * z; ctx.stroke(); ctx.setLineDash([]);
  const end = pts[pts.length - 1]; ctx.beginPath(); ctx.arc(end.x, end.y, ST_R + 9 * z, 0, 7); ctx.strokeStyle = `rgba(${BLUE},.55)`; ctx.lineWidth = 2 * z; ctx.stroke();
  const p = at(len * move), down = ph > .3 && ph < 1.95;
  ctx.globalAlpha = fade;
  if (down) { ctx.beginPath(); ctx.arc(p.x, p.y, 18 * z, 0, 7); ctx.fillStyle = `rgba(${BLUE},.18)`; ctx.fill(); }
  ctx.beginPath(); ctx.arc(p.x, p.y, (down ? 9.5 : 11) * z, 0, 7); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
  ctx.strokeStyle = `rgb(${BLUE})`; ctx.lineWidth = 2.6 * z; ctx.stroke();
  if (down) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.6 * z, 0, 7); ctx.fillStyle = `rgb(${BLUE})`; ctx.fill(); }
  ctx.restore();
}

// ---------- loop ----------
function frame(ts) {
  const real = (ts - (lastT || ts)) / 1000, dt = Math.min(.05, real); lastT = ts;
  countTime(real);
  if (G) {
    if (!G.over && !G.modal && !G.paused && G.speed > 0) {
      let rem = dt * G.speed;
      while (rem > 1e-6 && !G.over && !G.modal) { const h = Math.min(rem, 1 / 60); tick(h); rem -= h; }
      if (G.saveDue) { G.saveDue = false; autosave(); }
    } else {
      // stopped: a train an edit moved still settles onto its route, so it sits on what is drawn for it
      const k = Math.exp(-dt * 7); for (const T of G.trains) { T.vis.x *= k; T.vis.y *= k; }
    }
    if (editDue && !drag) { editDue = false; autosave(); }
    if (G && G.tut) tutUpdate(real);
    if (G && superseded && !G.test && !G.tut && !staleOpen && !document.hidden && !G.over && !G.modal && !drag) staleCard();
    else if (cloudAsk && !cloudOpen && liveCity(cloudAsk.city) && !superseded && !staleOpen && !document.hidden && !G.modal && !drag) cloudCard();
    if (G) { updCam(dt); hud(); }
  } else {
    if (menuStale && !document.hidden && !$('#menu').hidden) buildMenu();
    // at the main menu, once nothing else is open over it
    if (cloudAsk && !cloudOpen && !WEL.on && !document.hidden && !$('#menu').hidden && !document.querySelector('.veil:not([hidden])')) cloudCard();
  }
  render(ts);
  requestAnimationFrame(frame);
}
function boot(data) {
  resize();
  let ok = false;
  try { ok = !!(data && data.game && restore(data.game)); } catch (e) { console.error(e); }
  if (!ok) {
    G = null; showMenu(); buildMenu();
    // not on the way back from signing in (the address then carries the sign-in's code or error)
    const q = new URLSearchParams(location.search + '&' + location.hash.slice(1));
    if (!SIM && welcomeOn() && !['code', 'error', 'error_description'].some(k => q.has(k))) showWelcome();
  }
  requestAnimationFrame(frame);
}
window.claude?.hot?.snapshot?.(() => ({ game: snapshot() }));
setInterval(saveStats, 10000);   // lifetime minutes and riders; the game itself saves on the schedule above autosave()
document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
window.addEventListener('pagehide', autosave);
document.addEventListener('freeze', autosave);   // Chrome freezing a background tab, which may then be discarded
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
window.UL = { menu() { if (!G) buildMenu(); }, account() { if (WEL.on) welMode(); }, get playing() { return !!G; }, saveStats, lifetime, addLevels, test: testLevel,
  // for cloud saves (online.js): the slot's text, whether a game saved to it is open, saving that game now, putting
  // the account's game in the slot, and asking which game to keep (null: no longer)
  save: { ids: savedIds, text: slotText, live: liveCity, calm: id => !liveCity(id) || (!drag && !G.modal), flush() { if (liveGame()) autosave(); }, use: useSave, ask: askCloud, order: lineOrder,
    city(json) { const d = parseSave(json); return d && typeof d.map === 'string' && /^[a-z0-9-]{1,32}$/.test(d.map) ? d.map : null; } },
  // for the city editor (editor.js)
  lib: { PW, PH, EXTENT, VIEW_MIN, DAY, ST_R, IX_PAD, LW, MAX_LINES, LEVEL_WEEKS, PAPER, WATER, SHORE, INK, CASE, ALERT, COMMON, SHAPES, PALETTES, PACES, CITY_ORDER, RULES, UNLOCK,
    shapePath, prepMap, buildMask, levelPlan, levelStations, cityName, maps: () => MAPS.filter(m => !m.custom), bestOf } };
window.__ul = { RULES, PACE, UNLOCK, get G() { return G; }, start: startCity, snapshot, restore, resumeSave, get saving() { return { superseded, staleOpen, editDue, seen: saveSeen === undefined ? 'unset' : saveSeen === null ? 'empty' : 'set', cloud: cloudAsk ? (cloudOpen ? 'open' : 'waiting') : 'none' }; }, banksFor, bankOf, addStationT: () => addStation(pickShape()), routes, ride, bestAt, step(sec) { for (let i = 0; i < sec * 30 && G && !G.over; i++) { if (G.modal) { const c = G.modal.choices[0]; if (c === 'line') G.linesOwned = Math.min(MAX_LINES, G.linesOwned + 1); else if (c === 'carriage') G.inv.cars++; else if (c === 'interchange') G.inv.ix++; else G.crossTotal += 2; G.modal = null; closeVeil(); } tick(1 / 30); } }, edit: { isWater, laneCmp, solveAll, headingAt, overlap, corridors, addCorridor, shapesOf, turnCost, arriveIdx, leaveIdx, freeShape, pick, hoverAt, trainAt, toWorld, newLine, rebuildAll, closeLine, editOK, portCap, updCam, viewF, teeParts, ghostSegs, addTrainAt, mkTrain, startDir, firstTrain, trainCarAt, pointAt, segHover, startDrag, moveDrag, endDrag, boardOK, nextOf, get drag() { return drag; } }, w2s: (x, y) => ({ x: cam.ox + x * cam.s, y: cam.oy + y * cam.s }), cam,
  tut: { start: startTutorial, exit: tutExit, go: tutGo, steps: TUT_STEPS, st: TS, get on() { return !!(G && G.tut); }, get i() { return G && G.tut ? G.tut.i : -1; } },
  welcome: { show: showWelcome, hide: hideWelcome, get on() { return WEL.on; } } };
})();
