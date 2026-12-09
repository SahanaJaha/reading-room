// Firebase store: Google sign-in + Cloud Firestore, shared live between the family.
// Collections: books/{id}, readers/{uid}, entries/{uid}__{bookId}, comments/{id}.
const V = '10.12.2';
const SDK = `https://www.gstatic.com/firebasejs/${V}/`;

export async function createStore(cfg, emit) {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }

  const blank = { books: [], readers: {}, entries: {}, comments: [] };
  const st = { ready: false, authed: false, denied: false, user: null, error: '', ...blank };
  const out = () => emit({ ...st });
  let unsubs = [];

  A.onAuthStateChanged(auth, (u) => {
    unsubs.forEach((f) => f()); unsubs = [];
    if (!u) { Object.assign(st, { ready: true, authed: false, denied: false, user: null, ...blank }); return out(); }
    Object.assign(st, { ready: false, authed: true, denied: false, error: '', user: { uid: u.uid, email: u.email || '', name: u.displayName || '' }, ...blank });
    out();
    const seen = new Set();
    const fail = (e) => {
      if (e.code === 'permission-denied') st.denied = true; else st.error = e.message || String(e);
      st.ready = true; out();
    };
    const sub = (name, fn) => unsubs.push(F.onSnapshot(F.collection(db, name), (snap) => {
      fn(snap); seen.add(name); if (seen.size === 4) st.ready = true; out();
    }, fail));
    sub('books', (s) => { st.books = s.docs.map((d) => ({ id: d.id, ...d.data() })); });
    sub('readers', (s) => { const r = {}; s.docs.forEach((d) => { r[d.id] = d.data(); }); st.readers = r; });
    sub('entries', (s) => { const r = {}; s.docs.forEach((d) => { r[d.id] = d.data(); }); st.entries = r; });
    sub('comments', (s) => { st.comments = s.docs.map((d) => ({ id: d.id, ...d.data() })); });
  });

  const uid = () => auth.currentUser.uid;
  return {
    mode: 'firebase',
    signIn: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    signOut: () => A.signOut(auth),
    saveProfile: (p) => F.setDoc(F.doc(db, 'readers', uid()), { ...p, joinedAt: st.readers[uid()]?.joinedAt || Date.now() }, { merge: true }),
    async saveBook(id, data) {
      if (!id) {
        const ref = F.doc(F.collection(db, 'books'));
        await F.setDoc(ref, { ...data, addedAt: Date.now(), addedBy: uid() });
        return ref.id;
      }
      await F.setDoc(F.doc(db, 'books', id), { ...data, updatedAt: Date.now() }, { merge: true });
      return id;
    },
    async deleteBook(id) {
      await F.deleteDoc(F.doc(db, 'books', id));
      const k = uid() + '__' + id;
      if (st.entries[k]) await F.deleteDoc(F.doc(db, 'entries', k));
    },
    saveEntry: (bookId, patch) =>
      F.setDoc(F.doc(db, 'entries', uid() + '__' + bookId), { ...patch, uid: uid(), bookId, updatedAt: Date.now() }, { merge: true }),
    addComment: (bookId, text) => F.addDoc(F.collection(db, 'comments'), { bookId, uid: uid(), text, at: Date.now() }),
    deleteComment: (id) => F.deleteDoc(F.doc(db, 'comments', id)),
    async addMany(list) {
      const t = Date.now();
      for (let i = 0; i < list.length; i += 400) {
        const batch = F.writeBatch(db);
        list.slice(i, i + 400).forEach((b, j) => batch.set(F.doc(F.collection(db, 'books')), { ...b, addedAt: t - i - j, addedBy: uid() }));
        await batch.commit();
      }
    },
  };
}
