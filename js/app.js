import { CONFIG } from './config.js';
import { STARTER } from './seed.js';
import { coverSrc, search as olSearch, enrich } from './lookup.js';

/* ---------------- constants ---------------- */
const GENRES = ['Fantasy', 'Science fiction', 'Thriller & mystery', 'Literary fiction', 'Historical fiction', 'Classics', 'Young adult', "Children's", 'Romance', 'Horror', 'Poetry', 'Plays', 'Mythology', 'History', 'Biography & memoir', 'Philosophy & spirituality', 'Science & maths', 'Self-help', 'Non-fiction', 'Humour'];
const LEATHER = { Fantasy: '#3d2347', 'Science fiction': '#1d3150', 'Thriller & mystery': '#2b2420', 'Literary fiction': '#4a2a18', Classics: '#5e1a22', 'Young adult': '#5a2340', "Children's": '#6e4314', Romance: '#6a2232', Horror: '#1f2a1f', Poetry: '#2a3b4f', Mythology: '#5b3415', History: '#4f3a1c', 'Biography & memoir': '#3f3324', 'Philosophy & spirituality': '#36284f', 'Science & maths': '#1f3d3d', 'Non-fiction': '#33393f', Humour: '#6b5418', 'Historical fiction': '#4b2f2a', Plays: '#3a2f4a', 'Self-help': '#2f4a3a' };
const LEATHERS = ['#5e1a22', '#1d3150', '#3d2347', '#1f3d3d', '#4a2a18', '#2b3a1f', '#5b3415', '#26304a', '#4f1f36', '#3a3020'];
const SHELVES = [['reading', 'Reading', 'Currently reading'], ['want', 'Want to Read', 'Want to read'], ['read', 'Read', 'Read']];
const SHELF_NAME = Object.fromEntries(SHELVES.map(([k, l]) => [k, l]));
const FMT = { print: 'Print', ebook: 'Ebook', audio: 'Audiobook' };
const COLOURS = ['#3f7a96', '#a8476b', '#b8892e', '#5b7f3a', '#7056a8', '#9a4a2a'];
const VIEWS = ['shelves', 'catalogue', 'stats', 'reviews', 'lent', 'tools'];
const FLEUR = '<svg class="fleur" viewBox="0 0 220 18" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M0 9h84M136 9h84"/><path d="M84 9c7-7 12-7 16 0-4 7-9 7-16 0zM136 9c-7-7-12-7-16 0 4 7 9 7 16 0z"/><path d="M110 1.5c-5 0-8.5 3.4-8.5 7.5s3.5 7.5 8.5 7.5 8.5-3.4 8.5-7.5-3.5-7.5-8.5-7.5z"/></g><circle cx="110" cy="9" r="2.4" fill="currentColor"/><circle cx="2" cy="9" r="1.6" fill="currentColor"/><circle cx="218" cy="9" r="1.6" fill="currentColor"/></svg>';
const CREST = '<svg viewBox="0 0 170 58" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M18 58C30 16 140 16 152 58"/><path d="M38 58C48 30 122 30 132 58" opacity=".75"/><path d="M85 30v28M68 33l9 25M102 33l-9 25M53 41l20 17M117 41l-20 17" opacity=".55"/></g><circle cx="85" cy="20" r="4.5" fill="currentColor"/><path d="M76 20h-14M94 20h14" stroke="currentColor"/></svg>';

/* ---------------- state ---------------- */
const S = {
  ready: false, authed: false, denied: false, error: '', user: null,
  books: [], readers: {}, entries: {}, comments: [],
  view: 'shelves', who: null, open: null, q: '', genre: 'All', fmt: 'all', sort: 'added', limit: 120, synFull: false,
  series: '', year: 0, layout: (() => { try { return localStorage.getItem('rr-layout') || 'covers'; } catch { return 'covers'; } })(),
};
let IDX = { byBook: {}, cBy: {}, map: new Map() };
let store = null;
let modalKind = '';
let profilePrompted = false;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const me = () => S.user?.uid || '';
const ent = (uid, bid) => S.entries[uid + '__' + bid];
const book = (id) => IDX.map.get(id);
const stars = (n) => '★'.repeat(Math.max(0, Math.min(5, n | 0))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n | 0)));
const safeCol = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#6b5a44');
const label = (uid) => S.readers[uid]?.label || 'Someone';
const poss = (n) => (/s$/i.test(n) ? n + '’' : n + '’s');
const sortTitle = (t) => String(t || '').replace(/^(the|a|an)\s+/i, '').toLowerCase();
const readers = () => Object.entries(S.readers).map(([id, r]) => ({ id, ...r })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const av = (uid, cls = '') => `<span class="av ${cls}" style="--c:${safeCol(S.readers[uid]?.colour)}" aria-hidden="true">${esc((label(uid)[0] || '?').toUpperCase())}</span>`;
function ago(t) {
  if (!t) return '';
  const d = Math.floor((Date.now() - t) / 86400000);
  if (d < 1) return 'today';
  if (d < 2) return 'yesterday';
  if (d < 30) return d + ' days ago';
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function familyAvg(bid) {
  const r = (IDX.byBook[bid] || []).map((e) => e.rating).filter((x) => x > 0);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3600);
}
const errMsg = (e) => (e?.code === 'permission-denied' ? 'You don’t have permission to change that.' : e?.message || 'Something went wrong.');
const run = async (p, ok) => { try { await p; if (ok) toast(ok); } catch (e) { toast(errMsg(e)); } };

const hash = (t) => { let h = 7; for (const c of String(t || '')) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
// Books in a series share one binding colour so a set looks like a set.
const leather = (b) => (b.series ? LEATHERS[hash(b.series.toLowerCase()) % LEATHERS.length] : LEATHER[(b.genres || [])[0]] || LEATHERS[hash(b.title) % LEATHERS.length]);
const seriesNum = (b) => { const n = parseFloat(b.seriesNo); return Number.isFinite(n) ? n : /prequel/i.test(b.seriesNo || '') ? 0 : 99; };
const bySeries = (a, b) => seriesNum(a) - seriesNum(b) || sortTitle(a.title).localeCompare(sortTitle(b.title));
const missingStarter = () => STARTER.filter((b) => !isDup(b.title, b.author));

// A book seen from the side: width from its page count, height varied a little, gilt title down the spine.
function spine(b, extra = '', attrs = '') {
  const p = b.pages || 320;
  const w = Math.round(Math.max(26, Math.min(60, 16 + p / 18)));
  const h = 168 + (hash(b.title) % 36);
  const l = (0.82 + (hash(b.title + 'l') % 40) / 100).toFixed(2);
  const sur = String(b.author || '').split('&')[0].trim().split(' ').pop();
  return `<button class="spine ${S.open === b.id ? 'sel' : ''}" data-open="${esc(b.id)}" style="--c:${leather(b)};--w:${w}px;--h:${h}px;--l:${l}" title="${esc(b.title)} · ${esc(b.author)}"${attrs}>${extra}<span class="sp-t">${esc(b.title)}</span><span class="sp-a">${esc(sur)}</span></button>`;
}
function layoutSwitch() {
  return `<span class="seg2" role="group" aria-label="Show books as">${[['covers', 'Covers'], ['spines', 'Spines']].map(([k, l]) => `<button class="${S.layout === k ? 'on' : ''}" data-act="layout" data-v="${k}" aria-pressed="${S.layout === k}">${l}</button>`).join('')}</span>`;
}
// Keep series together: each series sits where its first member falls, in reading order.
function groupSeries(list) {
  const out = [], done = new Set();
  for (const b of list) {
    const k = (b.series || '').trim().toLowerCase();
    if (!k) { out.push(b); continue; }
    if (done.has(k)) continue;
    done.add(k);
    out.push(...list.filter((x) => (x.series || '').trim().toLowerCase() === k).sort(bySeries));
  }
  return out;
}

function cover(b, size = 'M') {
  const src = coverSrc(b, size);
  return `<span class="cov${src ? ' has-img' : ''}" style="--c:${leather(b)}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.parentNode.classList.remove('has-img');this.remove()">` : ''}<span class="ct">${esc(b.title)}</span><span class="ca">${esc(b.author)}</span></span>`;
}
function matches(b, q) {
  if (!q) return true;
  if (q.startsWith('#')) { const t = q.slice(1); return (b.tags || []).some((x) => x.toLowerCase().startsWith(t)); }
  const hay = [b.title, b.author, b.series, (b.tags || []).join(' '), (b.genres || []).join(' '), b.isbn, b.location].join(' ').toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}
function shelf(uid, status) {
  return Object.values(S.entries)
    .filter((e) => e.uid === uid && e.status === status && IDX.map.has(e.bookId))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .map((e) => ({ b: book(e.bookId), e }))
    .reduce((acc, x, _, all) => {
      const k = (x.b.series || '').trim().toLowerCase();
      if (!k) acc.push(x);
      else if (!acc.some((y) => (y.b.series || '').trim().toLowerCase() === k))
        acc.push(...all.filter((y) => (y.b.series || '').trim().toLowerCase() === k).sort((p, q) => bySeries(p.b, q.b)));
      return acc;
    }, []);
}

/* ---------------- rendering ---------------- */
function reindex() {
  const byBook = {}, cBy = {};
  for (const e of Object.values(S.entries)) (byBook[e.bookId] ||= []).push(e);
  for (const c of S.comments) (cBy[c.bookId] ||= []).push(c);
  IDX = { byBook, cBy, map: new Map(S.books.map((b) => [b.id, b])) };
}

// Replace an element's markup only when it actually changed (live updates arrive often).
function setHTML(el, html) {
  if (el._html === html) return false;
  el._html = html; el.innerHTML = html; return true;
}

function render() {
  // Keep what people are typing across live updates.
  const keep = {};
  document.querySelectorAll('#view [data-keep]').forEach((el) => { keep[el.id] = el.value; });
  const a = document.activeElement;
  const fid = a && a.id && a.hasAttribute('data-keep') ? a.id : null;
  const sel = fid && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
  const cardScroll = $('#card')?.dataset.id === S.open ? $('#card').scrollTop : 0;

  renderNav();
  renderBanner();
  const html = !S.ready && !S.authed ? '<p class="loading">Opening the reading room…</p>'
    : !S.authed ? vGate()
    : S.denied ? vDenied()
    : !S.ready ? '<p class="loading">Taking the books down from the shelves…</p>'
    : { shelves: vShelves, catalogue: vCatalogue, stats: vStats, reviews: vReviews, lent: vLent, tools: vTools }[S.view]() + '<p class="foot">' + esc(CONFIG.libraryName) + ' · ' + S.books.length + ' books catalogued</p>';
  if (!setHTML($('#view'), html)) return;

  for (const [id, val] of Object.entries(keep)) { const el = document.getElementById(id); if (el && el.value !== val) el.value = val; }
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); if (sel) try { el.setSelectionRange(...sel); } catch {} } }
  if (cardScroll && $('#card')) $('#card').scrollTop = cardScroll;
}

function renderNav() {
  const ok = S.authed && S.ready && !S.denied;
  const links = [['shelves', 'Bookcase'], ['catalogue', 'Catalogue'], ['stats', 'Challenges'], ['reviews', 'Family reviews'], ['lent', 'Lent out'], ['tools', 'Library tools']];
  setHTML($('#nav'), `<a class="mark" href="#shelves">${esc(CONFIG.libraryName)}</a>` + (ok
    ? `<div class="links">${links.map(([k, l]) => `<a href="#${k}" class="${S.view === k ? 'on' : ''}">${l}</a>`).join('')}</div>
       <div class="navr"><button class="ghost" data-act="add">Add a book</button><button class="mebtn" data-act="profile" aria-label="Your profile">${av(me())}<span>${esc(label(me()))}</span></button></div>`
    : ''));
}

function renderBanner() {
  const b = $('#banner');
  if (store?.mode !== 'demo' || !S.ready) { setHTML(b, ''); return; }
  setHTML(b, `<div class="banner">Demo mode: everything is saved in this browser only. Viewing as
    <select id="demowho" aria-label="Demo reader">${readers().map((r) => `<option value="${esc(r.id)}" ${r.id === me() ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
    · <button data-act="demoreset">Reset demo</button> · See the README to connect the family.</div>`);
}

/* ----- sign-in ----- */
function vGate() {
  return `<div class="gate"><div class="cart"><h1>${esc(CONFIG.libraryName)}</h1>${FLEUR}
    <p>${esc(CONFIG.tagline)} Sign in to see the family bookcase.</p>
    <button class="btn" data-act="signin">Sign in with Google</button></div></div>`;
}
function vDenied() {
  return `<div class="gate"><div class="cart"><h1>Not on the family list</h1>${FLEUR}
    <p>You’re signed in as ${esc(S.user?.email || 'an unknown account')}, which isn’t one of the library’s readers. Ask whoever set up the library to add this address to the rules, or sign in with another account.</p>
    <button class="btn" data-act="signout">Sign out</button></div></div>`;
}

/* ----- bookcase (home) ----- */
function vShelves() {
  const who = S.who && S.readers[S.who] ? S.who : me();
  const isMe = who === me();
  const name = label(who);
  const plaques = readers().map((r) => {
    const n = (k) => Object.values(S.entries).filter((e) => e.uid === r.id && e.status === k && IDX.map.has(e.bookId)).length;
    return `<button class="plaque ${r.id === who ? 'on' : ''}" data-act="who" data-id="${esc(r.id)}">${av(r.id)}<span>${r.id === me() ? 'My bookcase' : esc(poss(r.label))}<br><small>${n('reading')} reading · ${n('want')} waiting · ${n('read')} read</small></span></button>`;
  }).join('');
  const empty = !S.books.length;
  const head = `<section class="band tight"><div class="cart slim"><h1>${isMe ? 'My Bookcase' : esc(poss(name)) + ' Bookcase'}</h1>${FLEUR}
    <p>${empty ? 'The catalogue is empty. Start with the family book list, or add your own.' : isMe ? 'Choose what to read next from the ' + S.books.length + ' books already in the house.' : 'What ' + esc(name) + ' is reading, hoping to read, and has finished.'}</p>
    ${empty ? '<div class="plaques"><button class="btn" data-act="starter">Load the ' + STARTER.length + ' books from our book list</button><button class="ghost" data-act="add">Add a book</button></div>'
      : `<div class="plaques">${plaques}</div><div class="plaques">${layoutSwitch()}${isMe ? '<button class="btn" data-act="dip">What should I read?</button><button class="ghost" data-act="picker" data-v="want">Find a book in the house</button>' : ''}${missingStarter().length ? `<button class="ghost" data-act="starter">Import ${missingStarter().length} books from our book list</button>` : ''}</div>`}
  </div></section>`;
  const widths = { reading: 150, want: 128, read: 116 };
  dragOn = isMe && !empty;
  const tiers = SHELVES.map(([k, l]) => {
    const L = shelf(who, k);
    const sp = S.layout === 'spines';
    const items = L.map(({ b, e }) => (sp ? spine(b, k === 'reading' && b.pages ? `<i class="mark-r" style="--p:${Math.min(100, Math.round(((e.progress || 0) / b.pages) * 100))}%"></i>` : k === 'read' && e.rating ? `<i class="mark-s">${'★'.repeat(e.rating)}</i>` : '', dragAttr(b.id)) : stand(b, e, widths[k], k))).join('');
    const slot = isMe ? (sp ? `<button class="slot sps" data-act="picker" data-v="${k}" aria-label="Shelve a book on ${l}"><span>+</span></button>` : `<button class="slot" style="--w:${widths[k]}px" data-act="picker" data-v="${k}"><span>+</span>${k === 'reading' ? 'Start a book' : 'Shelve a book'}</button>`) : '';
    const none = !L.length ? `<p class="empty">${isMe ? { reading: 'Nothing open at the moment.', want: 'Pick the books you mean to get to.', read: 'Finished books gather here, with your stars.' }[k] : 'Nothing on this shelf yet.'}</p>` : '';
    return `<div class="tier ${sp ? 'sp' : ''}"${isMe ? ` data-drop="${k}"` : ''}><div class="row">${items}${slot}${none}</div><div class="plank"><span class="plate"><b>${l}</b><small>${L.length}</small></span></div></div>`;
  }).join('');
  return head + `<div class="wrap"><main><div class="case"><div class="cornice">${CREST}</div>${tiers}</div>${isMe && !empty ? '<p class="foot dndhint">Drag a book from one shelf to another to move it.</p>' + suggestions() : ''}</main>${aside()}</div>`;
}

function stand(b, e, w, k) {
  let extra = '';
  if (k === 'reading') {
    const pct = b.pages ? Math.min(100, Math.round(((e.progress || 0) / b.pages) * 100)) : 0;
    extra = b.pages ? `<span class="prog" role="img" aria-label="${pct}% read"><i style="width:${pct}%"></i></span><span class="cap">p. ${e.progress || 0} of ${b.pages}</span>` : `<span class="cap">${esc(b.author)}</span>`;
  } else if (k === 'read') extra = e.rating ? `<span class="cap st" aria-label="${e.rating} stars">${stars(e.rating)}</span>` : `<span class="cap">${esc(b.author)}</span>`;
  else extra = `<span class="cap">${b.pages ? b.pages + ' pages' : esc(b.author)}</span>`;
  return `<button class="stand ${S.open === b.id ? 'sel' : ''}" style="--w:${w}px" data-open="${esc(b.id)}" title="${esc(b.title)}"${dragAttr(b.id)}>${cover(b)}${extra}</button>`;
}

function suggestions() {
  const mine = new Set(Object.values(S.entries).filter((e) => e.uid === me() && e.status).map((e) => e.bookId));
  const L = S.books.filter((b) => !mine.has(b.id) && familyAvg(b.id) >= 4).sort((a, b) => familyAvg(b.id) - familyAvg(a.id)).slice(0, 10);
  if (!L.length) return '';
  return `<section class="band" style="padding-inline:0"><div class="rub" style="color:var(--gilt2)">Loved by the family, not yet on your shelves</div>
    <div class="grid">${L.map(gridCard).join('')}</div></section>`;
}

/* ----- catalogue ----- */
function filtered() {
  const q = S.q.trim().toLowerCase();
  const L = S.books.filter((b) => (S.genre === 'All' || (b.genres || []).includes(S.genre)) && (S.fmt === 'all' || b.formats?.[S.fmt]) && matches(b, q));
  const by = {
    added: (a, b) => (b.addedAt || 0) - (a.addedAt || 0),
    title: (a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title)),
    author: (a, b) => String(a.author).split(' ').pop().localeCompare(String(b.author).split(' ').pop()) || sortTitle(a.title).localeCompare(sortTitle(b.title)),
    rating: (a, b) => familyAvg(b.id) - familyAvg(a.id),
    pages: (a, b) => (a.pages || 1e9) - (b.pages || 1e9),
    series: (a, b) => String(a.series || '~').localeCompare(String(b.series || '~')) || (parseFloat(a.seriesNo) || 0) - (parseFloat(b.seriesNo) || 0),
  }[S.sort];
  return L.sort(by);
}
function gridCard(b, note = '') {
  const e = ent(me(), b.id);
  const avg = familyAvg(b.id);
  const fm = Object.keys(FMT).filter((f) => b.formats?.[f]).map((f) => `<span class="fmt">${FMT[f]}</span>`).join('');
  return `<button class="bk ${S.open === b.id ? 'sel' : ''}" data-open="${esc(b.id)}">${e?.status ? `<span class="ribbon">${SHELF_NAME[e.status]}</span>` : ''}${cover(b)}
    <span class="tt">${esc(b.title)}</span><span class="au">${esc(b.author)}</span>
    <span class="meta">${note ? `<span class="fmt">${esc(note)}</span>` : ''}${b.pages ? `<span>${b.pages} pp</span>` : ''}${fm}${avg ? `<span>★ ${avg.toFixed(1)}</span>` : ''}</span></button>`;
}
function bundleCard(name, bs) {
  const read = bs.filter((b) => ent(me(), b.id)?.status === 'read').length;
  return `<button class="bk bundle" data-act="series" data-v="${esc(name)}"><span class="stack">${bs.slice(0, 3).map((b, i) => `<span class="sl" style="--i:${i}">${cover(b)}</span>`).join('')}</span>
    <span class="tt">${esc(name)}</span><span class="au">${esc(bs[0].author)}</span>
    <span class="meta"><span class="fmt">${bs.length} books</span>${read ? `<span>${read} read</span>` : ''}</span></button>`;
}
function vCatalogue() {
  const L = filtered();
  const counts = {};
  for (const b of S.books) for (const g of b.genres || []) counts[g] = (counts[g] || 0) + 1;
  const gs = [...GENRES.filter((g) => counts[g]), ...Object.keys(counts).filter((g) => !GENRES.includes(g)).sort()];
  const tabs = ['All', ...gs].map((g) => `<button class="${S.genre === g ? 'on' : ''}" data-act="genre" data-v="${esc(g)}">${esc(g)}<small>${g === 'All' ? S.books.length : counts[g]}</small></button>`).join('');
  const fm = [['all', 'All formats'], ...Object.entries(FMT)].map(([k, l]) => `<button class="pill ${S.fmt === k ? 'on' : ''}" data-act="fmt" data-v="${k}">${l}</button>`).join('');
  const sorts = [['added', 'Recently added'], ['title', 'Title'], ['author', 'Author surname'], ['series', 'Series order'], ['rating', 'Family rating'], ['pages', 'Shortest first']];
  const head = `<section class="band"><div class="cart"><h1>The Catalogue</h1>${FLEUR}<p>${S.books.length} books across print, ebook and audio.</p>
    <form class="search" data-form="search" role="search"><input id="q" data-keep type="search" placeholder="Title, author, series, or #tag" value="${esc(S.q)}" aria-label="Search the catalogue" autocomplete="off"><button class="btn">Search</button></form></div></section>`;
  let body;
  if (S.series) {
    const key = S.series.toLowerCase();
    const bs = S.books.filter((b) => (b.series || '').trim().toLowerCase() === key).sort(bySeries);
    const read = bs.filter((b) => ent(me(), b.id)?.status === 'read').length;
    const pages = bs.reduce((a, b) => a + (b.pages || 0), 0);
    body = `<div class="serhead"><button class="ghost" data-act="unseries">← All books</button><div><h2>${esc(S.series)}</h2><p>${bs.length} books${bs[0] ? ' by ' + esc(bs[0].author) : ''}${pages ? ' · ' + pages.toLocaleString() + ' pages in all' : ''} · you’ve read ${read} of ${bs.length}</p></div>${layoutSwitch()}</div>
      ${S.layout === 'spines' ? `<div class="spines">${bs.map((b) => `<span class="cell">${spine(b)}</span>`).join('')}</div>`
        : `<div class="grid">${bs.map((b) => gridCard(b, b.seriesNo ? 'Book ' + b.seriesNo : '')).join('')}</div>`}`;
  } else {
    // With no search, each series collapses into one bundle (covers) or stands together (spines).
    const bundle = !S.q.trim();
    const items = [];
    if (bundle) {
      const seen = new Set();
      for (const b of L) {
        const k = (b.series || '').trim().toLowerCase();
        const mates = k ? L.filter((x) => (x.series || '').trim().toLowerCase() === k) : [];
        if (mates.length < 2) { items.push(b); continue; }
        if (seen.has(k)) continue;
        seen.add(k);
        items.push({ name: b.series.trim(), books: mates.sort(bySeries) });
      }
    } else items.push(...L);
    const shown = items.slice(0, S.limit);
    const flat = (it) => (it.books ? it.books : [it]);
    body = `<div class="tabs" role="tablist" aria-label="Genres">${tabs}</div>
    <div class="bar"><span>${L.length === S.books.length ? 'All ' + L.length + ' books' : L.length + ' of ' + S.books.length + ' books'}</span>
      <span class="r">${layoutSwitch()}${fm}<select id="sort" aria-label="Sort">${sorts.map(([k, l]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></span></div>
    ${!L.length ? '<p class="nores">No books match. Try fewer words, another genre, or <button class="link" data-act="add">add the book</button>.</p>'
      : S.layout === 'spines' ? `<div class="spines">${shown.flatMap(flat).map((b) => `<span class="cell">${spine(b)}</span>`).join('')}</div>`
      : `<div class="grid">${shown.map((it) => (it.books ? bundleCard(it.name, it.books) : gridCard(it))).join('')}</div>`}
    ${items.length > S.limit ? `<button class="ghost more" data-act="more">Show ${Math.min(120, items.length - S.limit)} more</button>` : ''}`;
  }
  return head + `<div class="wrap"><main>${body}</main>${aside()}</div>`;
}

/* ----- the catalogue card ----- */
function aside() {
  const b = S.open && book(S.open);
  if (!b) return `<aside class="card idle" id="card">${idleCard()}</aside>`;
  return `<aside class="card open" id="card" data-id="${esc(b.id)}" aria-label="Book details">${bookCard(b)}</aside>`;
}
function idleCard() {
  const reading = Object.values(S.entries).filter((e) => e.status === 'reading' && IDX.map.has(e.bookId)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6);
  const recent = [...S.books].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)).slice(0, 5);
  const mini = (b, sub) => `<button class="mini" data-open="${esc(b.id)}">${cover(b, 'S')}<span><b>${esc(b.title)}</b><small>${sub}</small></span></button>`;
  return `<div class="idle"><h2>The family is reading</h2>${reading.length ? reading.map((e) => mini(book(e.bookId), esc(label(e.uid)) + (book(e.bookId).pages && e.progress ? ' · p. ' + e.progress + ' of ' + book(e.bookId).pages : ''))).join('') : '<p>No one has a book open yet.</p>'}
    <div class="rub">Newly catalogued</div>${recent.map((b) => mini(b, esc(b.author) + ' · ' + ago(b.addedAt))).join('')}
    <p style="margin-top:14px;font-style:italic">Choose any book to see its catalogue card.</p></div>`;
}
function bookCard(b) {
  const e = ent(me(), b.id) || {};
  const id = b.id;
  const fam = (IDX.byBook[id] || []).filter((x) => S.readers[x.uid] && (x.status || x.rating || x.review)).sort((a, z) => (z.reviewedAt || z.updatedAt || 0) - (a.reviewedAt || a.updatedAt || 0));
  const avg = familyAvg(id);
  const cms = (IDX.cBy[id] || []).sort((a, z) => (a.at || 0) - (z.at || 0));
  const rows = [
    ['Pages', b.pages || ''], ['Published', b.year || ''],
    ['Genre', (b.genres || []).join(', ')], ['Copies', (b.copies || 1) > 1 ? b.copies : ''], ['Kept', b.location || ''], ['ISBN', b.isbn || ''],
  ].filter(([, v]) => v);
  const ser = b.series ? `<dt>Series</dt><dd><button class="link" data-act="series" data-v="${esc(b.series.trim())}">${esc(b.series)}${b.seriesNo ? ', ' + (/^\d/.test(b.seriesNo) ? 'no. ' : '') + esc(b.seriesNo) : ''}</button></dd>` : '';
  const syn = b.synopsis
    ? `<div class="syn ${S.synFull ? '' : 'clip'}">${esc(b.synopsis)}</div>${b.synopsis.length > 380 ? `<button class="link" data-act="syn">${S.synFull ? 'Show less' : 'Read the whole synopsis'}</button>` : ''}`
    : !b.enrichedAt ? '<p class="syn"><i>Looking up the synopsis…</i></p>'
    : '<p class="syn"><i>No synopsis found.</i> <button class="link" data-act="edit">Write one</button> or <button class="link" data-act="refetch">search again</button></p>';
  return `<button class="x" data-act="close" aria-label="Close">×</button>
  <div class="top">${cover(b, 'L')}<div><h2>${esc(b.title)}</h2><div class="by">${esc(b.author)}</div>
    ${avg ? `<div class="rs" style="color:var(--rubric);margin-top:6px">${stars(Math.round(avg))} <small style="color:#7d6c55">${avg.toFixed(1)} from the family</small></div>` : ''}
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}${ser}</dl></div></div>
  <div class="fmts">${Object.entries(FMT).map(([k, l]) => `<span class="${b.formats?.[k] ? 'on' : ''}">${l}</span>`).join('')}</div>
  ${b.lentTo ? `<div class="lent">Lent to ${esc(b.lentTo)}</div>` : ''}
  <div class="rub">Synopsis</div>${syn}
  <div class="rub">My shelf</div>
  <div class="shb" role="group" aria-label="My shelf">${SHELVES.map(([k, , full]) => `<button class="${e.status === k ? 'on' : ''}" data-act="status" data-v="${k}" aria-pressed="${e.status === k}">${full}</button>`).join('')}</div>
  ${e.status === 'reading' ? `<form class="pg" data-form="progress"><label for="pg-${esc(id)}">On page</label><input id="pg-${esc(id)}" data-keep type="number" min="0" ${b.pages ? `max="${b.pages}"` : ''} value="${e.progress || ''}" inputmode="numeric"> <span>of ${b.pages || '?'}</span><button class="favb">Update</button></form>` : ''}
  <div class="mine"><span class="stars" role="group" aria-label="My rating">${[1, 2, 3, 4, 5].map((n) => `<button class="${(e.rating || 0) >= n ? 'on' : ''}" data-act="rate" data-v="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</span>
    <button class="favb ${e.fav ? 'on' : ''}" data-act="fav" aria-pressed="${!!e.fav}">${e.fav ? '♥ A favourite' : '♡ Favourite'}</button></div>
  <form data-form="review" style="margin-top:10px"><label class="sr" for="rv-${esc(id)}">My review</label><textarea id="rv-${esc(id)}" data-keep rows="3" placeholder="My review, for the family to read">${esc(e.review || '')}</textarea><button class="btn">${e.review ? 'Update review' : 'Save review'}</button></form>
  <div class="rub">Family shelves &amp; reviews</div>
  ${fam.length ? fam.map((x) => `<div class="rev">${av(x.uid, 'sm')}<div><span class="who">${x.uid === me() ? 'You' : esc(label(x.uid))}</span> ${x.rating ? `<span class="rs">${stars(x.rating)}</span>` : ''} <small>· ${x.status ? SHELF_NAME[x.status] : 'not shelved'}${x.reviewedAt ? ' · ' + ago(x.reviewedAt) : ''}</small>${x.review ? `<div>${esc(x.review)}</div>` : ''}</div></div>`).join('') : '<p><i>No one has shelved or reviewed this yet.</i></p>'}
  <div class="rub">Comments</div>
  ${cms.map((c) => `<div class="rev">${av(c.uid, 'sm')}<div><span class="who">${c.uid === me() ? 'You' : esc(label(c.uid))}</span> <small>· ${ago(c.at)}</small>${c.uid === me() ? ` <button class="del" data-act="delcm" data-id="${esc(c.id)}">delete</button>` : ''}<div>${esc(c.text)}</div></div></div>`).join('')}
  <form class="cmf" data-form="comment"><label class="sr" for="cm-${esc(id)}">Add a comment</label><input id="cm-${esc(id)}" data-keep maxlength="2000" placeholder="Leave a note for the family" autocomplete="off"><button class="btn">Post</button></form>
  <div class="rub">Tags</div>
  <div>${(b.tags || []).map((t) => `<span class="tag">#${esc(t)}<button data-act="untag" data-v="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('')}
    <form class="tagf" data-form="tag" style="display:inline"><label class="sr" for="tg-${esc(id)}">Add a tag</label><input id="tg-${esc(id)}" data-keep placeholder="+ add tag" maxlength="40" autocomplete="off"></form></div>
  <div class="acts"><button data-act="edit">Edit details</button><button data-act="refetch">Refresh cover &amp; synopsis</button><button class="danger" data-act="delbook">Remove from catalogue</button></div>`;
}

/* ----- reviews & lent ----- */
function vReviews() {
  const items = [
    ...Object.values(S.entries).filter((e) => e.review && IDX.map.has(e.bookId)).map((e) => ({ t: e.reviewedAt || e.updatedAt || 0, e })),
    ...S.comments.filter((c) => IDX.map.has(c.bookId)).map((c) => ({ t: c.at || 0, c })),
  ].sort((a, b) => b.t - a.t).slice(0, 100);
  const fi = (x) => {
    const b = book(x.e ? x.e.bookId : x.c.bookId);
    const uid = x.e ? x.e.uid : x.c.uid;
    return `<button class="fi" data-open="${esc(b.id)}">${cover(b, 'S')}<span><h3>${esc(b.title)}</h3><small>${av(uid, 'sm')} ${esc(label(uid))} ${x.e ? 'reviewed' : 'commented'} · ${ago(x.t)}</small>
      ${x.e?.rating ? `<div class="rs">${stars(x.e.rating)}</div>` : ''}<p>${esc(x.e ? x.e.review : x.c.text)}</p></span></button>`;
  };
  return `<section class="band"><div class="cart"><h1>Family Reviews</h1>${FLEUR}<p>Every review and comment, newest first.</p></div></section>
    <div class="wrap"><main class="feed">${items.length ? items.map(fi).join('') : '<p class="nores">No reviews yet. Open any book and write the first.</p>'}</main>${aside()}</div>`;
}
function vLent() {
  const L = S.books.filter((b) => b.lentTo).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return `<section class="band"><div class="cart"><h1>Lent Out</h1>${FLEUR}<p>Books that are away from the house, and who has them.</p></div></section>
    <div class="wrap"><main class="feed">${L.length ? L.map((b) => `<button class="fi" data-open="${esc(b.id)}">${cover(b, 'S')}<span><h3>${esc(b.title)}</h3><small>${esc(b.author)}</small><p>With ${esc(b.lentTo)}${b.updatedAt ? ' · since about ' + ago(b.updatedAt) : ''}</p></span></button>`).join('') : '<p class="nores">Every book is at home. Use “Edit details” on a book to note who has borrowed it.</p>'}</main>${aside()}</div>`;
}

/* ----- tools ----- */
function vTools() {
  const missing = S.books.filter((b) => !b.synopsis || !(b.coverId || b.coverUrl) || !b.pages).length;
  return `<section class="band"><div class="cart"><h1>Library Tools</h1>${FLEUR}<p>Add new arrivals, fill in missing details and keep a backup.</p></div></section>
  <div class="wrap full"><div class="tools">
    <div class="panel"><h2>Add a book</h2><p>Search Open Library by title, author or ISBN and the cover, page count and synopsis come with it.</p><button class="btn" data-act="add">Add a book</button></div>
    <div class="panel"><h2>Scan barcodes</h2><p>On a phone, point the camera at the barcode on the back of each book. Every scan is looked up and can be added in one go.</p><button class="btn" data-act="scan">Start scanning</button></div>
    <div class="panel"><h2>Add many at once</h2><p>One book per line: <code>Title | Author | Genre | print, ebook, audio</code>. Only the title is required. Covers and synopses are looked up afterwards.</p>
      <form data-form="bulk"><label class="sr" for="bulk">Books to add</label><textarea id="bulk" data-keep rows="7" placeholder="The Name of the Wind | Patrick Rothfuss | Fantasy | print, audio&#10;Sapiens | Yuval Noah Harari | History"></textarea><div class="r"><button class="btn">Add these books</button></div></form></div>
    <div class="panel"><h2>Covers, pages &amp; synopses</h2><p>${missing ? missing + ' books are missing a cover, page count or synopsis.' : 'Every book has its cover, page count and synopsis.'} New books are looked up automatically.</p>
      <div class="r"><button class="ghost" data-act="enrichall" ${missing ? '' : 'disabled'}>Look them up now</button><span id="enrichst" class="warn"></span></div></div>
    <div class="panel"><h2>Back up the catalogue</h2><p>Download every book, with each reader’s shelf and rating, as a spreadsheet file.</p><button class="ghost" data-act="csv">Download CSV</button></div>
    ${missingStarter().length ? `<div class="panel"><h2>Family book list</h2><p>${missingStarter().length} books from the family book list aren’t in the catalogue yet. Books already here are skipped.</p><button class="ghost" data-act="starter">Import them</button></div>` : ''}
    <div class="panel"><h2>Readers</h2><p>${readers().map((r) => esc(r.label)).join(', ') || 'No readers yet'}. ${store.mode === 'demo' ? 'This is demo mode, so data stays in this browser. Follow the README to connect Firebase so the family can sign in.' : 'Each reader signs in with their own Google account and can only change their own shelves, reviews and comments.'}</p>
      <div class="r"><button class="ghost" data-act="profile">Edit my name &amp; colour</button>${store.mode === 'firebase' ? '<button class="ghost" data-act="signout">Sign out</button>' : '<button class="ghost" data-act="demoreset">Reset demo</button>'}</div></div>
  </div></div>`;
}

/* ---------------- modals ---------------- */
function openModal(kind, html) {
  modalKind = kind;
  $('#mbox').innerHTML = html;
  $('#modal').hidden = false;
  const f = $('#mbox').querySelector('[autofocus]') || $('#mbox').querySelector('input,textarea'); if (f) f.focus();
}
function closeModal() { if (modalKind === 'profile-first') return; stopScan(); clearTimeout(LD.timer); $('#modal').hidden = true; $('#mbox').innerHTML = ''; modalKind = ''; }

let PK = { status: 'want', q: '' };
function picker(status) {
  PK = { status, q: '' };
  openModal('picker', `<h2>Shelve a book</h2><p class="sub">From the ${S.books.length} books already in the house. Choose a shelf for each.</p>
    <div class="f"><label class="sr" for="pkq">Search</label><input id="pkq" type="search" placeholder="Search title, author, series or #tag" autocomplete="off"></div>
    <div class="lkres" id="pkres">${pickerList()}</div><div class="mact"><button class="ghost" data-act="mclose">Done</button></div>`);
}
function pickerList() {
  const q = PK.q.trim().toLowerCase();
  const order = { '': 0, want: 1, reading: 2, read: 3 };
  const L = S.books.filter((b) => matches(b, q)).sort((a, b) =>
    (q ? 0 : order[ent(me(), a.id)?.status || ''] - order[ent(me(), b.id)?.status || '']) ||
    (PK.status === 'want' && !q ? familyAvg(b.id) - familyAvg(a.id) : 0) || sortTitle(a.title).localeCompare(sortTitle(b.title))).slice(0, 40);
  if (!L.length) return `<p class="nores">Nothing in the catalogue matches. <button class="link" data-act="add">Add it as a new book</button></p>`;
  return L.map((b) => {
    const st = ent(me(), b.id)?.status || '';
    const fam = (IDX.byBook[b.id] || []).filter((e) => e.uid !== me() && e.status === 'read' && S.readers[e.uid]).map((e) => esc(label(e.uid)) + (e.rating ? ' ' + '★'.repeat(e.rating) : '')).join(', ');
    return `<div class="hit">${cover(b, 'S')}<div><b>${esc(b.title)}</b><small>${esc(b.author)}${b.pages ? ' · ' + b.pages + ' pages' : ''}${fam ? ' · read by ' + fam : ''}</small></div>
      <div class="acts2">${SHELVES.map(([k, l]) => `<button class="${st === k ? 'on' : ''}" data-act="pkset" data-id="${esc(b.id)}" data-v="${k}" aria-pressed="${st === k}">${l}</button>`).join('')}</div></div>`;
  }).join('');
}

let LK = [];
function bookForm(b = {}) {
  const isNew = !b.id;
  const g = new Set(b.genres || []);
  const extra = (b.genres || []).filter((x) => !GENRES.includes(x)).join(', ');
  openModal('book', `<h2>${isNew ? 'Add a book' : 'Edit details'}</h2><p class="sub">${isNew ? 'Look it up first to bring in the cover, page count and synopsis.' : esc(b.title)}</p>
  <form class="f" data-form="book" data-id="${esc(b.id || '')}">
    <div><div class="lk"><label class="sr" for="lkq">Look up</label><input id="lkq" placeholder="Title and author, or ISBN" value="${esc(b.title || '')}"><button type="button" class="btn" data-act="lookup">Look up</button><button type="button" class="ghost" data-act="scan" title="Scan the barcode with your camera">Scan</button></div><div class="lkres" id="lkres"></div></div>
    <label>Title<input name="title" required maxlength="280" value="${esc(b.title || '')}"></label>
    <label>Author<input name="author" maxlength="200" value="${esc(b.author || '')}"></label>
    <div class="two"><label>Series<input name="series" value="${esc(b.series || '')}"></label><label>Number<input name="seriesNo" value="${esc(b.seriesNo || '')}"></label></div>
    <fieldset><legend>We have it as</legend><div class="chk">${Object.entries(FMT).map(([k, l]) => `<label><input type="checkbox" name="fmt_${k}" ${(isNew && k === 'print') || b.formats?.[k] ? 'checked' : ''}>${l}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Genres</legend><div class="chk">${GENRES.map((x) => `<label><input type="checkbox" name="genre" value="${esc(x)}" ${g.has(x) ? 'checked' : ''}>${esc(x)}</label>`).join('')}</div>
      <input name="genresExtra" placeholder="Other genres, separated by commas" value="${esc(extra)}" style="margin-top:8px"></fieldset>
    <label>Synopsis<textarea name="synopsis" rows="5">${esc(b.synopsis || '')}</textarea></label>
    <div class="three"><label>Pages<input name="pages" inputmode="numeric" value="${esc(b.pages || '')}"></label><label>First published<input name="year" inputmode="numeric" value="${esc(b.year || '')}"></label><label>Copies<input name="copies" inputmode="numeric" value="${esc(b.copies || 1)}"></label></div>
    <label>ISBN<input name="isbn" value="${esc(b.isbn || '')}"></label>
    <label>Tags<input name="tags" placeholder="signed, school reading, gift from Nani" value="${esc((b.tags || []).join(', '))}"></label>
    <div class="two"><label>Where it’s kept<input name="location" placeholder="Study bookcase, shelf 2 · Dad’s Kindle" value="${esc(b.location || '')}"></label><label>Lent to<input name="lentTo" placeholder="At home" value="${esc(b.lentTo || '')}"></label></div>
    <label>Cover image link (optional, https)<input name="coverUrl" value="${esc(b.coverUrl || '')}"></label>
    <input type="hidden" name="olKey" value="${esc(b.olKey || '')}"><input type="hidden" name="coverId" value="${esc(b.coverId || '')}">
    <p class="warn" id="bfwarn"></p>
    <div class="mact"><button type="button" class="ghost" data-act="mclose">Cancel</button><button class="btn">${isNew ? 'Add to catalogue' : 'Save changes'}</button></div>
  </form>`);
}
function profileModal(first) {
  const r = S.readers[me()] || {};
  const used = new Set(readers().filter((x) => x.id !== me()).map((x) => x.colour));
  const cur = r.colour || COLOURS.find((c) => !used.has(c)) || COLOURS[0];
  const guess = r.label || (S.user?.name || '').split(' ')[0] || '';
  openModal(first ? 'profile-first' : 'profile', `<h2>${first ? 'Welcome to the reading room' : 'Your name & colour'}</h2>
    <p class="sub">${first ? 'Choose how the family will see you on shelves and reviews.' : 'Shown beside your shelves, reviews and comments.'}</p>
    <form class="f" data-form="profile"><label>Display name<input name="label" required maxlength="24" value="${esc(guess)}"></label>
      <div class="quick">${['Dad', 'Mum', 'Sister', 'Brother'].map((n) => `<button type="button" class="pill" data-act="pickname" data-v="${n}">${n}</button>`).join('')}</div>
      <fieldset><legend>Colour</legend><div class="swatches">${COLOURS.map((c) => `<label style="--c:${c}" title="${c}"><input type="radio" name="colour" value="${c}" ${c === cur ? 'checked' : ''}><span class="sr">${c}</span></label>`).join('')}</div></fieldset>
      <div class="mact">${first ? '' : '<button type="button" class="ghost" data-act="mclose">Cancel</button>'}<button class="btn">Save</button></div></form>`);
}
function confirmModal(text, yes, onYes) {
  confirmModal.cb = onYes;
  openModal('confirm', `<h2>Are you sure?</h2><p class="sub">${text}</p><div class="mact"><button class="ghost" data-act="mclose">Keep it</button><button class="btn" data-act="confirm">${yes}</button></div>`);
}

/* ---------------- lucky dip ---------------- */
let LD = { genre: '', len: 'any', pick: null, timer: 0 };
const LENS = [['any', 'Any length'], ['short', 'Under 300 pages'], ['mid', '300–500 pages'], ['long', 'Over 500 pages']];
function dipPool() {
  return S.books.filter((b) => {
    const st = ent(me(), b.id)?.status;
    if (st === 'read' || st === 'reading') return false;
    if (LD.genre && !(b.genres || []).includes(LD.genre)) return false;
    const p = b.pages || 0;
    if (LD.len === 'short' && !(p && p < 300)) return false;
    if (LD.len === 'mid' && !(p >= 300 && p <= 500)) return false;
    if (LD.len === 'long' && !(p > 500)) return false;
    return true;
  });
}
function luckyDip() {
  const gs = GENRES.filter((g) => S.books.some((b) => (b.genres || []).includes(g)));
  openModal('dip', `<h2>What should I read?</h2><p class="sub">A book you haven’t read yet, pulled at random from the shelves.</p>
    <div class="dipf"><label class="sr" for="dipg">Genre</label><select id="dipg"><option value="">Any genre</option>${gs.map((g) => `<option ${LD.genre === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <span class="chk">${LENS.map(([k, l]) => `<button type="button" class="pill ${LD.len === k ? 'on' : ''}" data-act="diplen" data-v="${k}">${l}</button>`).join('')}</span></div>
    <div id="dipstage" class="dipstage" aria-live="polite"></div>
    <div class="mact"><button class="ghost" data-act="mclose">Close</button><button class="btn" data-act="dipgo">Pick again</button></div>`);
  dipSpin();
}
function dipSpin() {
  const stage = $('#dipstage'); if (!stage) return;
  clearTimeout(LD.timer);
  const pool = dipPool();
  if (!pool.length) { stage.innerHTML = '<p class="nores">No unread books match. Try another genre or length.</p>'; return; }
  const pick = pool[Math.floor(Math.random() * pool.length)];
  LD.pick = pick.id;
  const others = pool.filter((b) => b !== pick).sort(() => Math.random() - 0.5).slice(0, 10);
  const row = [...others.slice(0, 5), pick, ...others.slice(5)];
  const at = row.indexOf(pick);
  stage.innerHTML = `<div class="diprow">${row.map((b) => spine(b).replace('data-open=', 'data-x=')).join('')}</div>`;
  const sp = [...stage.querySelectorAll('.spine')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0, steps = reduce ? 0 : 16 + at, delay = 60;
  const tick = () => {
    sp.forEach((s) => s.classList.remove('lit'));
    if (steps <= 0) {
      sp[at].classList.add('pulled');
      LD.timer = setTimeout(() => dipShow(pick), reduce ? 0 : 650);
      return;
    }
    sp[i % sp.length].classList.add('lit');
    i++; steps--; delay *= 1.09;
    LD.timer = setTimeout(tick, delay);
  };
  tick();
}
function dipShow(b) {
  const stage = $('#dipstage'); if (!stage) return;
  const fam = (IDX.byBook[b.id] || []).filter((e) => e.uid !== me() && e.rating && S.readers[e.uid]).map((e) => `${esc(label(e.uid))} ${'★'.repeat(e.rating)}`).join(' · ');
  stage.innerHTML = `<div class="dipres">${cover(b, 'L')}<div><h3>${esc(b.title)}</h3><p class="by">${esc(b.author)}${b.pages ? ' · ' + b.pages + ' pages' : ''}${b.series ? ' · ' + esc(b.series) + (b.seriesNo ? ' ' + esc(b.seriesNo) : '') : ''}</p>
    ${fam ? `<p class="fam">${fam}</p>` : ''}${b.synopsis ? `<p class="syn clip">${esc(b.synopsis)}</p>` : ''}
    <div class="r"><button class="btn" data-act="dipset" data-v="reading">Start reading</button><button class="ghost" data-act="dipset" data-v="want">Put on Want to Read</button><button class="link" data-act="dipopen">Open its card</button></div></div></div>`;
}

/* ---------------- challenges & stats ---------------- */
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function streakNow(days) {
  const set = new Set(days || []); const d = new Date(); let n = 0;
  if (!set.has(dayKey(d))) { d.setDate(d.getDate() - 1); if (!set.has(dayKey(d))) return 0; }
  while (set.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function streakBest(days) {
  const L = [...new Set(days || [])].sort(); let best = 0, run1 = 0, prev = null;
  for (const k of L) {
    const t = new Date(k + 'T12:00:00').getTime();
    run1 = prev && Math.round((t - prev) / 86400000) === 1 ? run1 + 1 : 1;
    best = Math.max(best, run1); prev = t;
  }
  return best;
}
function touchDay() {
  const r = S.readers[me()]; if (!r) return;
  const k = dayKey(new Date()); const days = r.days || [];
  if (!days.includes(k)) run(store.saveProfile({ days: [...days, k].slice(-400) }));
}
function ring(n, goal) {
  const r = 52, c = 2 * Math.PI * r, p = goal ? Math.min(1, n / goal) : 0;
  return `<svg class="ring" viewBox="0 0 120 120" role="img" aria-label="${n} ${goal ? 'of ' + goal + ' ' : ''}books"><circle cx="60" cy="60" r="${r}" class="rbg"/><circle cx="60" cy="60" r="${r}" class="rfg" stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/><text x="60" y="62" class="rn">${n}</text><text x="60" y="82" class="rg">${goal ? 'of ' + goal : 'books'}</text></svg>`;
}
function vStats() {
  const now = new Date(); const year = S.year || now.getFullYear();
  const dayOfYear = year === now.getFullYear() ? Math.ceil((now - new Date(year, 0, 1)) / 86400000) : 365;
  const done = (uid) => Object.values(S.entries).filter((e) => e.uid === uid && e.status === 'read' && IDX.map.has(e.bookId) && e.finishedAt && new Date(e.finishedAt).getFullYear() === year).sort((a, b) => b.finishedAt - a.finishedAt);
  const rs = readers().sort((a, b) => (b.id === me()) - (a.id === me()));
  const fam = rs.map((r) => done(r.id)).flat();
  const famPages = fam.reduce((a, e) => a + (book(e.bookId).pages || 0), 0);
  const panel = (r) => {
    const D = done(r.id);
    const goal = +(r.goals?.[year] || 0);
    const pages = D.reduce((a, e) => a + (book(e.bookId).pages || 0), 0);
    const reading = Object.values(S.entries).filter((e) => e.uid === r.id && e.status === 'reading' && IDX.map.has(e.bookId));
    const allRead = Object.values(S.entries).filter((e) => e.uid === r.id && e.status === 'read' && IDX.map.has(e.bookId));
    const rated = allRead.filter((e) => e.rating);
    const gc = {}; for (const e of allRead) for (const g of book(e.bookId).genres || []) gc[g] = (gc[g] || 0) + 1;
    const top = Object.entries(gc).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const max = top[0]?.[1] || 1;
    const longest = allRead.map((e) => book(e.bookId)).sort((a, b) => (b.pages || 0) - (a.pages || 0))[0];
    const pace = goal ? Math.round((goal * dayOfYear) / 365) : 0;
    const paceTxt = !goal ? '' : D.length >= goal ? 'Goal reached!' : D.length >= pace ? 'On track' : `${pace - D.length} behind pace`;
    const isMe = r.id === me();
    return `<div class="spanel" style="--rc:${safeCol(r.colour)}"><header>${av(r.id)}<h2>${isMe ? 'You' : esc(r.label)}</h2>${paceTxt ? `<span class="pace">${paceTxt}</span>` : ''}</header>
      <div class="sgrid">${ring(D.length, goal)}<dl>
        <dt>Pages finished</dt><dd>${pages.toLocaleString()}</dd>
        <dt>Reading now</dt><dd>${reading.length}</dd>
        <dt>Streak</dt><dd>${streakNow(r.days)} day${streakNow(r.days) === 1 ? '' : 's'} <small>(best ${streakBest(r.days)})</small></dd>
        <dt>Average stars</dt><dd>${rated.length ? (rated.reduce((a, e) => a + e.rating, 0) / rated.length).toFixed(1) : '–'}</dd>
        ${longest ? `<dt>Longest read</dt><dd>${esc(longest.title)}${longest.pages ? ' <small>(' + longest.pages + ' pp)</small>' : ''}</dd>` : ''}
      </dl></div>
      ${isMe && year >= now.getFullYear() ? `<form class="goalf" data-form="goal"><label for="goal-in">My goal for ${year}</label><input id="goal-in" data-keep type="number" min="1" max="999" inputmode="numeric" value="${goal || ''}" placeholder="24"><span>books</span><button class="ghost">Set goal</button></form>` : ''}
      ${top.length ? `<div class="rub">Favourite genres</div>${top.map(([g, n]) => `<div class="gbar"><span>${esc(g)}</span><i style="width:${Math.round((n / max) * 100)}%"></i><b>${n}</b></div>`).join('')}` : ''}
      <div class="rub">Finished in ${year}</div>${D.length ? `<div class="fin">${D.slice(0, 18).map((e) => `<button class="mini2" data-open="${esc(e.bookId)}" title="${esc(book(e.bookId).title)}">${cover(book(e.bookId), 'S')}</button>`).join('')}</div>` : '<p class="empty">Nothing finished yet this year.</p>'}
    </div>`;
  };
  return `<section class="band tight"><div class="cart slim"><h1>Reading Challenges</h1>${FLEUR}
    <div class="plaques"><button class="ghost" data-act="year" data-v="-1" aria-label="Previous year">‹</button><b class="yr">${year}</b><button class="ghost" data-act="year" data-v="1" aria-label="Next year" ${year >= now.getFullYear() ? 'disabled' : ''}>›</button></div>
    <div class="famstat"><div><b>${fam.length}</b>books finished by the family</div><div><b>${famPages.toLocaleString()}</b>pages</div><div><b>${Object.values(S.entries).filter((e) => e.status === 'reading').length}</b>books open right now</div></div></div></section>
    <div class="wrap"><main><div class="stats">${rs.map(panel).join('')}</div><p class="foot">Streaks count the days you update a page number, start a book or finish one.</p></main>${aside()}</div>`;
}

/* ---------------- drag between shelves ---------------- */
let dragOn = false, dragId = null, dragPending = false;
const dragAttr = (id) => (dragOn ? ` draggable="true" data-drag="${esc(id)}"` : '');
document.addEventListener('dragstart', (ev) => {
  const d = ev.target.closest?.('[data-drag]'); if (!d) return;
  dragId = d.dataset.drag;
  ev.dataTransfer.effectAllowed = 'move';
  try { ev.dataTransfer.setData('text/plain', dragId); } catch {}
  d.classList.add('dragging');
  document.body.classList.add('dnd');
});
const endDrag = () => {
  dragId = null; document.body.classList.remove('dnd');
  document.querySelectorAll('.dragging,.over').forEach((x) => x.classList.remove('dragging', 'over'));
  if (dragPending) { dragPending = false; render(); }
};
document.addEventListener('dragend', endDrag);
document.addEventListener('dragover', (ev) => {
  const z = ev.target.closest?.('[data-drop]'); if (!z || !dragId) return;
  ev.preventDefault(); ev.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.over').forEach((x) => x !== z && x.classList.remove('over'));
  z.classList.add('over');
});
document.addEventListener('dragleave', (ev) => { const z = ev.target.closest?.('[data-drop]'); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('over'); });
document.addEventListener('drop', (ev) => {
  const z = ev.target.closest?.('[data-drop]'); if (!z || !dragId) return;
  ev.preventDefault();
  const id = dragId, st = z.dataset.drop, cur = ent(me(), id)?.status || '';
  endDrag();
  if (cur === st) return;
  setEntry(id, { status: st });
  toast(st ? `Moved to ${SHELF_NAME[st]}.` : 'Taken off your shelves.');
});

/* ---------------- barcode scanning ---------------- */
const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
let scanStop = null;
const isbnOf = (code) => { const c = String(code).replace(/[^0-9Xx]/g, ''); return /^97[89]\d{10}$/.test(c) || /^\d{9}[\dXx]$/.test(c) ? c : ''; };
function loadScript(src) {
  return new Promise((ok, no) => { if (window.ZXing) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Scanner library failed to load')); document.head.appendChild(s); });
}
async function startScan(video, onCode) {
  stopScan();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser can’t use the camera. Type the ISBN instead.');
  if ('BarcodeDetector' in window) {
    const fm = (await BarcodeDetector.getSupportedFormats?.().catch(() => [])) || [];
    if (fm.includes('ean_13')) {
      const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      video.srcObject = stream; await video.play();
      let on = true;
      const tick = async () => { if (!on) return; try { const r = await det.detect(video); if (r[0]) onCode(r[0].rawValue); } catch {} setTimeout(tick, 250); };
      tick();
      scanStop = () => { on = false; stream.getTracks().forEach((t) => t.stop()); };
      return;
    }
  }
  await loadScript(ZXING);
  const Z = window.ZXing;
  const hints = new Map(); hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A]);
  const reader = new Z.BrowserMultiFormatReader(hints);
  await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (res) => { if (res) onCode(res.getText()); });
  scanStop = () => reader.reset();
}
function stopScan() { if (scanStop) { try { scanStop(); } catch {} scanStop = null; } }
function guessGenres(subjects) {
  const low = (subjects || []).join(' ').toLowerCase(); const out = [];
  for (const g of GENRES) { const k = g.toLowerCase().split(/[ &']/)[0]; if (k.length > 3 && low.includes(k)) out.push(g); }
  if (/juvenile|children/.test(low) && !out.includes("Children's")) out.push("Children's");
  if (/young adult/.test(low) && !out.includes('Young adult')) out.push('Young adult');
  return out.slice(0, 3);
}

// Scan many: each barcode is looked up and listed; add them one by one or all at once.
let SCN = [];
function scanModal() {
  SCN = [];
  openModal('scan', `<h2>Scan books</h2><p class="sub">Point the camera at the barcode on the back of each book. Each one is looked up and listed below.</p>
    <div class="scanbox"><video id="scanv" playsinline muted></video><span class="aim"></span><p id="scanmsg" class="warn">Starting the camera…</p></div>
    <form class="lk" data-form="isbn"><label class="sr" for="isbnin">ISBN</label><input id="isbnin" inputmode="numeric" placeholder="Or type an ISBN" autocomplete="off"><button class="ghost">Add</button></form>
    <div class="lkres" id="scanres"></div>
    <div class="mact"><button class="ghost" data-act="mclose" autofocus>Done</button><button class="btn" data-act="scanall" id="scanall" disabled>Add all new books</button></div>`);
  startScan($('#scanv'), onScanCode).then(() => { const m = $('#scanmsg'); if (m) m.textContent = 'Hold a barcode inside the frame.'; })
    .catch((e) => { const m = $('#scanmsg'); if (m) m.textContent = (e.name === 'NotAllowedError' ? 'Camera permission was refused.' : e.message || 'Camera unavailable.') + ' You can type ISBNs below.'; });
}
async function onScanCode(code) {
  const isbn = isbnOf(code);
  if (!isbn || SCN.some((x) => x.isbn === isbn)) return;
  navigator.vibrate?.(60);
  const item = { isbn, state: 'looking' };
  SCN.unshift(item); drawScan();
  try {
    const h = (await olSearch(isbn, 1))[0];
    if (!h) { item.state = 'none'; return drawScan(); }
    Object.assign(item, { hit: h, state: isDup(h.title, h.author) || S.books.some((b) => b.isbn === isbn) ? 'have' : 'new' });
  } catch { item.state = 'none'; }
  drawScan();
}
function drawScan() {
  const box = $('#scanres'); if (!box) return;
  box.innerHTML = SCN.map((x, i) => x.state === 'looking' ? `<div class="hit"><span></span><span><b>${esc(x.isbn)}</b><small>Looking it up…</small></span></div>`
    : x.state === 'none' ? `<div class="hit"><span></span><span><b>${esc(x.isbn)}</b><small>Not found on Open Library. Add it by hand with “Add a book”.</small></span></div>`
    : `<div class="hit">${cover(x.hit, 'S')}<span><b>${esc(x.hit.title)}</b><small>${esc(x.hit.author)}${x.hit.pages ? ' · ' + x.hit.pages + ' pages' : ''}</small></span>
      <span class="acts2">${x.state === 'have' ? '<small>Already catalogued</small>' : x.state === 'added' ? '<small>Added ✓</small>' : `<button data-act="scanadd" data-i="${i}">Add</button>`}</span></div>`).join('');
  const b = $('#scanall'); if (b) b.disabled = !SCN.some((x) => x.state === 'new');
}
const fromHit = (h, isbn) => ({ title: h.title, author: h.author, genres: guessGenres(h.subjects), series: '', seriesNo: '', copies: 1, tags: [],
  formats: { print: true, ebook: false, audio: false }, olKey: h.olKey, coverId: h.coverId || 0, pages: h.pages || 0, year: h.year || 0, isbn });
async function scanAdd(list) {
  if (!list.length) return;
  await run(store.addMany(list.map((x) => fromHit(x.hit, x.isbn))), list.length === 1 ? 'Added to the catalogue.' : list.length + ' books added.');
  list.forEach((x) => { x.state = 'added'; }); drawScan();
  setTimeout(() => enrichLoop(false), 500);
}

/* ---------------- actions ---------------- */
async function setEntry(bid, patch) {
  const cur = ent(me(), bid) || {};
  const p = { ...patch };
  if ('status' in p) {
    if (p.status === 'reading' && !cur.startedAt) p.startedAt = Date.now();
    if (p.status === 'read') { p.finishedAt = Date.now(); const b = book(bid); if (b?.pages) p.progress = b.pages; }
  }
  await run(store.saveEntry(bid, p));
  if (p.status === 'reading' || p.status === 'read' || 'progress' in p) touchDay();
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const isDup = (t, a, skip) => S.books.find((b) => b.id !== skip && sortTitle(b.title) === sortTitle(t) && String(b.author || '').toLowerCase() === String(a || '').toLowerCase());

function readBookForm(form) {
  const fd = new FormData(form);
  const s = (k) => String(fd.get(k) || '').trim();
  const n = (k) => parseInt(s(k), 10) || 0;
  const genres = [...fd.getAll('genre').map(String), ...s('genresExtra').split(',').map((x) => x.trim()).filter(Boolean)];
  const coverUrl = s('coverUrl');
  return clean({
    title: s('title'), author: s('author'), series: s('series'), seriesNo: s('seriesNo'),
    formats: Object.fromEntries(Object.keys(FMT).map((k) => [k, fd.get('fmt_' + k) === 'on'])),
    genres: [...new Set(genres)], synopsis: s('synopsis').slice(0, 4000), pages: n('pages'), year: n('year'), isbn: s('isbn'), copies: Math.max(1, n('copies')),
    tags: [...new Set(s('tags').split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean))],
    location: s('location'), lentTo: s('lentTo'), coverUrl: /^https:\/\//.test(coverUrl) ? coverUrl : '',
    olKey: s('olKey'), coverId: n('coverId'),
  });
}

function parseBulk(text) {
  const out = [];
  for (const line of text.split(/\n/)) {
    const p = line.split(/\s*[|\t]\s*/).map((x) => x.trim());
    if (!p[0]) continue;
    const f = (p[3] || 'print').toLowerCase();
    const g = (p[2] || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean)
      .map((x) => GENRES.find((G) => G.toLowerCase() === x.toLowerCase() || G.toLowerCase().startsWith(x.toLowerCase())) || x);
    if (isDup(p[0], p[1] || '') || out.some((o) => sortTitle(o.title) === sortTitle(p[0]))) continue;
    out.push({ title: p[0].slice(0, 280), author: (p[1] || '').slice(0, 200), genres: g, series: '', seriesNo: '', tags: [],
      formats: { print: /print|paper|hard/.test(f), ebook: /e-?book|kindle|digital/.test(f), audio: /audio/.test(f) } });
  }
  return out;
}

function downloadCSV() {
  const rs = readers();
  const head = ['Title', 'Author', 'Series', 'No.', 'Genres', 'Tags', 'Print', 'Ebook', 'Audiobook', 'Pages', 'Published', 'ISBN', 'Kept', 'Lent to', 'Synopsis', ...rs.flatMap((r) => [r.label + ' shelf', r.label + ' stars', r.label + ' review'])];
  const q = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const rows = [...S.books].sort((a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title))).map((b) => [
    b.title, b.author, b.series, b.seriesNo, (b.genres || []).join('; '), (b.tags || []).join('; '),
    b.formats?.print ? 'yes' : '', b.formats?.ebook ? 'yes' : '', b.formats?.audio ? 'yes' : '', b.pages || '', b.year || '', b.isbn, b.location, b.lentTo, b.synopsis,
    ...rs.flatMap((r) => { const e = ent(r.id, b.id) || {}; return [SHELF_NAME[e.status] || '', e.rating || '', e.review || '']; }),
  ]);
  const csv = '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const d = new Date();
  a.download = `reading-room-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ----- automatic cover / pages / synopsis lookup ----- */
const tried = new Set();
let enriching = false;
async function enrichLoop(force) {
  if (enriching || !store) return;
  enriching = true;
  let n = 0;
  const st = (t) => { const el = $('#enrichst'); if (el) el.textContent = t; };
  try {
    for (let guard = 0; guard < 2000; guard++) {
      const b = S.books.find((x) => !tried.has(x.id) && (force ? !x.synopsis || !(x.coverId || x.coverUrl) || !x.pages : !x.enrichedAt));
      if (!b) break;
      tried.add(b.id);
      try {
        const patch = await enrich(force ? { ...b, synopsis: b.synopsis || '' } : b);
        await store.saveBook(b.id, patch);
        n++; st('Updated ' + n + ' books…');
      } catch (e) {
        if (e?.code === 'permission-denied') break;
        if (/\((429|50\d)\)/.test(e?.message || '')) await sleep(6000);
      }
      await sleep(300);
    }
  } finally {
    enriching = false;
    if (force) st(n ? 'Finished: ' + n + ' books updated.' : 'Nothing more could be found.');
  }
}

async function act(name, el) {
  const id = S.open;
  switch (name) {
    case 'signin': return run(store.signIn());
    case 'signout': closeModal(); return run(store.signOut());
    case 'add': closeModal(); return bookForm();
    case 'edit': return bookForm(book(id));
    case 'profile': return profileModal(false);
    case 'close': S.open = null; return render();
    case 'who': S.who = el.dataset.id; S.open = null; return render();
    case 'genre': S.genre = el.dataset.v; S.series = ''; S.limit = 120; return render();
    case 'fmt': S.fmt = el.dataset.v; S.limit = 120; return render();
    case 'more': S.limit += 120; return render();
    case 'series': S.series = el.dataset.v; if (S.view !== 'catalogue') location.hash = '#catalogue'; else { render(); scrollTo(0, 0); } return;
    case 'unseries': S.series = ''; return render();
    case 'layout': S.layout = el.dataset.v; try { localStorage.setItem('rr-layout', S.layout); } catch {} return render();
    case 'syn': S.synFull = !S.synFull; return render();
    case 'picker': return picker(el.dataset.v || 'want');
    case 'mclose': return closeModal();
    case 'status': { const cur = ent(me(), id)?.status; return setEntry(id, { status: cur === el.dataset.v ? '' : el.dataset.v }); }
    case 'rate': { const n = +el.dataset.v; return setEntry(id, { rating: ent(me(), id)?.rating === n ? 0 : n }); }
    case 'fav': return setEntry(id, { fav: !ent(me(), id)?.fav });
    case 'untag': return run(store.saveBook(id, { tags: (book(id).tags || []).filter((t) => t !== el.dataset.v) }));
    case 'delcm': return run(store.deleteComment(el.dataset.id));
    case 'delbook': {
      const b = book(id);
      return confirmModal(`Remove “${esc(b.title)}” from the catalogue? Everyone’s shelves will lose it. This can’t be undone.`, 'Remove book', async () => { S.open = null; await run(store.deleteBook(b.id), 'Removed from the catalogue.'); });
    }
    case 'confirm': { const cb = confirmModal.cb; closeModal(); return cb && cb(); }
    case 'refetch': {
      const b = book(id); if (!b) return;
      toast('Searching for the cover and synopsis…');
      try { const p = await enrich({ ...b, synopsis: '', olKey: b.coverId ? b.olKey : '' }); await store.saveBook(b.id, p); toast(p.synopsis ? 'Details updated.' : 'No synopsis found; you can write one in “Edit details”.'); }
      catch (e) { toast(errMsg(e)); }
      return;
    }
    case 'pkset': {
      const cur = ent(me(), el.dataset.id)?.status;
      await setEntry(el.dataset.id, { status: cur === el.dataset.v ? '' : el.dataset.v });
      return;
    }
    case 'pickname': { const i = $('#mbox input[name=label]'); if (i) i.value = el.dataset.v; return; }
    case 'lookup': return lookup();
    case 'pick': return pickHit(+el.dataset.i);
    case 'enrichall': tried.clear(); return enrichLoop(true);
    case 'csv': return downloadCSV();
    case 'starter': {
      const list = missingStarter();
      if (!list.length) return toast('Every book on the list is already catalogued.');
      await run(store.addMany(list), list.length + ' books added from the book list. Covers and synopses will follow.');
      return;
    }
    case 'dip': return luckyDip();
    case 'diplen': LD.len = el.dataset.v; document.querySelectorAll('[data-act=diplen]').forEach((x) => x.classList.toggle('on', x === el)); return dipSpin();
    case 'dipgo': return dipSpin();
    case 'dipset': { const bid = LD.pick, v = el.dataset.v; closeModal(); S.open = bid; await setEntry(bid, { status: v }); toast(v === 'reading' ? 'Happy reading!' : 'Added to Want to Read.'); return render(); }
    case 'dipopen': { const bid = LD.pick; closeModal(); S.open = bid; S.synFull = false; return render(); }
    case 'year': S.year = (S.year || new Date().getFullYear()) + +el.dataset.v; return render();
    case 'scan': closeModal(); return scanModal();
    case 'scanadd': return scanAdd([SCN[+el.dataset.i]].filter((x) => x?.state === 'new'));
    case 'scanall': return scanAdd(SCN.filter((x) => x.state === 'new'));
    case 'demoreset': return confirmModal('Reset the demo to its starting books? Changes made in this browser will be lost.', 'Reset', () => { S.open = null; store.reset(); });
  }
}

async function lookup() {
  const q = $('#lkq')?.value.trim();
  const box = $('#lkres');
  if (!q || !box) return;
  box.innerHTML = '<p class="warn">Searching Open Library…</p>';
  try {
    LK = await olSearch(q);
    box.innerHTML = LK.length ? LK.map((h, i) => `<button type="button" class="hit" data-act="pick" data-i="${i}">${cover(h, 'S')}<span><b>${esc(h.title)}</b><small>${esc(h.author)}${h.year ? ' · ' + h.year : ''}${h.pages ? ' · ' + h.pages + ' pages' : ''}</small></span><span class="link">Use this</span></button>`).join('')
      : '<p class="warn">No matches. Fill in the details by hand below.</p>';
  } catch { box.innerHTML = '<p class="warn">Open Library could not be reached. Fill in the details by hand below.</p>'; }
}
async function pickHit(i) {
  const h = LK[i]; const f = $('#mbox form[data-form=book]');
  if (!h || !f) return;
  const set = (k, v) => { if (v) f.elements[k].value = v; };
  set('title', h.title); set('author', h.author); set('pages', h.pages); set('year', h.year); set('isbn', h.isbn);
  f.elements.olKey.value = h.olKey; f.elements.coverId.value = h.coverId || '';
  const low = h.subjects.join(' ').toLowerCase();
  for (const box of f.querySelectorAll('input[name=genre]')) {
    const g = box.value.toLowerCase().split(/[ &']/)[0];
    if (g.length > 3 && low.includes(g)) box.checked = true;
  }
  $('#lkres').innerHTML = `<div class="hit">${cover(h, 'S')}<span><b>${esc(h.title)}</b><small>Details filled in below. Looking for a synopsis…</small></span></div>`;
  if (!f.elements.synopsis.value) {
    try {
      const p = await enrich({ title: h.title, author: h.author, olKey: h.olKey, coverId: h.coverId, pages: h.pages || 1, year: 1 });
      if (p.synopsis && !f.elements.synopsis.value) f.elements.synopsis.value = p.synopsis;
      if (!f.elements.pages.value && p.pages) f.elements.pages.value = p.pages;
      const s = $('#lkres small'); if (s) s.textContent = p.synopsis ? 'Details and synopsis filled in below.' : 'Details filled in below; no synopsis found.';
    } catch {}
  }
}

async function submit(kind, form) {
  const id = S.open;
  if (kind === 'search') { S.q = $('#q').value; S.series = ''; return render(); }
  if (kind === 'review') {
    const v = form.querySelector('textarea').value.trim().slice(0, 5000);
    return run(store.saveEntry(id, { review: v, reviewedAt: v ? Date.now() : 0 }), v ? 'Review saved.' : 'Review removed.');
  }
  if (kind === 'progress') {
    const b = book(id); let v = parseInt(form.querySelector('input').value, 10) || 0;
    if (b?.pages) v = Math.min(v, b.pages);
    return setEntry(id, b?.pages && v >= b.pages ? { progress: v, status: 'read' } : { progress: v });
  }
  if (kind === 'comment') {
    const i = form.querySelector('input'); const v = i.value.trim(); if (!v) return;
    i.value = '';
    return run(store.addComment(id, v.slice(0, 2000)));
  }
  if (kind === 'tag') {
    const i = form.querySelector('input'); const v = i.value.trim().replace(/^#/, '').slice(0, 40); if (!v) return;
    i.value = '';
    const tags = book(id).tags || [];
    if (!tags.includes(v)) return run(store.saveBook(id, { tags: [...tags, v] }));
    return;
  }
  if (kind === 'goal') {
    const n = Math.max(0, Math.min(999, parseInt(form.querySelector('input').value, 10) || 0));
    const y = S.year || new Date().getFullYear();
    return run(store.saveProfile({ goals: { ...(S.readers[me()]?.goals || {}), [y]: n } }), n ? `Goal set: ${n} books in ${y}.` : 'Goal cleared.');
  }
  if (kind === 'isbn') {
    const i = $('#isbnin'); const v = i.value; i.value = '';
    if (!isbnOf(v)) return toast('That doesn’t look like an ISBN (10 or 13 digits).');
    return onScanCode(v);
  }
  if (kind === 'bulk') {
    const list = parseBulk($('#bulk').value);
    if (!list.length) return toast('Nothing new to add (empty lines and books already catalogued are skipped).');
    $('#bulk').value = '';
    return run(store.addMany(list), list.length + ' books added. Covers and synopses will follow.');
  }
  if (kind === 'profile') {
    const fd = new FormData(form);
    const p = { label: String(fd.get('label') || '').trim().slice(0, 24), colour: safeCol(String(fd.get('colour'))) };
    if (!p.label) return;
    modalKind = ''; closeModal();
    return run(store.saveProfile(p));
  }
  if (kind === 'book') {
    const data = readBookForm(form);
    if (!data.title) return;
    const bid = form.dataset.id || null;
    if (!bid && isDup(data.title, data.author) && !form.dataset.dupok) {
      form.dataset.dupok = '1';
      $('#bfwarn').textContent = 'This book already seems to be in the catalogue. Press the button again to add another copy anyway.';
      return;
    }
    if (bid) { const old = book(bid); if (old && (old.title !== data.title || old.author !== data.author) && !data.olKey) data.enrichedAt = 0; }
    try {
      const newId = await store.saveBook(bid, data);
      closeModal();
      S.open = newId; S.synFull = false;
      toast(bid ? 'Details saved.' : 'Added to the catalogue.');
      render();
      setTimeout(() => enrichLoop(false), 300);
    } catch (e) { $('#bfwarn').textContent = errMsg(e); }
  }
}

/* ---------------- events ---------------- */
document.addEventListener('click', (ev) => {
  if (ev.target.id === 'modal') return closeModal();
  const o = ev.target.closest('[data-open]');
  if (o) { S.open = o.dataset.open; S.synFull = false; render(); if (innerWidth <= 1060) $('#card')?.focus?.(); return; }
  const a = ev.target.closest('[data-act]');
  if (a && !a.disabled) { ev.preventDefault(); act(a.dataset.act, a); }
});
document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-form]');
  if (!f) return;
  ev.preventDefault();
  submit(f.dataset.form, f);
});
let qT;
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'q') { clearTimeout(qT); qT = setTimeout(() => { S.q = ev.target.value; S.series = ''; S.limit = 120; render(); }, 140); }
  if (ev.target.id === 'pkq') { PK.q = ev.target.value; $('#pkres').innerHTML = pickerList(); }
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'sort') { S.sort = ev.target.value; render(); }
  if (ev.target.id === 'dipg') { LD.genre = ev.target.value; dipSpin(); }
  if (ev.target.id === 'demowho') { S.who = null; S.open = null; store.switchUser(ev.target.value); }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  if (!$('#modal').hidden) closeModal();
  else if (S.open) { S.open = null; render(); }
});
function route() {
  const h = location.hash.slice(1);
  S.view = VIEWS.includes(h) ? h : 'shelves';
  render();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------------- start ---------------- */
function onState(st) {
  const wasReady = S.ready && S.authed;
  Object.assign(S, st);
  if (S.open && !S.books.some((b) => b.id === S.open) && S.ready) S.open = null;
  reindex();
  render();
  if (modalKind === 'picker' && $('#pkres')) $('#pkres').innerHTML = pickerList();
  if (S.authed && S.ready && !S.denied) {
    if (!S.readers[me()] && !profilePrompted) { profilePrompted = true; profileModal(true); }
    if (!wasReady || S.books.some((b) => !b.enrichedAt && !tried.has(b.id))) setTimeout(() => enrichLoop(false), 800);
  }
  if (!S.authed) profilePrompted = false;
}

(async () => {
  S.view = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'shelves';
  try {
    if (CONFIG.firebase && !/[?&]demo\b/.test(location.search)) {
      const { createStore } = await import('./store-firebase.js');
      store = await createStore(CONFIG.firebase, onState);
    } else {
      const { createStore } = await import('./store-demo.js');
      store = await createStore(onState);
    }
  } catch (e) {
    $('#view').innerHTML = `<div class="gate"><div class="cart"><h1>The doors are stuck</h1>${FLEUR}<p>The library couldn’t start: ${esc(e.message || e)}. Check your connection and the Firebase settings in js/config.js.</p></div></div>`;
  }
})();
