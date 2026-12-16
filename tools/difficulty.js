// Difficulty check: a bot plays each city many times and reports scores, days survived, how often it reaches
// the score that unlocks the next city, and how often it lost to a station it couldn't reach.
//
// The bot extends lines toward new stations (or opens a new line), puts trains and carriages where riders wait,
// interchanges on busy stops, and picks each week's upgrade itself. How it weighs those choices is a strategy:
// tools/bot-strategies.json holds the strongest one found for each city. A strong player beats the bot, but it
// ranks cities and weekly lists well. Games are seeded, so two runs of the same build give the same numbers.
//
//   python3 tools/build_single.py
//   node tools/difficulty.js [cities] [games per city]          e.g. node tools/difficulty.js london,sydney 60
//   node tools/difficulty.js --search [cities] [strategies]     find strong strategies again and save them
//
// Search after changing RULES (including a city's weekly `offers`) or PACE: it tries random strategies on a
// few games each, re-tests the best on more games, and saves the winner per city. TUNE='{"PACE":{...},
// "R":{"sydney":{...}}}' tries other settings without editing game.js. Needs Playwright (npm i -g playwright;
// set NODE_PATH=$(npm root -g)).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, '../dist/underline.html');
const STRATS = path.resolve(__dirname, 'bot-strategies.json');
const ALL = 'london,paris,budapest,seattle,istanbul,hongkong,newyork,sydney';
const TUNE = process.env.TUNE ? JSON.parse(process.env.TUNE) : null;

// Strategy knobs. Network: K and W8 make long or busy lines costlier to extend; NEWC is the extra cost of
// opening a new line; steal lets it take a train from its best-served line to open one. Upgrades: each offer
// scores w (plus d per week: lines and crossings fall, carriages and interchanges rise); crossings get stuckX
// when a station couldn't be reached lately and lowX when none are left; lines get lineFull when every colour
// is in use.
const DEFAULT = { K: 10, W8: 8, NEWC: 60, steal: 1, wL: 3, dL: .25, lineFull: 2, wX: 1, dX: .1, stuckX: 6, lowX: 1.5, wC: 1.5, dC: .15, wI: 1, dI: .12 };
const R = (a, b) => a + Math.random() * (b - a);
const randomStrategy = () => ({ K: R(0, 30), W8: R(0, 20), NEWC: R(0, 200), steal: Math.random() < .6 ? 1 : 0, wL: R(-2, 5), dL: R(0, .6), lineFull: R(0, 4),
  wX: R(-2, 5), dX: R(0, .6), stuckX: R(0, 10), lowX: R(0, 5), wC: R(-1, 4), dC: R(0, .4), wI: R(-1, 4), dI: R(0, .4) });

function play([city, seed, P, TUNE]) {
  window.__reseed(seed);
  const U = window.__ul, E = U.edit;
  window.__orig = window.__orig || JSON.parse(JSON.stringify({ R: U.RULES, PACE: U.PACE }));
  for (const c of Object.keys(U.RULES)) Object.assign(U.RULES[c], window.__orig.R[c]);
  Object.assign(U.PACE, window.__orig.PACE);
  if (TUNE) { Object.assign(U.PACE, TUNE.PACE || {}); for (const [c, o] of Object.entries(TUNE.R || {})) Object.assign(U.RULES[c], o); }
  U.start(city); const G = U.G; G.speed = 0;
  const ok = (L, st, loop) => E.crossOK ? E.crossOK(L, st, loop) : E.editOK(L, st, loop);   // editOK since the line rewrite
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const valid = L => !L.closing && L.st.length >= (L.loop ? 3 : 2);
  const freeColors = () => { const used = new Set(G.lines.filter(l => !l.closing).map(l => l.ci)); let n = 0; for (let i = 0; i < G.linesOwned; i++) if (!used.has(i)) n++; return n; };
  const trainsOn = L => G.trains.filter(t => t.line === L && !t.leaving).length;
  const waitOn = L => L.st.reduce((n, s) => n + s.wait.length, 0);
  let stuckAt = -1e9;
  const decide = () => {
    const week = G.modal.week, stuck = G.t - stuckAt < 7 * 16, crossLeft = G.crossTotal - (G.usedX || 0);
    const sc = c => c === 'line' ? P.wL - P.dL * week + (freeColors() === 0 ? P.lineFull : 0)
      : c === 'cross' ? P.wX - P.dX * week + (stuck ? P.stuckX : 0) + (crossLeft <= 0 ? P.lowX : 0)
      : c === 'carriage' ? P.wC + P.dC * week : P.wI + P.dI * week;
    const pick = G.modal.choices.slice().sort((a, b) => sc(b) - sc(a))[0];
    if (pick === 'cross') stuckAt = -1e9;
    const btn = document.querySelector(`.choice[data-c="${pick}"]`);
    if (btn) btn.click(); else G.modal = null;
  };
  const spareTrain = () => {
    if (G.inv.trains > 0) return 'inv';
    if (!P.steal) return null;
    const L = G.lines.filter(valid).sort((a, b) => trainsOn(b) - trainsOn(a))[0];
    return L && trainsOn(L) >= 2 ? L : null;
  };
  for (let sec = 0; sec < 200 * 16 && !G.over; sec++) {
    const lines = G.lines.filter(valid);
    for (const S of G.stations.slice().sort((a, b) => b.wait.length - a.wait.length)) {
      if (G.lines.some(l => valid(l) && l.st.includes(S))) continue;
      let best = null;
      const consider = (c, ok, f) => { if ((!best || c < best.c) && ok()) best = { c, f }; };
      for (const L of lines) {
        const pen = P.K * L.st.length + P.W8 * waitOn(L) / Math.max(1, trainsOn(L));
        if (!L.loop) for (const tail of [true, false]) {
          const e = tail ? L.st[L.st.length - 1] : L.st[0], st = tail ? [...L.st, S] : [S, ...L.st];
          consider(D(e, S) + pen, () => ok(L, st, false), () => { tail ? L.st.push(S) : L.st.unshift(S); E.rebuildAll(); });
        }
        for (let i = 0; i < L.st.length - (L.loop ? 0 : 1); i++) {
          const a = L.st[i], b = L.st[(i + 1) % L.st.length], st = L.st.slice(); st.splice(i + 1, 0, S);
          consider(D(a, S) + D(S, b) - D(a, b) + pen, () => ok(L, st, L.loop), () => { L.st.splice(i + 1, 0, S); E.rebuildAll(); });
        }
      }
      const spare = freeColors() > 0 ? spareTrain() : null;
      if (spare) {
        const near = G.stations.filter(x => x !== S).sort((a, b) => (D(a, S) + (a.shape === S.shape ? 80 : 0)) - (D(b, S) + (b.shape === S.shape ? 80 : 0)));
        for (const N of near.slice(0, 4)) {
          const c0 = D(N, S) + P.NEWC;
          consider(c0, () => ok(null, [S, N], false), () => {
            const L = E.newLine([S, N]); if (!L) return;
            if (spare === 'inv') { G.trains.push(E.mkTrain(L, 0)); G.inv.trains--; }
            else { const T = G.trains.filter(t => t.line === spare && !t.leaving).sort((a, b) => a.pax.length - b.pax.length)[0]; if (T) T.leaving = { line: L, x: S.x, y: S.y }; }
          });
          if (best && best.c === c0) break;
        }
      }
      if (best) best.f(); else if (G.t - S.born > 3) stuckAt = G.t;
    }
    const load = L => waitOn(L) / (1 + trainsOn(L));
    while (G.inv.trains > 0) { const L = G.lines.filter(valid).sort((a, b) => load(b) - load(a))[0]; if (!L) break; E.addTrainAt(L, L.st[Math.floor(L.st.length / 2)]); G.inv.trains--; }
    while (G.inv.cars > 0 && G.trains.length) { const T = G.trains.filter(t => !t.leaving).sort((a, b) => waitOn(b.line) / (1 + b.cars) - waitOn(a.line) / (1 + a.cars))[0]; if (!T) break; T.cars++; G.inv.cars--; }
    while (G.inv.ix > 0) {
      const nl = S => G.lines.filter(l => valid(l) && l.st.includes(S)).length;
      const S = G.stations.filter(s => !s.ix).sort((a, b) => (b.wait.length + 3 * nl(b)) - (a.wait.length + 3 * nl(a)))[0];
      if (!S) break; S.ix = true; G.inv.ix--; G.routesDirty = true;
    }
    for (let i = 0; i < 30 && !G.over; i++) { if (G.modal) decide(); U.step(1 / 30); }
  }
  const OS = G.over && G.over.S;
  const target = Object.values(U.UNLOCK).find(u => u.from === city);
  return { city, score: G.score, days: G.t / 16, unserved: !!OS && !G.lines.some(l => valid(l) && l.st.includes(OS)), unlocks: target ? G.score >= target.score : null, full: G.fullT != null };
}

// Plays jobs [{ city, seed, P }] on four pages at once.
async function run(jobs) {
  const b = await chromium.launch(), out = new Array(jobs.length), errs = []; let next = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      let s = 1; window.__reseed = v => { s = (v >>> 0) || 1; };
      Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    });
    await p.goto(PAGE); await p.waitForTimeout(300);
    for (let i; (i = next++) < jobs.length;) out[i] = await p.evaluate(play, [jobs[i].city, jobs[i].seed, { ...DEFAULT, ...jobs[i].P }, TUNE]);
    await p.close();
  }));
  await b.close();
  if (errs.length) console.log('page errors', errs.length, errs.slice(0, 3).join('\n'));
  return out;
}
const q = (a, f) => { a = a.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * f))]; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const games = (city, P, n, seed0) => Array.from({ length: n }, (_, s) => ({ city, seed: seed0 + s, P }));

(async () => {
  const args = process.argv.slice(2), search = args[0] === '--search'; if (search) args.shift();
  const cities = (args[0] || ALL).split(','), saved = fs.existsSync(STRATS) ? JSON.parse(fs.readFileSync(STRATS, 'utf8')) : {};
  if (search) {
    const n = +(args[1] || 40);
    for (const city of cities) {
      const cands = [DEFAULT, saved[city], ...Array.from({ length: n }, randomStrategy)].filter(Boolean);
      const r1 = await run(cands.flatMap((P, k) => games(city, P, 12, 1000).map(j => ({ ...j, k }))));
      const top = cands.map((P, k) => ({ P, m: mean(r1.filter((_, i) => Math.floor(i / 12) === k).map(r => r.score)) })).sort((a, b) => b.m - a.m).slice(0, 8);
      const r2 = await run(top.flatMap(t => games(city, t.P, 36, 5000)));
      const best = top.map((t, k) => ({ P: t.P, m: mean(r2.slice(k * 36, k * 36 + 36).map(r => r.score)) })).sort((a, b) => b.m - a.m)[0];
      saved[city] = Object.fromEntries(Object.entries(best.P).map(([k, v]) => [k, +(+v).toFixed(3)]));
      console.log(city.padEnd(9), 'best strategy averages', Math.round(best.m), 'riders');
    }
    fs.writeFileSync(STRATS, JSON.stringify(saved, null, 1) + '\n');
    console.log('saved', path.relative(process.cwd(), STRATS));
    return;
  }
  const n = +(args[1] || 60);
  const rs = await run(cities.flatMap(city => games(city, saved[city] || DEFAULT, n, 9000)));
  for (const city of cities) {
    const r = rs.filter(x => x.city === city), s = r.map(x => x.score), d = r.map(x => x.days), un = r.filter(x => x.unlocks !== null);
    console.log(city.padEnd(9), 'riders mean', String(Math.round(mean(s))).padStart(4), ' p10', String(q(s, .1)).padStart(4), ' median', String(q(s, .5)).padStart(4), ' p90', String(q(s, .9)).padStart(4),
      '| days median', q(d, .5).toFixed(1).padStart(5), '|', un.length ? 'unlocks the next city ' + Math.round(100 * un.filter(x => x.unlocks).length / un.length) + '% |' : '',
      'lost at a station it couldn\'t reach', Math.round(100 * r.filter(x => x.unserved).length / r.length) + '%', r.some(x => x.full) ? '| reached 43 stations ' + r.filter(x => x.full).length + 'x' : '');
  }
})();
