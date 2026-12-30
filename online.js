// Underline online: Google sign-in, usernames, per-city leaderboards, lifetime stats, the saved game on the
// account and the city editor's cities, through Supabase.
// Only the hosted site loads this file; the offline single-file build leaves it out, and the
// game plays the same without it. It plugs into the game through window.ULX (see game.js).
(() => {
'use strict';

// The Supabase project that holds the games database (supabase/schema.sql).
// The publishable key is meant to be public: row level security decides what it can do.
// Never put the secret (service_role) key here.
const SUPABASE_URL = 'https://mrhjdtatrftvoffhyzbf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_WiXvCfrgLOgqrFFOVnwvgQ_9fs-jxpM';
const GAME = 'underline';
const LIB = 'vendor/supabase.js';     // supabase-js 2.120.0, MIT
// Where editors find the city editor: 'tile', a card after the cities in the menu's grid, or 'bar', a button fixed
// at the bottom of the main menu.
const ENTRY = 'tile';

if (!SUPABASE_URL || !SUPABASE_KEY || !/^https?:$/.test(location.protocol)) return;
// the city editor's hidden copy of the game, for play-testing (see SIM in game.js), stays offline
if (window.parent !== window && /[?&]sim(=|&|$)/.test(location.search)) return;

const MAPS = window.UNDERLINE_MAPS || [];
const cityName = id => (MAPS.find(m => m.id === id) || {}).name || id;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const weekOf = days => 'Week ' + (Math.floor((days || 0) / 7) + 1);
const NAME_RE = /^[A-Za-z0-9_-]{3,20}$/;
const NAME_RULE = 'Use 3 to 20 letters, numbers, _ or -, with no spaces.';
const OFFLINE = "Couldn't reach the leaderboard. Your best uploads the next time Underline can reach it.";
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem('underline.' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('underline.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
};

const G_LOGO = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
const SIGN_IN = `<button class="btn gbtn" data-ol="signin">${G_LOGO}Sign in with Google</button>`;

document.head.insertAdjacentHTML('beforeend', `<style>
.gbtn{display:inline-flex;align-items:center;gap:10px}
.olnote{flex-basis:100%;order:1;text-align:right;font-size:14px;color:var(--mute)}
.olx{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:-4px 0 18px;font-weight:600}
.olcard{width:min(560px,100%)}
.olsub{font-size:14px}
.olcities{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
.olcities button{height:34px;padding:0 12px;border-radius:17px;border:1.5px solid var(--edge);background:#fff;font-weight:600;font-size:14px;cursor:pointer}
.olcities button:hover{border-color:var(--ink)}
.olcities button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}
.oltable{min-height:120px;max-height:max(180px,calc(100vh - 330px));overflow-y:auto;margin-bottom:12px}
.lb{width:100%;border-collapse:collapse;font-size:15px}
.lb th{position:sticky;top:0;background:#fff;font-size:13px;color:var(--mute);font-weight:600;text-align:left;padding:4px 8px;border-bottom:1px solid var(--edge)}
.lb td{padding:5px 8px;border-bottom:1px solid var(--edge)}
.lb .r{text-align:right}
.lb .rk{width:3.5ch;color:var(--mute)}
.lb .n{font-family:"Barlow Condensed",Barlow,sans-serif;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}
.lb tr.me td{background:rgba(31,111,222,.09);font-weight:700}
.lb tr.gap td{border-bottom:0;padding:2px 8px;color:var(--mute);text-align:center}
.card .olmsg{margin:14px 0;color:var(--mute)}
.olfield{display:grid;gap:6px;font-weight:600;font-size:14px}
.olfield input,.olrow input{height:46px;padding:0 12px;border:1.5px solid rgba(26,31,41,.3);border-radius:10px;font:inherit;font-size:18px;font-weight:600;color:var(--ink)}
.olrow{display:flex;gap:8px;margin-top:6px}
.olrow input{flex:1;min-width:0;width:100%}
.olfield input:focus,.olrow input:focus{outline:3px solid var(--blue);outline-offset:1px;border-color:var(--ink)}
.card .olerr{min-height:1.5em;color:#C2272D;margin:8px 0 12px;font-size:14px}
.card .olerr.ok{color:var(--mute)}
.olset label{font-weight:600;font-size:14px}
.olset .olerr{margin:6px 0 0}
.olset .olerr:empty{min-height:0;margin:0}
.olset .small{margin-top:6px}
.oladm .stats{margin-bottom:14px}
.lb td.ago{white-space:nowrap}
.lb tr.gen td{background:rgba(26,31,41,.045);border-bottom:1.5px solid var(--edge)}
.lb tr.gen td:first-child{font-style:italic}
.linkbtn{border:0;background:none;padding:0;font:inherit;font-weight:600;color:var(--blue);text-decoration:underline;cursor:pointer}
.olcities button:focus-visible,.linkbtn:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.olcard.wide{width:min(980px,100%)}
.oltabs{display:flex;gap:2px;background:rgba(26,31,41,.06);border-radius:10px;padding:3px;margin:10px 0 14px;width:fit-content;max-width:100%;overflow-x:auto}
.oltabs button{height:36px;border:0;border-radius:8px;background:transparent;padding:0 14px;font-weight:600;cursor:pointer;white-space:nowrap}
.oltabs button[aria-selected=true]{background:#fff;box-shadow:0 1px 3px rgba(26,31,41,.2)}
.oltabs button:focus-visible{outline:3px solid var(--blue);outline-offset:1px}
.oltabs i{font-style:normal;display:inline-grid;place-items:center;min-width:20px;height:20px;border-radius:10px;background:var(--alert);color:#fff;font-size:12px;margin-left:6px;padding:0 5px}
.lvsec{margin:6px 0 16px}
.lvsec h3{margin:12px 0 8px}
.lvgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:12px}
.lv{border:1px solid var(--edge);border-radius:12px;overflow:hidden;background:#fff;display:flex;flex-direction:column}
.lv canvas{width:100%;aspect-ratio:16/10;display:block;background:var(--paper);border-bottom:1px solid var(--edge)}
.lvtx{padding:10px 12px 12px;display:grid;gap:3px}
.lvtx b{font-size:18px;line-height:1.15}
.lvmeta{font-size:13.5px;color:var(--mute);line-height:1.35}
.lvdiff{font-size:inherit}.lvdiff.deasy{color:#1F7A45}.lvdiff.dmid{color:#A86B00}.lvdiff.dhard{color:#B4232A}
.lvst{justify-self:start;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border-radius:6px;padding:2px 7px;background:rgba(26,31,41,.08)}
.lvst.submitted{background:#FFF1CC;color:#7A5300}
.lvst.published{background:#DDF3E4;color:#1D6B3A}
.lvst.back{background:#FDE2E2;color:#9C1C22}
.lvnote{font-size:13.5px;line-height:1.35;background:rgba(229,72,77,.08);border-radius:8px;padding:6px 8px}
.lvbtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.lvbtns .btn{height:36px;padding:0 12px;font-size:14px}
.lvbtns .btn.danger{border-color:#C2272D;color:#C2272D}
.lvform{display:grid;gap:8px;margin-top:8px;border-top:1px solid var(--edge);padding-top:10px}
.lvform:empty{display:none}
.lvform select,.lvform input,.lvform textarea{font:inherit;font-size:15px;border:1.5px solid rgba(26,31,41,.3);border-radius:9px;padding:6px 10px;width:100%;color:var(--ink)}
.lvform textarea{min-height:70px;resize:vertical}
.lvform .row .btn{height:38px;padding:0 14px}
.lvform label{display:grid;gap:4px;font-size:14px;font-weight:600}
.lvform .olerr{margin:0;min-height:0}
.edentry{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2;display:flex;gap:8px;align-items:center;padding:6px;border-radius:14px;background:rgba(255,255,255,.92);border:1px solid var(--edge);box-shadow:0 6px 24px rgba(26,31,41,.16)}
.edentry[hidden]{display:none}
.edentry .btn{display:inline-flex;align-items:center;gap:8px}
#menu.hasentry{padding-bottom:84px}
.cityc.edtile{cursor:pointer;border:1.5px dashed rgba(26,31,41,.35);background:rgba(255,255,255,.55)}
.cityc.edtile .soonart{color:var(--ink)}
</style>`);
document.body.insertAdjacentHTML('beforeend', '<div class="veil" id="olveil" hidden><div class="card olcard" id="olcard" role="dialog" aria-modal="true" aria-labelledby="olTitle"></div></div>');
const veil = document.getElementById('olveil'), card = document.getElementById('olcard');
// The account bar sits in the menu header, left of the game's Settings button.
let acct = document.getElementById('acctOnline');
if (!acct) { acct = document.createElement('div'); acct.className = 'acct'; document.querySelector('#menu .mhead')?.prepend(acct); }

let sb = null;          // Supabase client
let user = null;        // signed-in account: { id }
let me;                 // players row { id, username }; null before a username is chosen, undefined while unknown
let mine = {};          // this player's leaderboard rows by city: { score, days, rank, players }
let state = 'loading';  // loading | out | in | error
let note = '';          // one line under the account bar
let last = null;        // the game that just ended: { info, status, el }
let dialog = null;      // 'board' | 'name' | 'admin' | null
let admin = false;      // whether this account may see everyone's stats
let editor = false;     // whether this account may use the city editor (editors and admins)
let admTab = 'players'; // the admin screen's tab: players | editors | cities
let lbCity = ls.get('lbcity') || 'london', boardSeq = 0, opener = null, sessionSeq = 0, setKey = '', setSeq = 0;

// ---------- hooks the game calls ----------
// Whether this browser has a sign-in stored: until Supabase confirms it, the welcome screen goes by this.
const stored = (() => { try { return !!localStorage.getItem('sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token'); } catch (e) { return false; } })();
window.ULX = {
  signedIn() { return state === 'in' ? !!user : state !== 'out' && stored; },   // offline, a stored sign-in still counts
  played() { return !!user && Object.keys(mine).length > 0; },   // on any leaderboard: a game played to its end
  best(id) { const r = user && me && mine[id]; return r ? { score: r.score, days: r.days } : null; },
  menu() {
    bar(); entryUI();
    if (cloudTimer) { clearTimeout(cloudTimer); cloudTimer = 0; cloud(() => pushSave()); }   // back at the menu: the save goes up now
    if (!me) return;
    for (const b of document.querySelectorAll('.cityc[data-id]')) {
      const r = mine[b.dataset.id], loc = ls.get('best.' + b.dataset.id), sp = b.querySelector('.best');
      if (r && sp && (!loc || r.score >= loc.score)) sp.textContent += ` · #${r.rank} of ${r.players}`;
    }
  },
  over(info) {
    flushStats();
    last = { info, status: !sb ? 'down' : !user ? 'out' : me === null ? 'noname' : 'saving', el: null };
    if (last.status !== 'saving') return;
    if (info.isBest) claim(info.city);
    const run = last;
    submit(info).then(ok => { run.status = ok ? 'saved' : 'error'; cardLine(); });
  },
  card(el, info) {
    if (!last || last.info !== info) return;
    last.el = el;
    el.querySelector('.row')?.insertAdjacentHTML('beforebegin', '<div class="olx" aria-live="polite"></div>');
    if (sb) el.querySelector('.row')?.insertAdjacentHTML('beforeend', `<button class="btn" data-ol="board" data-city="${esc(info.city)}">Leaderboard</button>`);
    cardLine();
  },
  pause(el, city) {
    if (sb && MAPS.some(m => m.id === city)) el.querySelector('.row')?.insertAdjacentHTML('beforeend', `<button class="btn" data-ol="board" data-city="${esc(city)}">Leaderboard</button>`);
  },
  settings() { setKey = ''; renderSettings(); },
  saved(city) { if (cloudOn()) soon(S().text(city) === null ? 1000 : CLOUD_GAP); }   // a city's save changed
};

function refresh() {
  if (window.UL && !window.UL.playing) window.UL.menu(); else bar();
  window.UL?.account?.();
  cardLine();
  renderSettings();
}

function bar() {
  entryUI();
  let h = '';
  if (state === 'out') h = `<button class="btn" data-ol="board">Leaderboards</button>${SIGN_IN}`;
  else if (state === 'in') h = (me ? `<span class="who">Signed in as <b>${esc(me.username)}</b></span>`
    : me === null ? '<button class="btn pri" data-ol="rename">Choose a username</button>' : '<span class="who">Signed in</span>') + '<button class="btn" data-ol="board">Leaderboards</button>' + (admin ? '<button class="btn" data-ol="admin">Admin</button>' : '') + '<button class="btn" data-ol="signout">Sign out</button>';
  else if (state === 'error') h = '<span class="who">Leaderboards are unavailable right now.</span>';
  acct.innerHTML = h + (note ? `<span class="olnote" role="status">${esc(note)}</span>` : '');
}

function cardLine() {
  if (!last || !last.el || !last.el.isConnected) return;
  const box = last.el.querySelector('.olx'); if (!box) return;
  const { info, status } = last, name = cityName(info.city), r = mine[info.city];
  let h = '';
  if (status === 'down') h = 'Leaderboards are unavailable right now.';
  else if (status === 'out') h = `<span>Sign in to save your best and see where you rank.</span>${SIGN_IN}`;
  else if (status === 'noname') h = `<span>Pick a username to join the ${esc(name)} leaderboard.</span><button class="btn pri" data-ol="rename">Choose a username</button>`;
  else if (status === 'saving') h = `Saving to the ${esc(name)} leaderboard…`;
  else if (status === 'error') h = OFFLINE;
  else if (r && info.score >= r.score) h = `#${r.rank} of ${r.players} on the ${esc(name)} leaderboard.`;
  else if (r) h = `Your ${esc(name)} best, ${r.score}, is #${r.rank} of ${r.players}.`;
  box.innerHTML = h;
}

// ---------- data ----------
async function loadMine() {
  const { data, error } = await sb.from('leaderboard').select('level,score,meta,rank,players').eq('game', GAME).eq('player_id', user.id);
  if (error) return false;
  mine = {};
  for (const r of data) mine[r.level] = { score: r.score, days: (r.meta && r.meta.days) || 0, rank: r.rank, players: r.players };
  return true;
}

// Marks a local best as this account's, so a different account signing in on this browser leaves it alone.
function claim(city) {
  const r = ls.get('best.' + city);
  if (r && !r.uid && user) { r.uid = user.id; ls.set('best.' + city, r); }
}

async function upload(rows) {
  if (!rows.length) return true;
  const { error } = await sb.from('scores').upsert(rows, { onConflict: 'player_id,game,level' });
  return !error && loadMine();
}
const row = (city, score, days) => ({ player_id: user.id, game: GAME, level: city, score, meta: { days } });

async function submit(info) {
  const uid = user && user.id;
  const ok = (await loadMine()) && (mine[info.city] && info.score <= mine[info.city].score ? true : await upload([row(info.city, info.score, info.days)]));
  if (!user || user.id !== uid) return false;
  note = ok ? '' : OFFLINE;
  if (ok) refresh();
  return ok;
}

// Uploads local bests (games played signed out, or that failed to upload) that beat the online ones.
async function sync() {
  if (!user || !me) return false;
  flushStats();
  cloud(() => reconcile());
  if (!await loadMine()) { note = OFFLINE; refresh(); return false; }
  const rows = [], made = [];
  for (const m of MAPS) {
    const r = ls.get('best.' + m.id);
    if (!r || !(r.score > 0) || !Number.isFinite(r.days) || (r.uid && r.uid !== user.id)) continue;
    claim(m.id);
    if (!mine[m.id] || r.score > mine[m.id].score) (m.custom ? made : rows).push(row(m.id, r.score, Math.floor(r.days)));
  }
  let ok = await upload(rows);
  // editor cities one at a time: one unpublished since (the database turns it away) mustn't hold up the rest
  for (const x of made) {
    const { error } = await sb.from('scores').upsert([x], { onConflict: 'player_id,game,level' });
    if (error && !/unknown Underline city/.test(error.message || '')) ok = false;
  }
  if (made.length && ok) ok = await loadMine();
  note = ok ? '' : OFFLINE;
  if (last && last.status === 'noname' && ok) last.status = 'saved';
  refresh();
  return ok;
}

async function onSession(session) {
  const uid = session && session.user ? session.user.id : null;
  if (uid && user && user.id === uid) return;      // token refresh or a repeat event
  const seq = ++sessionSeq;
  unask(); clearTimeout(cloudTimer); cloudTimer = 0; cloudOff = false;
  user = uid ? { id: uid } : null; me = undefined; mine = {}; admin = false; editor = false;
  state = uid ? 'in' : 'out';
  if (last && !uid) last.status = 'out';
  refresh();
  if (!uid) { flushStats(); return; }
  const { data, error } = await sb.from('players').select('id,username').eq('id', uid).maybeSingle();
  if (seq !== sessionSeq) return;
  if (error) { note = OFFLINE; refresh(); return; }
  me = data;
  if (!me) {
    if (last && last.status === 'out') last.status = 'noname';
    refresh();
    if (!window.UL || !window.UL.playing) openName();
    return;
  }
  await sync();
  checkAdmin(seq);
}

async function checkAdmin(seq) {
  const [{ data, error }, ed] = await Promise.all([sb.rpc('is_admin'), window.ULE ? sb.rpc('is_editor') : Promise.resolve({ data: false })]);
  if (seq !== sessionSeq) return;
  admin = !error && data === true;
  editor = !!window.ULE && (admin || (!ed.error && ed.data === true));
  // A missing function means supabase/schema.sql hasn't been run again since stats and admins (or the city editor) were added.
  if (error) console.warn('Underline: admin check failed (' + (error.code || '') + ' ' + error.message + '). If the database is missing is_admin(), run supabase/schema.sql again.');
  if (ed.error) console.warn('Underline: editor check failed (' + (ed.error.code || '') + ' ' + ed.error.message + '). If the database is missing is_editor(), run supabase/schema.sql again.');
  if (admin || editor) { bar(); renderSettings(true); if (window.UL && !window.UL.playing) window.UL.menu(); }
}

// Lifetime stats. The game adds time played and riders delivered to underline.statsOut. Signed in, this
// sends them to the account (add_play); signed out, to General users, everyone's signed-out play added
// together (add_guest_play). It sends them in pieces the database accepts and takes off only what was
// recorded. Signed in without a username yet, they wait for the username.
let flushing = null;
const statsTo = () => (state === 'out' && !user ? 'guest' : user && me ? user.id : null);
function flushStats() {
  if (!sb || !statsTo()) return Promise.resolve();
  if (!flushing) flushing = (async () => {
    window.UL?.saveStats?.();
    const to = statsTo();
    for (let i = 0; i < 50 && to && statsTo() === to; i++) {
      const t = ls.get('statsOut') || {};
      const sec = Math.max(0, Math.min(86400, Math.floor(t.sec || 0)));
      const rid = Math.max(0, Math.min(30 * sec + 50, Math.floor(t.riders || 0)));
      if (!sec && !rid) break;
      const { error } = await sb.rpc(to === 'guest' ? 'add_guest_play' : 'add_play', { p_game: GAME, p_seconds: sec, p_riders: rid });
      if (error) break;
      const n = ls.get('statsOut') || { sec: 0, riders: 0 };     // recorded, even if the account changed meanwhile
      n.sec = (n.sec || 0) - sec; n.riders = (n.riders || 0) - rid;
      ls.set('statsOut', n);
    }
  })().finally(() => { flushing = null; });
  return flushing;
}
// Before signing in or out, play so far goes where it was played, without holding the page up for long.
const flushFirst = () => Promise.race([flushStats(), new Promise(r => setTimeout(r, 2000))]);
const pendingStats = () => { const t = ls.get('statsOut') || {}; return { sec: Math.max(0, t.sec || 0), riders: Math.max(0, t.riders || 0) }; };
setInterval(flushStats, 60000);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushStats(); });

// ---------- cloud saves ----------
// Each city's game in progress is kept on the account too (saves and put_save() in supabase/schema.sql), in a row of
// its own named underline-<city>, so it carries over to the player's other devices. underline.cloud holds, per city,
// the last save this browser and the account agreed on: { uid, saves: { city: { rev, sum } } }, where rev is the
// account's revision and sum a hash of the save's text ('' for none). Measured against it, if only this browser's
// save has changed it goes up, and if only the account's has, it comes down, unless that game is open here. Where
// one save simply carries on from the other (UL.save.order: the same game, played on from where the other stops),
// the one further on is kept, whichever side it is on, even in place of the game open here if that hasn't moved on.
// Only games that went different ways are put to the player (UL.save.ask), one city at a time. While a game is
// played, changes go up at most every 20 seconds, and straight away when the page is hidden or closed. put_save()
// replaces only the revision this browser last saw, so a device that has fallen behind can't put an older game over
// a newer one. Signed in without a username, saves wait for the username.
// Before saves were kept per city the one game was the row underline: it moves to its city's row (moveOld).
const CLOUD_GAP = 20000, PRE = GAME + '-';
const sumOf = t => { if (t == null) return ''; let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + t.length; };
const okCity = c => /^[a-z0-9-]{1,32}$/.test(c) && (PRE + c).length <= 32;
let token = '';         // the session's access token, for the save sent as the page closes
let cloudChain = Promise.resolve(), cloudBusy = 0, cloudTimer = 0, cloudDue = 0, cloudSeen = 0, cloudOff = false;
const asking = new Map();   // city -> { rev, theirs, at }: the cities whose two games the player is to pick between
let shown = null;           // the city the game is asking about now
const sending = new Set();  // city|sum: saves sendNow() has sent and not heard back about (hidden, then closed: sent once)
const cloudOn = () => !!(sb && user && me && !cloudOff && window.UL?.save?.ids);
const S = () => window.UL.save;
const metaOf = () => { const m = ls.get('cloud'); return m && user && m.uid === user.id ? m : null; };
const agreedOf = city => { const e = metaOf()?.saves?.[city]; return e && Number.isFinite(e.rev) ? e : null; };
function agree(city, rev, sum) { const m = metaOf() || { uid: user.id }; (m.saves = m.saves || {})[city] = { rev, sum }; ls.set('cloud', m); }
function forget(city) { const m = metaOf(); if (m?.saves?.[city]) { delete m.saves[city]; ls.set('cloud', m); } }
const citiesOf = m => [...new Set([...S().ids(), ...Object.keys(m?.saves || {})])].filter(okCity);
function cloud(f) {     // one at a time
  cloudBusy++;
  return (cloudChain = cloudChain.then(() => (cloudOn() ? f() : null)).catch(e => console.warn('Underline: cloud save failed', e)).finally(() => { cloudBusy--; }));
}
function soon(ms) {
  const due = Date.now() + ms;
  if (cloudTimer && cloudDue <= due) return;
  clearTimeout(cloudTimer); cloudDue = due;
  cloudTimer = setTimeout(() => { cloudTimer = 0; cloud(() => pushSave()); }, ms);
}
function cloudErr(error) {
  // A missing table or function means supabase/schema.sql hasn't been run again since saves were added.
  if (/^(PGRST20[25]|42P01|42883)$/.test(error.code || '')) {
    cloudOff = true;
    console.warn('Underline: cloud saves are off (' + error.code + ' ' + error.message + '). If the database is missing saves or put_save(), run supabase/schema.sql again.');
  } else soon(60000);   // offline: try again in a minute
}
// What has changed here since it last matched the account goes up.
async function pushSave() {
  const m = metaOf();
  if (!m?.saves) return reconcile();
  for (const city of citiesOf(m)) {
    if (!cloudOn()) return;
    const b = agreedOf(city);
    if (!b) { await recheck1(city, 0); continue; }
    if (asking.has(city)) continue;
    const text = S().text(city), sum = sumOf(text);
    if (sum !== b.sum) await putSave(city, text, sum, b.rev, 0);
  }
}
async function putSave(city, text, sum, rev, tries) {
  const uid = user.id;
  const { data, error } = await sb.rpc('put_save', { p_game: PRE + city, p_data: text, p_rev: rev });
  if (!user || user.id !== uid) return;
  if (error) return cloudErr(error);
  if (data == null) return tries < 3 ? recheck1(city, tries + 1) : null;   // the account's save changed meanwhile
  agree(city, data, sum);
}
async function recheck1(city, tries) {
  const uid = user.id, r = await sb.from('saves').select('rev').eq('player_id', uid).eq('game', PRE + city).maybeSingle();
  if (!user || user.id !== uid) return;
  if (r.error) return cloudErr(r.error);
  return reconcile1(city, r.data ? r.data.rev : 0, tries, ls.get('cloud'));
}
// Every city with a game here or on the account (or agreed on before), measured against the account.
async function reconcile(tries = 0) {
  const uid = user.id, was = ls.get('cloud');   // as it stood before this: perhaps another account's
  cloudSeen = Date.now();
  S().flush();
  const r = await sb.from('saves').select('game,rev').eq('player_id', uid).like('game', GAME + '%');
  if (!user || user.id !== uid) return;
  if (r.error) return cloudErr(r.error);
  const revs = new Map();
  for (const x of r.data || []) if (x.game.startsWith(PRE)) revs.set(x.game.slice(PRE.length), x.rev);
  const old = (r.data || []).find(x => x.game === GAME);
  if (old && old.rev !== metaOf()?.moved && !(await moveOld(uid, old.rev, revs))) return;
  for (const city of new Set([...citiesOf(metaOf()), ...[...revs.keys()].filter(okCity)])) {
    if (!user || user.id !== uid || cloudOff) return;
    await reconcile1(city, revs.get(city) || 0, tries, was);
  }
}
// The one game saved before saves were kept per city goes to its city's row (unless that city has one already), and
// the old row is emptied. If this browser had agreed with the old row, it has with the city's row.
async function moveOld(uid, rev, revs) {
  const r = await sb.from('saves').select('data').eq('player_id', uid).eq('game', GAME).maybeSingle();
  if (!user || user.id !== uid) return false;
  if (r.error) { cloudErr(r.error); return false; }
  const text = r.data ? r.data.data : null, city = text == null ? null : S().city(text);
  let done = rev;
  if (text != null) {
    if (city && okCity(city) && !revs.get(city)) {
      const ins = await sb.rpc('put_save', { p_game: PRE + city, p_data: text, p_rev: 0 });
      if (!user || user.id !== uid) return false;
      if (ins.error) { cloudErr(ins.error); return false; }
      if (ins.data != null) {
        revs.set(city, ins.data);
        const m = metaOf();
        if (m && m.rev === rev && m.sum === sumOf(text)) agree(city, ins.data, m.sum);
      }
    }
    const del = await sb.rpc('put_save', { p_game: GAME, p_data: null, p_rev: rev });
    if (!user || user.id !== uid) return false;
    if (del.error) { cloudErr(del.error); return false; }
    if (del.data != null) done = del.data;
  }
  const m = metaOf() || { uid };
  delete m.rev; delete m.sum; m.moved = done; ls.set('cloud', m);
  return true;
}
// One city: crev is the account's revision of its row (0: none); was, what this browser had agreed on before.
async function reconcile1(city, crev, tries, was) {
  const uid = user.id, b = agreedOf(city), q = asking.get(city);
  if (b && crev === b.rev && !q) {          // the account's save is the one agreed on
    const text = S().text(city), sum = sumOf(text);
    return sum === b.sum ? null : putSave(city, text, sum, crev, tries);
  }
  if (q && q.rev === crev) return;          // already asking about this one
  let theirs = null, rev = 0, at = null;
  if (crev) {
    const r = await sb.from('saves').select('data,rev,updated_at').eq('player_id', uid).eq('game', PRE + city).maybeSingle();
    if (!user || user.id !== uid) return;
    if (r.error) return cloudErr(r.error);
    if (r.data) ({ data: theirs, rev, updated_at: at } = r.data);
  }
  S().flush();
  const text = S().text(city), sum = sumOf(text), tsum = sumOf(theirs), changed = !b || sum !== b.sum, live = S().live(city);
  if (sum === tsum) { unask(city); return rev ? agree(city, rev, tsum) : forget(city); }
  // none on the account: nothing there to lose
  if (theirs == null) { unask(city); return changed || live ? putSave(city, text, sum, rev, tries) : take(city, null, rev); }
  // one carries on from the other: the one further on is kept (the game open here waits for a quiet moment)
  const ord = text == null ? null : S().order(text, theirs);
  if (ord === 'behind' || (ord === 'same' && !changed && !live)) { unask(city); return S().calm(city) ? take(city, theirs, rev, true) : null; }
  if (ord === 'ahead' || ord === 'same') { unask(city); return putSave(city, text, sum, rev, tries); }
  // this browser's save is on the account already, or there is none here, or it is kept on the account it came from
  if (!live && (!changed || text == null || (was && was.uid !== uid && was.saves?.[city]?.sum === sum))) { unask(city); return take(city, theirs, rev); }
  ask(city, theirs, rev, at);
}
function take(city, text, rev, note) { if (S().use(city, text, note)) agree(city, rev, sumOf(text)); }
function ask(city, theirs, rev, at) {
  asking.set(city, { rev, theirs, at });
  if (shown === city) shown = null;   // asked again, about a newer game on the account
  showNext();
}
function showNext() {
  if (shown !== null || !asking.size) return;
  const [city, q] = asking.entries().next().value, uid = user.id;
  shown = city;
  S().ask({ city, cloud: q.theirs, at: q.at, pick(which) {
    if (asking.get(city) === q) asking.delete(city);
    if (shown === city) shown = null;
    if (user && user.id === uid) {
      if (which === 'cloud') agree(city, q.rev, sumOf(q.theirs));     // the game has put it in the slot
      else cloud(() => { S().flush(); const t = S().text(city); return putSave(city, t, sumOf(t), q.rev, 0); });
    }
    showNext();
  } });
}
function unask(city) {
  if (city === undefined) { asking.clear(); if (shown !== null) { shown = null; window.UL?.save?.ask(null); } return; }
  if (!asking.delete(city) || shown !== city) return;
  shown = null; S().ask(null); showNext();
}
// As the page is hidden or closed, what hasn't gone up goes now, in a request that outlives the page.
function sendNow() {
  if (!cloudOn() || !token) return;
  const m = metaOf(), uid = user.id;
  if (!m?.saves) return;
  for (const city of citiesOf(m)) {
    const b = agreedOf(city);
    if (!b || asking.has(city)) continue;
    const text = S().text(city), sum = sumOf(text), tag = city + '|' + sum;
    if (sum === b.sum || sending.has(tag)) continue;
    clearTimeout(cloudTimer); cloudTimer = 0;
    if (cloudBusy) { cloud(() => pushSave()); return; }   // after the one under way
    const body = JSON.stringify({ p_game: PRE + city, p_data: text, p_rev: b.rev });
    sending.add(tag);
    fetch(SUPABASE_URL + '/rest/v1/rpc/put_save', { method: 'POST', keepalive: body.length < 60000, body,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } })
      .then(res => (res.ok ? res.json() : null))
      .then(rev => { const e = agreedOf(city); if (Number.isFinite(rev) && user && user.id === uid && e && e.rev === b.rev) agree(city, rev, sum); })
      .catch(() => { /* it goes up next time */ })
      .finally(() => sending.delete(tag));
  }
}
// Coming back to the page, or every minute while it's in view, it checks for games saved on other devices.
const recheck = () => { if (Date.now() - cloudSeen > 10000) cloud(() => reconcile()); };
document.addEventListener('visibilitychange', () => { if (document.hidden) sendNow(); else recheck(); });
window.addEventListener('pagehide', sendNow);
document.addEventListener('freeze', sendNow);
window.addEventListener('focus', recheck);
setInterval(() => { if (!document.hidden) cloud(() => reconcile()); }, 60000);

// ---------- dialogs ----------
function show(kind, html, wide = false) {
  if (!dialog) opener = document.activeElement;
  dialog = kind; card.innerHTML = html; veil.hidden = false; card.classList.toggle('wide', wide);
  (card.querySelector('input') || card.querySelector('[aria-pressed=true]') || card.querySelector('button'))?.focus();
}
function hide() {
  if (!dialog) return;
  dialog = null; veil.hidden = true; card.innerHTML = ''; card.classList.remove('wide'); boardSeq++;
  if (opener && opener.isConnected) opener.focus();
  opener = null;
}

function openBoard(city) {
  if (city) lbCity = city;
  if (!MAPS.some(m => m.id === lbCity)) lbCity = MAPS[0] ? MAPS[0].id : 'london';
  show('board', `<h2 id="olTitle">Leaderboard</h2><p class="olsub">Each player's best game. Riders carried after continuing in relaxed mode don't count.</p>
    <div class="olcities" role="group" aria-label="City">${MAPS.map(m => `<button data-ol="city" data-city="${m.id}" aria-pressed="${m.id === lbCity}">${esc(m.name)}</button>`).join('')}</div>
    <div class="oltable" id="olTable" aria-live="polite"></div>
    <div class="row"><button class="btn pri" data-ol="close">Close</button>${state === 'out' ? SIGN_IN : ''}</div>`);
  loadBoard();
}

async function loadBoard() {
  const seq = ++boardSeq, city = lbCity, box = document.getElementById('olTable');
  ls.set('lbcity', city);
  card.querySelectorAll('[data-ol=city]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.city === city)));
  box.innerHTML = '<p class="olmsg">Loading…</p>';
  const { data, error } = await sb.from('leaderboard').select('player_id,username,score,meta,rank,players')
    .eq('game', GAME).eq('level', city).order('score', { ascending: false }).order('updated_at', { ascending: true }).limit(10);
  if (seq !== boardSeq || dialog !== 'board') return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load the leaderboard. <button class="linkbtn" data-ol="retry">Try again</button></p>`; return; }
  if (!data.length) { box.innerHTML = `<p class="olmsg">No scores for ${esc(cityName(city))} yet. Finish a game there to set the first.</p>`; return; }
  const uid = user && user.id, tr = (r, isMe) => `<tr${isMe ? ' class="me"' : ''}><td class="rk n">${r.rank}</td><td>${esc(r.username)}${isMe ? ' (you)' : ''}</td><td class="r n">${r.score}</td><td class="r">${weekOf(r.meta && r.meta.days)}</td></tr>`;
  let rows = data.map(r => tr(r, r.player_id === uid)).join('');
  const mr = me && mine[city];
  if (mr && !data.some(r => r.player_id === uid)) rows += `<tr class="gap"><td colspan="4">⋯</td></tr>` + tr({ rank: mr.rank, username: me.username, score: mr.score, meta: { days: mr.days } }, true);
  const n = data[0].players;
  box.innerHTML = `<table class="lb"><thead><tr><th scope="col">#</th><th scope="col">Player</th><th scope="col" class="r">Riders</th><th scope="col" class="r">Reached</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="olmsg">${n} player${n === 1 ? '' : 's'} on the ${esc(cityName(city))} board.</p>`;
}

function openName() {
  const had = !!me;
  show('name', `<h2 id="olTitle">${had ? 'Change your username' : 'Pick a username'}</h2>
    <p>It's shown next to your scores on the leaderboards. ${NAME_RULE}</p>
    <form id="olName" novalidate><label class="olfield"><span>Username</span><input id="olInput" name="username" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="olErr" value="${had ? esc(me.username) : ''}"></label>
    <p class="olerr" id="olErr" role="alert"></p>
    <div class="row"><button class="btn pri" type="submit">Save</button><button class="btn" type="button" data-ol="close">${had ? 'Cancel' : 'Not now'}</button></div></form>`);
}

// ---------- settings (the game's dialog; game.js leaves #setAcct and #setAdmin for this) ----------
function renderSettings(force) {
  const box = document.getElementById('setAcct');
  if (!box) return;
  const key = [state, user && user.id, me === undefined ? '?' : me ? me.username : '-', admin, editor].join('|');
  if (key === setKey && !force) return;
  setKey = key;
  let h = '<h3>Account</h3>';
  if (state === 'loading') h += '<p class="small">Checking sign-in…</p>';
  else if (state === 'error') h += '<p class="small">Sign-in is unavailable right now.</p>';
  else if (state === 'out') h += `<p class="small" style="margin-bottom:10px">Sign in to join the leaderboards and keep your stats and saved game across devices.</p>${SIGN_IN}`;
  else if (me === undefined) h += '<p class="small">Signed in. Loading your account…</p>';
  else h += `<form class="olset" id="olSetName" novalidate><label for="olSetInput">${me ? 'Username' : 'Pick a username'}</label>
    <div class="olrow"><input id="olSetInput" name="username" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="olSetErr olSetRule" value="${me ? esc(me.username) : ''}"><button class="btn" type="submit">Save</button></div>
    <p class="olerr" id="olSetErr" role="status"></p><p class="small" id="olSetRule">Shown on the leaderboards. ${NAME_RULE}</p></form>`;
  box.innerHTML = h;
  const adm = document.getElementById('setAdmin');
  if (adm) adm.innerHTML = (editor ? '<h3>City editor</h3><div class="row"><button class="btn" data-ol="cities">Your cities</button></div>' : '')
    + (admin ? '<h3>Admin</h3><div class="row"><button class="btn" data-ol="admin">Players and game totals</button><button class="btn" data-ol="admincities">Cities and editors</button></div>' : '');
  settingsStats();
}

// Signed in, the lifetime numbers come from the account: every browser where it has signed in.
async function settingsStats() {
  const seq = ++setSeq;
  if (!user || !me) return;
  const uid = user.id;
  await flushStats();
  const { data, error } = await sb.from('player_stats').select('seconds,riders').eq('player_id', uid).eq('game', GAME).maybeSingle();
  if (seq !== setSeq || !user || user.id !== uid || error) return;
  const p = pendingStats(), m = document.getElementById('stMin'), r = document.getElementById('stRid'), n = document.getElementById('stNote');
  if (!m || !r || !n) return;
  m.textContent = Math.floor(((data ? data.seconds : 0) + p.sec) / 60).toLocaleString();
  r.textContent = Math.floor((data ? data.riders : 0) + p.riders).toLocaleString();
  n.textContent = `${me.username}'s play on every browser where you've signed in.`;
}

const ago = iso => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) { const h = Math.round(s / 3600); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  const d = Math.round(s / 86400);
  if (d < 2) return 'yesterday';
  if (d < 30) return d + ' days ago';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const fullDate = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// Admins only: the database returns other players' stats, editors and cities in progress only to accounts in the
// admins table. Three tabs: players, city editors, and cities from the editor.
function openAdmin(tab) {
  if (tab) admTab = tab;
  if (!window.ULE && admTab !== 'players') admTab = 'players';
  const tabs = window.ULE ? `<div class="oltabs" role="tablist" aria-label="Admin">${[['players', 'Players'], ['editors', 'City editors'], ['cities', 'Cities']].map(([k, n]) => `<button role="tab" data-ol="tab" data-tab="${k}" aria-selected="${admTab === k}">${n}${k === 'cities' && waiting ? `<i aria-label="${waiting} waiting">${waiting}</i>` : ''}</button>`).join('')}</div>` : '';
  show('admin', `<h2 id="olTitle">${window.ULE ? 'Admin' : 'Underline players'}</h2>${tabs}<div class="oladm" id="olAdm" aria-live="polite"><p class="olmsg">Loading…</p></div>
    <div class="row"><button class="btn pri" data-ol="close">Close</button></div>`, admTab === 'cities');
  card.querySelector('[aria-selected=true]')?.focus();
  if (admTab === 'editors') adminEditors(); else if (admTab === 'cities') adminCities(); else adminPlayers();
}
async function adminPlayers() {
  const seq = ++boardSeq;
  await flushStats();
  const [{ data, error }, guest] = await Promise.all([
    sb.from('players').select('id,username,created_at,player_stats(game,seconds,riders,last_played)').eq('player_stats.game', GAME),
    sb.from('guest_stats').select('seconds,riders,last_played').eq('game', GAME).maybeSingle()]);
  const box = document.getElementById('olAdm');
  if (seq !== boardSeq || dialog !== 'admin' || !box) return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load the players. <button class="linkbtn" data-ol="tab" data-tab="players">Try again</button></p>`; return; }
  const rows = data.map(p => { const st = (p.player_stats || [])[0] || {}; return { id: p.id, name: p.username, joined: p.created_at, sec: +st.seconds || 0, riders: +st.riders || 0, last: st.last_played || null }; });
  rows.sort((a, b) => (b.last ? Date.parse(b.last) : 0) - (a.last ? Date.parse(a.last) : 0) || Date.parse(b.joined) - Date.parse(a.joined));
  // General users: everyone's play while signed out, added together, always the first row.
  const gen = guest.error ? null : { gen: true, name: 'General users', sec: +(guest.data && guest.data.seconds) || 0, riders: +(guest.data && guest.data.riders) || 0, last: (guest.data && guest.data.last_played) || null };
  if (guest.error) console.warn('Underline: General users unavailable (' + (guest.error.code || '') + ' ' + guest.error.message + '). If the database is missing guest_stats, run supabase/schema.sql again.');
  const noTable = guest.error && /^(PGRST205|42P01|42501)$/.test(guest.error.code || '');   // schema.sql not run again yet
  const all = gen ? [gen, ...rows] : rows;
  const sum = k => all.reduce((t, r) => t + r[k], 0), n = v => Math.floor(v).toLocaleString(), uid = user && user.id;
  const lastCell = r => `<td class="ago"${r.last ? ` title="${esc(fullDate(r.last))}"` : ''}>${r.last ? esc(ago(r.last)) : 'Not yet'}</td>`;
  box.innerHTML = `<div class="stats"><div><b>${n(sum('sec') / 60)}</b><span>minutes played</span></div><div><b>${n(sum('riders'))}</b><span>riders delivered</span></div><div><b>${n(rows.length)}</b><span>player${rows.length === 1 ? '' : 's'}</span></div></div>
    <div class="oltable"><table class="lb"><thead><tr><th scope="col">Player</th><th scope="col">Last played</th><th scope="col" class="r">Minutes</th><th scope="col" class="r">Riders</th><th scope="col">Joined</th></tr></thead><tbody>
    ${all.map(r => r.gen ? `<tr class="gen"><td title="Everyone playing while signed out, added together">General users</td>${lastCell(r)}<td class="r n">${n(r.sec / 60)}</td><td class="r n">${n(r.riders)}</td><td>–</td></tr>`
      : `<tr${r.id === uid ? ' class="me"' : ''}><td>${esc(r.name)}</td>${lastCell(r)}<td class="r n">${n(r.sec / 60)}</td><td class="r n">${n(r.riders)}</td><td class="ago" title="${esc(fullDate(r.joined))}">${esc(ago(r.joined))}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="olmsg">General users adds together everyone's play while signed out. Players are everyone who has picked a username, with their signed-in play. Counted from December 2026 on.${gen ? '' : noTable ? ' Signed-out play will show here once supabase/schema.sql has been run again.' : " Couldn't load General users this time."}</p>`;
}

// ---------- city editor ----------
// Published cities from the city editor join everyone's game. They are kept on this browser too, so they are in
// the menu at once (and a game saved in one can be resumed) before the database answers; only the ones that
// changed since are fetched again.
const PUB_COLS = 'id,slug,title,data,unlock_from,unlock_score,sort,updated_at,owner:players(username)';
const toGame = list => list.map(x => ({ id: x.slug, level: x.data, author: x.author, unlock: x.unlock_from ? { from: x.unlock_from, score: x.unlock_score } : null }));
function useLevels(list) { if (window.UL && window.UL.addLevels) window.UL.addLevels(toGame(list)); }
let levelsSeq = 0;
async function loadLevels() {
  const seq = ++levelsSeq;
  const { data, error } = await sb.from('levels').select('id,slug,sort,updated_at').eq('status', 'published');
  if (error || seq !== levelsSeq) return;
  const had = new Map((ls.get('levels') || []).map(x => [x.id, x]));
  const need = data.filter(r => !had.has(r.id) || had.get(r.id).updated_at !== r.updated_at).map(r => r.id);
  if (need.length) {
    const r2 = await sb.from('levels').select(PUB_COLS).in('id', need);
    if (r2.error || seq !== levelsSeq) return;
    for (const r of r2.data) had.set(r.id, { id: r.id, slug: r.slug, title: r.title, data: r.data, unlock_from: r.unlock_from, unlock_score: r.unlock_score, updated_at: r.updated_at, author: r.owner && r.owner.username });
  }
  const list = data.filter(r => had.has(r.id) && r.slug).map(r => ({ ...had.get(r.id), sort: r.sort })).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  // kept for an instant menu next visit, unless it would crowd out saved games (the game drops it first when full)
  if (JSON.stringify(list).length < 1500000) ls.set('levels', list); else try { localStorage.removeItem('underline.levels'); } catch (e) { /* storage unavailable */ }
  useLevels(list);
}

// The way in, for editors: a card after the cities, or a button at the bottom of the main menu (see ENTRY).
let entry = null;
const PENCIL = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15l1-4 8.5-8.5a2.1 2.1 0 0 1 3 3L7 14z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M11 4l3 3" stroke="currentColor" stroke-width="1.9"/></svg>';
function entryUI() {
  const menu = document.getElementById('menu'); if (!menu) return;
  const on = editor && !!window.ULE && !!user && !!me;
  if (ENTRY === 'bar') {
    if (!entry) { entry = document.createElement('div'); entry.className = 'edentry'; entry.innerHTML = `<button class="btn pri" data-ol="cities">${PENCIL}City editor</button>`; menu.appendChild(entry); }
    entry.hidden = !on; menu.classList.toggle('hasentry', on);
  } else {
    const g = document.getElementById('cities'), t = g && g.querySelector('.edtile');
    if (!on) { t?.remove(); return; }
    if (g && !t) {
      const html = `<button class="cityc edtile" data-ol="cities"><div class="soonart" aria-hidden="true"><svg viewBox="0 0 160 90"><path d="M14 70h40l26-26h66" fill="none" stroke="#A6CFE5" stroke-width="14" stroke-linecap="round"/><path d="M30 26h34l24 24h44" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 12"/><circle cx="30" cy="26" r="8" fill="currentColor"/><rect x="124" y="42" width="16" height="16" fill="currentColor"/></svg></div><span class="tx"><span class="nm">City editor</span><span class="blurb">Draw a city of your own: its water, its stations week by week, and its upgrades.</span></span></button>`;
      const soon = g.querySelector('.cityc.soon');
      if (soon) soon.insertAdjacentHTML('beforebegin', html); else g.insertAdjacentHTML('beforeend', html);
    }
  }
}

const LV_COLS = 'id,title,status,data,admin_note,slug,unlock_from,unlock_score,sort,owner_id,created_at,updated_at,submitted_at,published_at';
const lvErr = e => !e ? 'something went wrong' : e.code === '42501' ? "this account can't save cities: check you're signed in and still an editor" : /at most 50/.test(e.message || '') ? 'you have 50 cities already: delete one first'
  : e.code === '23514' ? 'the city is too big to save' : /fetch|network|load failed/i.test(e.message || '') || !e.code ? 'check your connection' : e.message;
const stLabel = r => r.status === 'submitted' ? ['submitted', 'In review'] : r.status === 'published' ? ['published', 'Published'] : r.admin_note ? ['back', 'Sent back'] : ['', 'Draft'];
let lvs = [];          // the cities on screen, own or (admins) everyone's
function lvCard(r, mode) {
  const [cls, label] = stLabel(r), summary = window.ULE.summary(r.data), who = mode === 'admin' && r.owner ? ` · by ${esc(r.owner.username)}` : '';
  const when = r.status === 'submitted' && r.submitted_at ? 'submitted ' + ago(r.submitted_at) : r.status === 'published' && r.published_at ? 'published ' + ago(r.published_at) : 'saved ' + ago(r.updated_at);
  const u = window.ULE.clean(r.data).unlock, sug = u === null ? 'always open' : `${u.score} riders in ${cityName(u.from)}`;   // cleaned: data is whatever its editor sent
  const unl = r.status === 'published' ? (r.unlock_from ? `Opens after ${r.unlock_score} riders in ${esc(cityName(r.unlock_from))}.` : 'Always open.') : mode === 'admin' && sug ? `Suggested unlock: ${esc(sug)}.` : '';
  const df = window.ULE.difficulty && window.ULE.difficulty(r.data);   // the play-test it was saved with, if still for this version
  const dif = df ? `<span class="lvmeta">Difficulty <b class="lvdiff d${df.score >= 8 ? 'hard' : df.score >= 5 ? 'mid' : 'easy'}">${df.score}/10</b>, ${esc(df.words)}${mode === 'admin' ? ' (the editor\'s play-test; Look through, then Details, tests it again)' : ''}.</span>` : '';
  const b = (act, text, cls2 = '') => `<button class="btn${cls2}" data-ol="${act}" data-id="${r.id}">${text}</button>`;
  let btns = '';
  if (mode === 'own') {
    if (r.status === 'draft') btns = b('lvopen', 'Open', ' pri') + b('lvcopy', 'Make a copy') + b('lvdel', 'Delete', ' danger');
    else btns = b('lvopen', 'View', ' pri') + (r.status === 'submitted' ? b('lvwithdraw', 'Withdraw') : '') + b('lvcopy', 'Make a copy');
  } else {
    btns = b('lvtest', 'Test play', r.status === 'submitted' ? ' pri' : '') + b('lvlook', 'Look through');
    if (r.status === 'submitted') btns += b('lvpub', 'Publish…') + b('lvback', 'Send back…');
    else if (r.status === 'published') {
      const pub = lvs.filter(x => x.status === 'published'), k = pub.indexOf(r);
      btns += b('lvpub', 'Change unlock…') + b('lvunpub', 'Unpublish') + b('lvback', 'Send back…')
        + `<button class="btn" data-ol="lvmove" data-d="-1" data-id="${r.id}" aria-label="Earlier in the menu"${k > 0 ? '' : ' disabled'}>↑</button><button class="btn" data-ol="lvmove" data-d="1" data-id="${r.id}" aria-label="Later in the menu"${k < pub.length - 1 ? '' : ' disabled'}>↓</button>`;
    }
    btns += b('lvdel', 'Delete', ' danger');
  }
  return `<div class="lv" data-id="${r.id}"><canvas aria-hidden="true"></canvas><div class="lvtx"><b>${esc(r.title)}</b><span class="lvst ${cls}">${label}</span>
    <span class="lvmeta">${esc(summary)}${who} · ${esc(when)}</span>${unl ? `<span class="lvmeta">${unl}</span>` : ''}${dif}
    ${r.admin_note && r.status === 'draft' ? `<span class="lvnote"><b style="font-size:inherit">Note from an admin:</b> ${esc(r.admin_note)}</span>` : ''}
    <div class="lvbtns">${btns}</div><div class="lvform" id="lvf-${r.id}"></div></div></div>`;
}
function drawPreviews(box) { for (const el of box.querySelectorAll('.lv')) { const r = lvs.find(x => x.id === el.dataset.id); if (r) window.ULE.preview(el.querySelector('canvas'), r.data); } }
const lvById = id => lvs.find(x => x.id === id);
function backTo(where) {
  document.getElementById('menu').hidden = false;
  window.UL.menu();
  if (where === 'admin') openAdmin('cities'); else if (where === 'own') openCities();
}

// An editor's own cities.
async function openCities() {
  if (!editor || !window.ULE || !user) return;
  show('cities', `<h2 id="olTitle">Your cities</h2><p class="olsub">Draw a city in three steps: its water, its stations week by week, and its details. Save it to carry on another time, and submit it when it's ready: an admin test-plays it and may publish it to the game.</p>
    <div id="olLv" aria-live="polite"><p class="olmsg">Loading…</p></div>
    <div class="row" style="margin-top:14px"><button class="btn pri" data-ol="lvnew">New city</button><button class="btn" data-ol="close">Close</button></div>`, true);
  const seq = ++boardSeq, uid = user.id;
  const { data, error } = await sb.from('levels').select(LV_COLS).eq('owner_id', uid).order('updated_at', { ascending: false });
  const box = document.getElementById('olLv');
  if (seq !== boardSeq || dialog !== 'cities' || !box) return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load your cities${/PGRST205|42P01/.test(error.code || '') ? (admin ? ': run supabase/schema.sql again to add them to the database' : ': the database needs an update first') : ''}. <button class="linkbtn" data-ol="cities">Try again</button></p>`; return; }
  lvs = data;
  box.innerHTML = data.length ? `<div class="lvgrid">${data.map(r => lvCard(r, 'own')).join('')}</div>` : '<p class="olmsg">No cities yet. Start your first with New city.</p>';
  drawPreviews(box);
}
async function saveLevel(pl, rec) {
  if (!user) return { ok: false, error: 'you are signed out' };
  const cols = 'id,status,admin_note,created_at,updated_at,submitted_at,published_at';
  const { data, error } = rec.id
    ? await sb.from('levels').update({ title: pl.title, data: pl.data, grid: pl.grid }).eq('id', rec.id).select(cols).maybeSingle()
    : await sb.from('levels').insert({ owner_id: user.id, title: pl.title, data: pl.data, grid: pl.grid }).select(cols).single();
  if (error) return { ok: false, error: lvErr(error) };
  if (!data) return { ok: false, error: "it can't be changed now: it may be in review, or this account isn't an editor any more" };
  return { ok: true, rec: data };
}
async function lvRpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args);
  return error ? { ok: false, error: lvErr(error) } : { ok: true, rec: data };
}
const ownOpts = () => ({ save: saveLevel, submit: r => lvRpc('submit_level', { p_id: r.id }), withdraw: r => lvRpc('withdraw_level', { p_id: r.id }), onClose: () => backTo('own') });
async function fullLevel(id) {
  const { data, error } = await sb.from('levels').select(LV_COLS + ',grid,owner:players(username)').eq('id', id).maybeSingle();
  return error || !data ? null : { ...data, owner: data.owner && data.owner.username };
}
function formMsg(id, html) { const f = document.getElementById('lvf-' + id); if (f) f.innerHTML = html; return f; }
async function openLevel(id, how) {
  formMsg(id, '<p class="olmsg" style="margin:0">Opening…</p>');
  const rec = await fullLevel(id);
  if (!rec) { formMsg(id, `<p class="olerr" role="alert">Couldn't open it. Check your connection and try again.</p>`); return; }
  hide();
  if (how === 'admin') {
    const u = window.ULE.clean(rec.data).unlock;
    window.ULE.open(rec, { readOnly: true, backLabel: 'Back to the city', onClose: () => backTo('admin'),
      note: `<b>${esc(stLabel(rec)[1])}</b>, by ${esc(rec.owner || 'an editor')}. ${u === null ? 'Suggested: always open.' : `Suggested unlock: ${+u.score} riders in ${esc(cityName(u.from))}.`} Look through each step and week; Test play tries it, and Details shows its difficulty, play-tested here.` });
  } else window.ULE.open(rec, ownOpts());
}
async function copyLevel(id) {
  formMsg(id, '<p class="olmsg" style="margin:0">Copying…</p>');
  const rec = await fullLevel(id);
  if (!rec) { formMsg(id, `<p class="olerr" role="alert">Couldn't copy it. Check your connection and try again.</p>`); return; }
  const title = (rec.title + ' (copy)').slice(0, 40), data = { ...rec.data, title };
  const r = await saveLevel({ title, data, grid: rec.grid }, {});
  if (!r.ok) { formMsg(id, `<p class="olerr" role="alert">Couldn't copy it: ${esc(r.error)}.</p>`); return; }
  openCities();
}
function askDelete(id) {
  const r = lvById(id); if (!r) return;
  formMsg(id, `<p style="margin:0">Delete ${esc(r.title)}? This can't be undone${r.status === 'published' ? ', and it leaves the game' : ''}.</p><div class="row"><button class="btn danger" data-ol="lvdelyes" data-id="${id}">Delete</button><button class="btn" data-ol="lvcancel" data-id="${id}">Cancel</button></div>`);
}
async function delLevel(id) {
  const r = lvById(id), { error } = await sb.from('levels').delete().eq('id', id);
  if (error) { formMsg(id, `<p class="olerr" role="alert">Couldn't delete it: ${esc(lvErr(error))}.</p>`); return; }
  try { localStorage.removeItem('underline.edit.' + id); } catch (e) { /* storage unavailable */ }
  if (r && r.status === 'published') loadLevels();
  if (dialog === 'admin') adminCities(); else openCities();
}
async function withdrawLevel(id) {
  const r = await lvRpc('withdraw_level', { p_id: id });
  if (!r.ok) { formMsg(id, `<p class="olerr" role="alert">Couldn't withdraw it: ${esc(r.error)}.</p>`); return; }
  openCities();
}
function testLevel(id, back) {
  const r = lvById(id); if (!r) return;
  hide();
  window.UL.test(r.data, { back: back === 'admin' ? 'Back to Admin' : 'Back to your cities', author: r.owner && r.owner.username, onExit: () => backTo(back) });
}

// Admins: who may use the editor.
async function adminEditors() {
  const seq = ++boardSeq;
  const [{ data, error }, lv] = await Promise.all([sb.from('editors').select('player_id,added_at,player:players(username)').order('added_at', { ascending: true }), sb.from('levels').select('owner_id,status')]);
  const box = document.getElementById('olAdm');
  if (seq !== boardSeq || dialog !== 'admin' || !box) return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load the editors${/PGRST205|42P01/.test(error.code || '') ? ': run supabase/schema.sql again to add them to the database' : ''}. <button class="linkbtn" data-ol="tab" data-tab="editors">Try again</button></p>`; return; }
  const count = id => (lv.data || []).filter(l => l.owner_id === id).length;
  box.innerHTML = `<p class="olsub" style="margin-top:0">Editors get a City editor card in the main menu, where they draw cities and submit them for review. Admins can always use it.</p>
    <form id="olEdAdd" class="olset" novalidate><label for="olEdName">Add an editor by username</label><div class="olrow"><input id="olEdName" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="olEdErr"><button class="btn" type="submit">Add</button></div><p class="olerr" id="olEdErr" role="status"></p></form>
    ${data.length ? `<div class="oltable" style="margin-top:12px"><table class="lb"><thead><tr><th scope="col">Editor</th><th scope="col">Added</th><th scope="col" class="r">Cities</th><th scope="col"><span class="sr" style="position:absolute;left:-9999px">Remove</span></th></tr></thead><tbody>
      ${data.map(e => `<tr><td>${esc(e.player ? e.player.username : '?')}</td><td class="ago" title="${esc(fullDate(e.added_at))}">${esc(ago(e.added_at))}</td><td class="r n">${count(e.player_id)}</td><td class="r"><button class="linkbtn" data-ol="edremove" data-id="${e.player_id}" data-name="${esc(e.player ? e.player.username : '')}">Remove</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="olmsg">No editors yet.</p>'}`;
}
async function addEditor(name) {
  const err = document.getElementById('olEdErr'), say = (t, ok) => { if (err) { err.classList.toggle('ok', !!ok); err.textContent = t; } };
  if (!NAME_RE.test(name)) return say('Usernames are 3 to 20 letters, numbers, _ or -.');
  say('Adding…', true);
  const { data, error } = await sb.rpc('add_editor', { p_username: name });
  if (error) return say(error.code === 'P0002' ? `No player is called ${name}. They need to sign in and pick that username first.` : "Couldn't add them. Check your connection and try again.");
  await adminEditors();
  const e2 = document.getElementById('olEdErr'); if (e2) { e2.classList.add('ok'); e2.textContent = `${data} is an editor now.`; }
  document.getElementById('olEdName')?.focus();
}
async function removeEditor(id, name) {
  const { error } = await sb.rpc('remove_editor', { p_player: id });
  if (error) { const e = document.getElementById('olEdErr'); if (e) { e.classList.remove('ok'); e.textContent = "Couldn't remove them. Check your connection and try again."; } return; }
  await adminEditors();
  const e2 = document.getElementById('olEdErr'); if (e2) { e2.classList.add('ok'); e2.textContent = `${name} can't use the city editor any more. Their cities stay.`; }
}

// Admins: every city from the editor, waiting for review first.
let waiting = 0;
async function adminCities() {
  const seq = ++boardSeq;
  const { data, error } = await sb.from('levels').select(LV_COLS + ',owner:players(username)').order('updated_at', { ascending: false });
  const box = document.getElementById('olAdm');
  if (seq !== boardSeq || dialog !== 'admin' || !box) return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load the cities${/PGRST205|42P01/.test(error.code || '') ? ': run supabase/schema.sql again to add them to the database' : ''}. <button class="linkbtn" data-ol="tab" data-tab="cities">Try again</button></p>`; return; }
  const sub = data.filter(r => r.status === 'submitted').sort((a, b) => Date.parse(a.submitted_at || 0) - Date.parse(b.submitted_at || 0));
  const pub = data.filter(r => r.status === 'published').sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const dr = data.filter(r => r.status === 'draft');
  lvs = [...sub, ...pub, ...dr];
  const was = waiting; waiting = sub.length;
  const tab = card.querySelector('[data-tab=cities]');
  if (tab && was !== waiting) tab.innerHTML = 'Cities' + (waiting ? `<i aria-label="${waiting} waiting">${waiting}</i>` : '');
  const sec = (title, list, empty, note = '') => `<section class="lvsec"><h3>${title} (${list.length})</h3>${note}${list.length ? `<div class="lvgrid">${list.map(r => lvCard(r, 'admin')).join('')}</div>` : `<p class="olmsg">${empty}</p>`}</section>`;
  box.innerHTML = sec('Waiting for review', sub, 'Nothing to review.', '<p class="olsub" style="margin:-4px 0 10px">Test-play a city, look through its weeks, then publish it or send it back with a note.</p>')
    + sec('Published', pub, 'No cities from the editor are in the game yet.', '<p class="olsub" style="margin:-4px 0 10px">In the game for everyone, in this order after the eight cities.</p>')
    + sec('In progress', dr, 'No drafts.', '<p class="olsub" style="margin:-4px 0 10px">Drafts editors are working on, as last saved.</p>');
  drawPreviews(box);
}
function pubForm(id) {
  const r = lvById(id); if (!r) return;
  const u = r.status === 'published' ? (r.unlock_from ? { from: r.unlock_from, score: r.unlock_score } : null) : window.ULE.clean(r.data).unlock;
  const cities = MAPS.filter(m => !m.custom);
  const f = formMsg(id, `<form class="lvpubf" data-id="${id}" novalidate><label>Opens<select name="from"><option value="">Always open</option>${cities.map(m => `<option value="${m.id}"${u && u.from === m.id ? ' selected' : ''}>After a score in ${esc(m.name)}</option>`).join('')}</select></label>
    <label>Score<input type="number" name="score" min="1" max="100000" step="10" value="${u && +u.score > 0 ? Math.round(+u.score) : 300}"${u ? '' : ' disabled'}></label>
    <p class="olerr" role="alert"></p><div class="row"><button class="btn pri" type="submit">${r.status === 'published' ? 'Save' : 'Publish to the game'}</button><button class="btn" type="button" data-ol="lvcancel" data-id="${id}">Cancel</button></div></form>`);
  f.querySelector('select').addEventListener('change', e => { f.querySelector('[name=score]').disabled = !e.target.value; });
  f.querySelector('select').focus();
}
async function publish(form) {
  const id = form.dataset.id, from = form.from.value || null, score = Math.round(+form.score.value), err = form.querySelector('.olerr');
  if (from && !(score >= 1 && score <= 100000)) { err.textContent = 'Pick a score from 1 to 100000.'; return; }
  err.classList.add('ok'); err.textContent = 'Publishing…';
  const r = await lvRpc('publish_level', { p_id: id, p_from: from, p_score: from ? score : null });
  if (!r.ok) { err.classList.remove('ok'); err.textContent = "Couldn't publish it: " + r.error + '.'; return; }
  loadLevels(); adminCities();
}
function backForm(id) {
  const f = formMsg(id, `<form class="lvbackf" data-id="${id}" novalidate><label>What should change? Its editor sees this note.<textarea name="note" maxlength="1000"></textarea></label><p class="olerr" role="alert"></p>
    <div class="row"><button class="btn pri" type="submit">Send back</button><button class="btn" type="button" data-ol="lvcancel" data-id="${id}">Cancel</button></div></form>`);
  f.querySelector('textarea').focus();
}
async function sendBack(form) {
  const id = form.dataset.id, r0 = lvById(id), err = form.querySelector('.olerr');
  const r = await lvRpc('return_level', { p_id: id, p_note: form.note.value });
  if (!r.ok) { err.textContent = "Couldn't send it back: " + r.error + '.'; return; }
  if (r0 && r0.status === 'published') loadLevels();
  adminCities();
}
async function unpublish(id) {
  const r = await lvRpc('unpublish_level', { p_id: id });
  if (!r.ok) { formMsg(id, `<p class="olerr" role="alert">Couldn't unpublish it: ${esc(r.error)}.</p>`); return; }
  loadLevels(); adminCities();
}
async function moveLevel(id, d) {
  const pub = lvs.filter(x => x.status === 'published'), k = pub.findIndex(x => x.id === id), j = k + d;
  if (k < 0 || j < 0 || j >= pub.length) return;
  [pub[k], pub[j]] = [pub[j], pub[k]];
  const r = await lvRpc('reorder_levels', { p_ids: pub.map(x => x.id) });
  if (!r.ok) { formMsg(id, `<p class="olerr" role="alert">Couldn't move it: ${esc(r.error)}.</p>`); return; }
  loadLevels(); adminCities();
}

let saving = false;
async function saveName(name, errId) {
  const err = document.getElementById(errId), say = t => { if (err) { err.classList.remove('ok'); err.textContent = t; } };
  if (!NAME_RE.test(name)) return say(NAME_RULE);
  if (saving || !user) return;
  if (me && me.username === name) return dialog === 'name' ? hide() : say('');
  saving = true; say('');
  const uid = user.id;
  const q = me ? sb.from('players').update({ username: name }).eq('id', uid).select('id,username').single()
    : sb.from('players').insert({ id: uid, username: name }).select('id,username').single();
  const { data, error } = await q;
  saving = false;
  if (!user || user.id !== uid) return;
  if (error) return say(error.code === '23505' ? 'That username is taken. Try another.' : error.code === '23514' ? NAME_RULE : "Couldn't save it. Check your connection and try again.");
  me = data;
  if (dialog === 'name') hide();
  else {      // the settings form is drawn again with the new name
    refresh();
    const e2 = document.getElementById(errId), inp = document.getElementById('olSetInput');
    if (e2) { e2.classList.add('ok'); e2.textContent = 'Saved.'; }
    inp?.focus();
  }
  await sync();
  checkAdmin(sessionSeq);
}

async function signIn() {
  await flushFirst();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) { note = "Couldn't start sign-in. Check your connection and try again."; refresh(); }
}

async function signOut() {
  hide();
  await Promise.all([flushFirst(), Promise.race([cloud(() => { window.UL.save.flush(); return pushSave(); }), new Promise(r => setTimeout(r, 2000))])]);
  const { error } = await sb.auth.signOut({ scope: 'local' });
  if (error) { note = "Couldn't sign out. Try again."; refresh(); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-ol]');
  if (!b) { if (e.target === veil && (dialog === 'board' || dialog === 'cities')) hide(); return; }
  if (!sb) return;
  const a = b.dataset.ol;
  if (a === 'signin') signIn();
  else if (a === 'signout') signOut();
  else if (a === 'board') openBoard(b.dataset.city);
  else if (a === 'rename') { if (user && me !== undefined) openName(); }
  else if (a === 'city') { lbCity = b.dataset.city; loadBoard(); }
  else if (a === 'retry') loadBoard();
  else if (a === 'admin') { if (admin) openAdmin('players'); }
  else if (a === 'admincities') { if (admin) openAdmin('cities'); }
  else if (a === 'tab') { if (admin) openAdmin(b.dataset.tab); }
  else if (a === 'close') hide();
  else if (!window.ULE || !user) return;
  // the city editor
  else if (a === 'cities') { if (editor) openCities(); }
  else if (a === 'lvnew') { if (editor) { hide(); window.ULE.open(null, ownOpts()); } }
  else if (a === 'lvopen') openLevel(b.dataset.id, 'own');
  else if (a === 'lvcopy') copyLevel(b.dataset.id);
  else if (a === 'lvdel') askDelete(b.dataset.id);
  else if (a === 'lvdelyes') delLevel(b.dataset.id);
  else if (a === 'lvcancel') formMsg(b.dataset.id, '');
  else if (a === 'lvwithdraw') withdrawLevel(b.dataset.id);
  else if (a === 'lvtest') testLevel(b.dataset.id, dialog === 'admin' ? 'admin' : 'own');
  else if (!admin) return;
  else if (a === 'lvlook') openLevel(b.dataset.id, 'admin');
  else if (a === 'lvpub') pubForm(b.dataset.id);
  else if (a === 'lvback') backForm(b.dataset.id);
  else if (a === 'lvunpub') unpublish(b.dataset.id);
  else if (a === 'lvmove') moveLevel(b.dataset.id, +b.dataset.d);
  else if (a === 'edremove') removeEditor(b.dataset.id, b.dataset.name);
});
document.addEventListener('submit', e => {
  if (e.target.id === 'olName') { e.preventDefault(); saveName(document.getElementById('olInput').value.trim(), 'olErr'); }
  else if (e.target.id === 'olSetName') { e.preventDefault(); saveName(document.getElementById('olSetInput').value.trim(), 'olSetErr'); }
  else if (e.target.id === 'olEdAdd') { e.preventDefault(); if (admin) addEditor(document.getElementById('olEdName').value.trim()); }
  else if (e.target.classList.contains('lvpubf')) { e.preventDefault(); if (admin) publish(e.target); }
  else if (e.target.classList.contains('lvbackf')) { e.preventDefault(); if (admin) sendBack(e.target); }
});
document.addEventListener('keydown', e => {
  if (!dialog) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); hide(); }
  else if (e.key === 'Tab') {      // keep focus inside the dialog
    const f = [...card.querySelectorAll('button, input, select, textarea')].filter(x => !x.disabled);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  } else if (e.code === 'Space' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) e.stopImmediatePropagation();
}, true);

// ---------- start ----------
// A sign-in that Google or Supabase turned back arrives with an error in the address.
const back = new URLSearchParams(location.search + '&' + location.hash.slice(1));
const backErr = back.get('error_description') || back.get('error');

useLevels(ls.get('levels') || []);
window.UL?.account?.();
function init() {
  if (!window.supabase || !window.supabase.createClient) { state = 'error'; bar(); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  loadLevels();
  let first = true;
  sb.auth.onAuthStateChange((event, session) => {
    token = session ? session.access_token : '';
    // Supabase asks that other calls wait until this callback has returned.
    setTimeout(() => {
      if (first) {
        first = false;
        if (backErr) note = /cancel|denied/i.test(backErr) ? 'Sign-in was cancelled.' : 'Sign-in didn’t finish: ' + backErr;
        if (backErr || back.has('code')) history.replaceState(history.state, '', location.pathname);
      }
      onSession(session);
    }, 0);
  });
}
const s = document.createElement('script');
s.src = LIB; s.async = true; s.onload = init;
s.onerror = () => { state = 'error'; bar(); };
document.head.appendChild(s);
})();
