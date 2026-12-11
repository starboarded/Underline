// Underline online: Google sign-in, usernames, per-city leaderboards and lifetime stats, through Supabase.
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

if (!SUPABASE_URL || !SUPABASE_KEY || !/^https?:$/.test(location.protocol)) return;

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
let lbCity = ls.get('lbcity') || 'london', boardSeq = 0, opener = null, sessionSeq = 0, setKey = '', setSeq = 0;

// ---------- hooks the game calls ----------
window.ULX = {
  best(id) { const r = user && me && mine[id]; return r ? { score: r.score, days: r.days } : null; },
  menu() {
    bar();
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
  settings() { setKey = ''; renderSettings(); }
};

function refresh() {
  if (window.UL && !window.UL.playing) window.UL.menu(); else bar();
  cardLine();
  renderSettings();
}

function bar() {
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
  if (!await loadMine()) { note = OFFLINE; refresh(); return false; }
  const rows = [];
  for (const m of MAPS) {
    const r = ls.get('best.' + m.id);
    if (!r || !(r.score > 0) || !Number.isFinite(r.days) || (r.uid && r.uid !== user.id)) continue;
    claim(m.id);
    if (!mine[m.id] || r.score > mine[m.id].score) rows.push(row(m.id, r.score, Math.floor(r.days)));
  }
  const ok = await upload(rows);
  note = ok ? '' : OFFLINE;
  if (last && last.status === 'noname' && ok) last.status = 'saved';
  refresh();
  return ok;
}

async function onSession(session) {
  const uid = session && session.user ? session.user.id : null;
  if (uid && user && user.id === uid) return;      // token refresh or a repeat event
  const seq = ++sessionSeq;
  user = uid ? { id: uid } : null; me = undefined; mine = {}; admin = false;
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
  const { data, error } = await sb.rpc('is_admin');
  if (seq !== sessionSeq) return;
  admin = !error && data === true;
  // A missing function means supabase/schema.sql hasn't been run again since stats and admins were added.
  if (error) console.warn('Underline: admin check failed (' + (error.code || '') + ' ' + error.message + '). If the database is missing is_admin(), run supabase/schema.sql again.');
  if (admin) { bar(); renderSettings(true); }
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

// ---------- dialogs ----------
function show(kind, html) {
  if (!dialog) opener = document.activeElement;
  dialog = kind; card.innerHTML = html; veil.hidden = false;
  (card.querySelector('input') || card.querySelector('[aria-pressed=true]') || card.querySelector('button'))?.focus();
}
function hide() {
  if (!dialog) return;
  dialog = null; veil.hidden = true; card.innerHTML = ''; boardSeq++;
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
  const key = [state, user && user.id, me === undefined ? '?' : me ? me.username : '-', admin].join('|');
  if (key === setKey && !force) return;
  setKey = key;
  let h = '<h3>Account</h3>';
  if (state === 'loading') h += '<p class="small">Checking sign-in…</p>';
  else if (state === 'error') h += '<p class="small">Sign-in is unavailable right now.</p>';
  else if (state === 'out') h += `<p class="small" style="margin-bottom:10px">Sign in to join the leaderboards and keep your stats across devices.</p>${SIGN_IN}`;
  else if (me === undefined) h += '<p class="small">Signed in. Loading your account…</p>';
  else h += `<form class="olset" id="olSetName" novalidate><label for="olSetInput">${me ? 'Username' : 'Pick a username'}</label>
    <div class="olrow"><input id="olSetInput" name="username" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="olSetErr olSetRule" value="${me ? esc(me.username) : ''}"><button class="btn" type="submit">Save</button></div>
    <p class="olerr" id="olSetErr" role="status"></p><p class="small" id="olSetRule">Shown on the leaderboards. ${NAME_RULE}</p></form>`;
  box.innerHTML = h;
  const adm = document.getElementById('setAdmin');
  if (adm) adm.innerHTML = admin ? '<h3>Admin</h3><button class="btn" data-ol="admin">Players and game totals</button>' : '';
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

// Admins only: the database returns other players' stats only to accounts in the admins table.
async function openAdmin() {
  show('admin', `<h2 id="olTitle">Underline players</h2><div class="oladm" id="olAdm" aria-live="polite"><p class="olmsg">Loading…</p></div>
    <div class="row"><button class="btn pri" data-ol="close">Close</button></div>`);
  const seq = ++boardSeq;
  await flushStats();
  const [{ data, error }, guest] = await Promise.all([
    sb.from('players').select('id,username,created_at,player_stats(game,seconds,riders,last_played)').eq('player_stats.game', GAME),
    sb.from('guest_stats').select('seconds,riders,last_played').eq('game', GAME).maybeSingle()]);
  const box = document.getElementById('olAdm');
  if (seq !== boardSeq || dialog !== 'admin' || !box) return;
  if (error) { box.innerHTML = `<p class="olmsg">Couldn't load the players. <button class="linkbtn" data-ol="admin">Try again</button></p>`; return; }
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
  await flushFirst();
  const { error } = await sb.auth.signOut({ scope: 'local' });
  if (error) { note = "Couldn't sign out. Try again."; refresh(); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-ol]');
  if (!b) { if (e.target === veil && dialog === 'board') hide(); return; }
  if (!sb) return;
  const a = b.dataset.ol;
  if (a === 'signin') signIn();
  else if (a === 'signout') signOut();
  else if (a === 'board') openBoard(b.dataset.city);
  else if (a === 'rename') { if (user && me !== undefined) openName(); }
  else if (a === 'city') { lbCity = b.dataset.city; loadBoard(); }
  else if (a === 'retry') loadBoard();
  else if (a === 'admin') { if (admin) openAdmin(); }
  else if (a === 'close') hide();
});
document.addEventListener('submit', e => {
  if (e.target.id === 'olName') { e.preventDefault(); saveName(document.getElementById('olInput').value.trim(), 'olErr'); }
  else if (e.target.id === 'olSetName') { e.preventDefault(); saveName(document.getElementById('olSetInput').value.trim(), 'olSetErr'); }
});
document.addEventListener('keydown', e => {
  if (!dialog) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); hide(); }
  else if (e.key === 'Tab') {      // keep focus inside the dialog
    const f = [...card.querySelectorAll('button, input')].filter(x => !x.disabled);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  } else if (e.code === 'Space' && e.target.tagName !== 'INPUT') e.stopImmediatePropagation();
}, true);

// ---------- start ----------
// A sign-in that Google or Supabase turned back arrives with an error in the address.
const back = new URLSearchParams(location.search + '&' + location.hash.slice(1));
const backErr = back.get('error_description') || back.get('error');

function init() {
  if (!window.supabase || !window.supabase.createClient) { state = 'error'; bar(); return; }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  let first = true;
  sb.auth.onAuthStateChange((event, session) => {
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
