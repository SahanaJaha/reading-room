// Demo store: same interface as the Firebase store, saved in this browser's localStorage.
import { STARTER } from './seed.js';

const KEY = 'reading-room-demo-v1';
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function fresh() {
  const t = Date.now();
  const D = {
    me: 'demo-me',
    readers: {
      'demo-dad': { label: 'Dad', colour: '#3f7a96', joinedAt: 1 },
      'demo-sister': { label: 'Sister', colour: '#a8476b', joinedAt: 2 },
      'demo-me': { label: 'Me', colour: '#b8892e', joinedAt: 3 },
    },
    books: {}, entries: {}, comments: {},
  };
  STARTER.forEach((b, i) => { D.books['b' + i] = { ...b, addedAt: t - i * 60000, addedBy: 'demo-me' }; });
  // A few shelf placements so the demo bookcase isn't bare. Not real reviews.
  const id = (title) => 'b' + STARTER.findIndex((b) => b.title === title);
  const put = (uid, title, e) => { const bid = id(title); D.entries[uid + '__' + bid] = { uid, bookId: bid, updatedAt: t, ...e }; };
  put('demo-me', 'Chain of Thorns', { status: 'reading', progress: 212, startedAt: t });
  put('demo-me', 'Six of Crows', { status: 'want' });
  put('demo-me', 'Rebecca', { status: 'want' });
  put('demo-me', 'Chain of Gold', { status: 'read', rating: 5, finishedAt: t });
  put('demo-me', 'Chain of Iron', { status: 'read', rating: 4, finishedAt: t });
  put('demo-dad', 'The Anarchy', { status: 'reading', progress: 140 });
  put('demo-dad', 'Beat the Dealer', { status: 'read', rating: 4 });
  put('demo-sister', 'Our Wives Under the Sea', { status: 'reading', progress: 60 });
  put('demo-sister', 'Chain of Thorns', { status: 'read', rating: 5 });
  return D;
}

export async function createStore(emit) {
  let D;
  try { D = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!D || !D.books) D = fresh();
  const push = () => {
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {}
    emit({
      ready: true, authed: true, denied: false, user: { uid: D.me },
      books: Object.entries(D.books).map(([id, b]) => ({ id, ...b })),
      readers: D.readers, entries: D.entries,
      comments: Object.entries(D.comments).map(([id, c]) => ({ id, ...c })),
    });
  };
  setTimeout(push, 0);
  return {
    mode: 'demo',
    signIn() {}, signOut() {},
    switchUser(uid) { if (D.readers[uid]) { D.me = uid; push(); } },
    reset() { try { localStorage.removeItem(KEY); } catch {} D = fresh(); push(); },
    async saveProfile(p) { D.readers[D.me] = { ...D.readers[D.me], ...p, joinedAt: D.readers[D.me]?.joinedAt || Date.now() }; push(); },
    async saveBook(id, data) {
      if (!id) { id = 'b' + rid(); D.books[id] = { ...data, addedAt: Date.now(), addedBy: D.me }; }
      else if (D.books[id]) D.books[id] = { ...D.books[id], ...data, updatedAt: Date.now() };
      push(); return id;
    },
    async deleteBook(id) {
      delete D.books[id];
      for (const k in D.entries) if (D.entries[k].bookId === id && D.entries[k].uid === D.me) delete D.entries[k];
      push();
    },
    async saveEntry(bookId, patch) {
      const k = D.me + '__' + bookId;
      D.entries[k] = { ...(D.entries[k] || {}), ...patch, uid: D.me, bookId, updatedAt: Date.now() };
      push();
    },
    async addComment(bookId, text) { D.comments['c' + rid()] = { bookId, uid: D.me, text, at: Date.now() }; push(); },
    async deleteComment(id) { delete D.comments[id]; push(); },
    async addMany(list) {
      const t = Date.now();
      list.forEach((b, i) => { D.books['b' + rid() + i] = { ...b, addedAt: t - i, addedBy: D.me }; });
      push();
    },
  };
}
