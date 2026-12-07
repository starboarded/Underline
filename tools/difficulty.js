// Difficulty check: a bot plays each city many times and reports scores, days survived, and how long a
// city lasts with no lines at all. It spreads stations over its lines, opens new lines while it has
// colours and trains, sends trains and carriages where riders wait, puts interchanges on busy stops,
// and takes tunnels when it can't reach a station. A strong player beats it, but it ranks cities well.
//
//   python3 tools/build_single.py
//   node tools/difficulty.js [cities] [games per city]
//   e.g. node tools/difficulty.js london,sydney 40
// Needs Playwright (npm i -g playwright; set NODE_PATH=$(npm root -g)). TUNE='{"PACE":{...},"R":{"sydney":{...}}}'
// tries other settings without editing game.js; IDLE=n sets the number of no-line games (default 20).
const { chromium } = require('playwright');
const cities = (process.argv[2] || 'london,paris,budapest,seattle,istanbul,hongkong,newyork,sydney').split(',');
const runs = +(process.argv[3] || 24), PAGE = process.argv[4] || 'file://' + require('path').resolve(__dirname, '../dist/underline.html');
const K = +(process.argv[5] || 10), NEWC = +(process.argv[6] || 80);
const JSON_OUT = !!process.env.JSONOUT;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(PAGE); await p.waitForTimeout(300);
  const all = {};
  const TUNE = process.env.TUNE ? JSON.parse(process.env.TUNE) : null;
  if (TUNE) await p.evaluate(T => { const U = window.__ul; Object.assign(U.PACE, T.PACE || {}); for (const [c, o] of Object.entries(T.R || {})) Object.assign(U.RULES[c], o); }, TUNE);
  const IDLE = +(process.env.IDLE ?? 20);
  for (const city of cities) {
    const res = await p.evaluate(([city, runs, K, NEWC]) => {
      const out = [];
      for (let r = 0; r < runs; r++) {
        const U = window.__ul, E = U.edit; U.start(city); const G = U.G; G.speed = 0;
        const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        const valid = L => !L.closing && L.st.length >= (L.loop ? 3 : 2);
        const freeColor = () => { const used = new Set(G.lines.filter(l => !l.closing).map(l => l.ci)); for (let i = 0; i < G.linesOwned; i++) if (!used.has(i)) return true; return false; };
        const trainsOn = L => G.trains.filter(t => t.line === L).length;
        const waitOn = L => L.st.reduce((n, s) => n + s.wait.length, 0);
        let firstWeekScore = null;
        let stuck = false;   // a station couldn't be connected since the last upgrade
        for (let sec = 0; sec < 16 * 7 * 60 && !G.over; sec++) {
          if (G.modal) {
            const c = G.modal.choices;
            const pri = stuck ? ['cross', 'line', 'carriage', 'interchange'] : G.linesOwned < 5 ? ['line', 'carriage', 'interchange', 'cross'] : ['carriage', 'interchange', 'line', 'cross'];
            stuck = false;
            const pick = c.slice().sort((a, b) => pri.indexOf(a) - pri.indexOf(b))[0];
            if (pick === 'line') G.linesOwned++; else if (pick === 'carriage') G.inv.cars++; else if (pick === 'interchange') G.inv.ix++; else G.crossTotal += 2;
            G.modal = null; document.getElementById('veil').hidden = true;
          }
          const lines = G.lines.filter(valid);
          for (const S of G.stations.slice().sort((a, b) => b.wait.length - a.wait.length)) {
            if (G.lines.some(l => valid(l) && l.st.includes(S))) continue;
            let best = null;
            const consider = (c, ok, f) => { if ((!best || c < best.c) && ok()) best = { c, f }; };
            for (const L of lines) {
              const pen = K * L.st.length + 8 * waitOn(L) / Math.max(1, trainsOn(L));
              if (!L.loop) for (const tail of [true, false]) {
                const e = tail ? L.st[L.st.length - 1] : L.st[0], st = tail ? [...L.st, S] : [S, ...L.st];
                consider(D(e, S) + pen, () => E.crossOK(L, st, false), () => { tail ? L.st.push(S) : L.st.unshift(S); E.rebuildAll(); });
              }
              for (let i = 0; i < L.st.length - (L.loop ? 0 : 1); i++) {
                const a = L.st[i], b2 = L.st[(i + 1) % L.st.length], st = L.st.slice(); st.splice(i + 1, 0, S);
                consider(D(a, S) + D(S, b2) - D(a, b2) + pen, () => E.crossOK(L, st, L.loop), () => { L.st.splice(i + 1, 0, S); E.rebuildAll(); });
              }
            }
            if (freeColor() && G.inv.trains > 0) {
              const near = G.stations.filter(x => x !== S).sort((a, b) => (D(a, S) + (a.shape === S.shape ? 80 : 0)) - (D(b, S) + (b.shape === S.shape ? 80 : 0)));
              for (const N of near.slice(0, 4)) {
                consider(D(N, S) + NEWC, () => E.crossOK(null, [S, N], false, new Map()), () => { const L = E.newLine([S, N]); if (L) { G.trains.push(E.mkTrain(L, 0)); G.inv.trains--; } });
                if (best && best.c === D(N, S) + NEWC) break;
              }
            }
            if (best) best.f(); else if (G.t - S.born > 3) stuck = true;
          }
          const load = L => waitOn(L) / (1 + trainsOn(L));
          while (G.inv.trains > 0) { const L = G.lines.filter(valid).sort((a, b) => load(b) - load(a))[0]; if (!L) break; E.addTrainAt(L, L.st[Math.floor(L.st.length / 2)]); G.inv.trains--; }
          while (G.inv.cars > 0 && G.trains.length) {
            const T = G.trains.slice().sort((a, b) => waitOn(b.line) / (1 + b.cars) - waitOn(a.line) / (1 + a.cars))[0]; T.cars++; G.inv.cars--;
          }
          while (G.inv.ix > 0) {
            const nl = S => G.lines.filter(l => valid(l) && l.st.includes(S)).length;
            const S = G.stations.filter(s => !s.ix).sort((a, b) => (b.wait.length + 3 * nl(b)) - (a.wait.length + 3 * nl(a)))[0];
            if (!S) break; S.ix = true; G.inv.ix--; G.routesDirty = true;
          }
          U.step(1);
          if (firstWeekScore === null && G.t >= 16 * 7) firstWeekScore = G.score;
        }
        const OS = G.over && G.over.S; out.push({ unserved: OS ? !G.lines.some(l => valid(l) && l.st.includes(OS)) : null, score: G.score, days: +(G.t / 16).toFixed(1), w1: firstWeekScore, lines: G.lines.filter(valid).length, stations: G.stations.length });
      }
      return out;
    }, [city, runs, K, NEWC]);
    all[city] = res;
    let idle = '';
    if (IDLE) { const d = await p.evaluate(([city, n]) => { const o = []; for (let r = 0; r < n; r++) { const U = window.__ul; U.start(city); const G = U.G; G.speed = 0; while (!G.over && G.t < 16 * 60) U.step(1); o.push(+(G.t / 16).toFixed(1)); } return o.sort((a, b) => a - b); }, [city, IDLE]); idle = ' | idle over day ' + d[Math.floor(d.length / 2)] + ' (' + d[0] + '-' + d[d.length - 1] + ')'; }
    const sc = res.map(r => r.score).sort((a, b) => a - b), dd = res.map(r => r.days).sort((a, b) => a - b);
    const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
    if (!JSON_OUT) console.log(city.padEnd(9), 'score median', String(q(sc, .5)).padStart(4), ' p90', String(q(sc, .9)).padStart(4), ' max', String(sc[sc.length - 1]).padStart(4), '| days median', String(q(dd, .5)).padStart(5), ' min', dd[0], ' max', dd[dd.length - 1], '| week-1 riders', q(res.map(r => r.w1).sort((a, b) => a - b), .5), '| lines', q(res.map(r => r.lines).sort((a, b) => a - b), .5) + idle, '| ended at an unconnected station', Math.round(100 * res.filter(r => r.unserved).length / res.length) + '%');
  }
  if (JSON_OUT) console.log(JSON.stringify(all));
  if (errs.length) console.log('errors', errs.length, errs.slice(0, 3).join('\n'));
  await b.close();
})();
