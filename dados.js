// Camada de dados: Firebase quando configurado; em localhost sem configuração, um modo de teste.
import { firebaseConfig } from './config.js';

const V = 'https://www.gstatic.com/firebasejs/11.0.2/firebase-';
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

async function firebase() {
  const [{ initializeApp }, A, F] = await Promise.all([import(V + 'app.js'), import(V + 'auth.js'), import(V + 'firestore.js')]);
  const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = F.getFirestore(app);
  auth.languageCode = 'pt-BR';
  return {
    onUser: cb => A.onAuthStateChanged(auth, u => cb(u && { uid: u.uid, email: u.email })),
    login: (e, s) => A.signInWithEmailAndPassword(auth, e, s),
    signup: (e, s) => A.createUserWithEmailAndPassword(auth, e, s),
    doc: (k, id, cb, err) => F.onSnapshot(F.doc(db, k, id), { includeMetadataChanges: true }, d => { if (d.exists() || !d.metadata.fromCache) cb(d.exists() ? d.data() : null); }, err),
    reset: e => A.sendPasswordResetEmail(auth, e),
    logout: () => A.signOut(auth),
    watch(kind, cb, err) {
      const c = F.collection(db, kind), q = kind === 'mensagens' ? F.query(c, F.orderBy('criado', 'desc'), F.limit(300)) : c;
      return F.onSnapshot(q, s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))), err);
    },
    put: (k, id, v) => F.setDoc(F.doc(db, k, id), v),
    patch: (k, id, v) => F.setDoc(F.doc(db, k, id), v, { merge: true }),
    del: (k, id) => F.deleteDoc(F.doc(db, k, id))
  };
}

function teste() {   // só em localhost: duas contas falsas, dados neste navegador
  const KEY = 'pc-teste', load = () => JSON.parse(localStorage.getItem(KEY) || '{}'), subs = new Set();
  const ping = () => subs.forEach(f => f()); addEventListener('storage', ping);
  const edit = async f => { const d = load(); f(d); localStorage.setItem(KEY, JSON.stringify(d)); ping(); };
  let cb; const user = () => { const e = sessionStorage.getItem('pc-eu'); return e && { uid: e.split('@')[0], email: e }; };
  return {
    teste: true,
    onUser: f => { cb = f; f(user()); },
    async login(e, s) { if (!e.endsWith('@teste.test') || s !== 'teste-local') throw { code: 'auth/invalid-credential' }; sessionStorage.setItem('pc-eu', e); cb(user()); },
    signup(e, s) { return this.login(e, s); },
    doc(k, id, f) { let last; const r = () => { const j = JSON.stringify(load()[k]?.[id] || null); if (j !== last) { last = j; f(JSON.parse(j)); } }; subs.add(r); r(); return () => subs.delete(r); },
    async reset() {}, async logout() { sessionStorage.removeItem('pc-eu'); cb(null); },
    watch(k, f) { let last; const r = () => { const j = JSON.stringify(load()[k] || {}); if (j !== last) { last = j; f(JSON.parse(j)); } }; subs.add(r); r(); return () => subs.delete(r); },
    put: (k, id, v) => edit(d => { (d[k] ||= {})[id] = v; }),
    patch: (k, id, v) => edit(d => { (d[k] ||= {})[id] = { ...d[k][id], ...v }; }),
    del: (k, id) => edit(d => { delete d[k]?.[id]; })
  };
}

export async function conectar() {
  if (LOCAL && new URLSearchParams(location.search).has('teste')) return teste();
  if (firebaseConfig) return firebase();
  return null;
}
