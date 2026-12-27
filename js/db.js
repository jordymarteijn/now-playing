// Opslag: alles staat lokaal in IndexedDB; S is de staat in het geheugen.
export const S = { recs: new Map(), plays: [], folders: [], lists: [], fields: [], searches: [], session: null, lbq: [],
  set: { mode: 'auto', label: 'hout', view: 'bak', sort: 'artist', dir: 1, vinyl: true, lb: '', wake: true, cols: true, wgroup: true, backup: 0 } };
export const URLS = new Map(); // coversleutel -> object-URL
export const SIG = new Map(); // coversleutel -> welke hoes er lokaal staat
export const sigOf = r => r.own ? 'o' + (r.cv || 0) : r.gen ? 'g' + r.artist + '|' + r.title : 'f';
let db, onwrite = () => {};
export const hook = f => { onwrite = f; };
const DATA = ['recs', 'plays'];
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (s, m = 'readonly') => db.transaction(s, m).objectStore(s);
export const get = (s, k) => req(tx(s).get(k));
export const all = s => req(tx(s).getAll());
export const put = (s, v) => { if (DATA.includes(s) || (s === 'kv' && ['folders', 'lists', 'fields'].includes(v.k))) onwrite(); return req(tx(s, 'readwrite').put(v)); };
export const del = (s, k) => { if (DATA.includes(s)) onwrite(); return req(tx(s, 'readwrite').delete(k)); };
export const clear = s => req(tx(s, 'readwrite').clear());
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function init() {
  const r = indexedDB.open('nowplaying', 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('recs', { keyPath: 'id' }); d.createObjectStore('covers', { keyPath: 'k' });
    d.createObjectStore('cache', { keyPath: 'u' }); d.createObjectStore('plays', { keyPath: 'id' });
    d.createObjectStore('kv', { keyPath: 'k' });
  };
  db = await req(r);
  for (const x of await all('recs')) { if (x.own && !x.cv) x.cv = x.upd || 1; S.recs.set(x.id, x); }
  S.plays = (await all('plays')).sort((a, b) => b.ts - a.ts);
  for (const { k, v } of await all('kv')) { if (k === 'set') Object.assign(S.set, v); else if (k in S) S[k] = v; }
  for (const c of await all('covers')) { URLS.set(c.k, URL.createObjectURL(c.b)); const r = S.recs.get(c.k.slice(2)); SIG.set(c.k, c.s ?? (r ? sigOf(r) : '')); }
}
export const kv = k => put('kv', { k, v: S[k] });
export function saveRec(r, touch = true) { if (touch) r.upd = Date.now(); S.recs.set(r.id, r); return put('recs', r); }
export async function delRec(id) {
  const r = S.recs.get(id); if (!r) return;
  S.recs.delete(id); await del('recs', id);
  if (r.cover && ![...S.recs.values()].some(x => x.cover === r.cover)) { URL.revokeObjectURL(URLS.get(r.cover)); URLS.delete(r.cover); await del('covers', r.cover); }
}
export async function saveCover(k, b, s) {
  await put('covers', { k, b, s }); SIG.set(k, s); const old = URLS.get(k); URLS.set(k, URL.createObjectURL(b)); if (old) URL.revokeObjectURL(old);
}
export async function savePlay(p) { const i = S.plays.findIndex(x => x.id === p.id); if (i < 0) S.plays.unshift(p); else S.plays[i] = p; await put('plays', p); }
export const byState = st => [...S.recs.values()].filter(r => r.st === st);
export const playCount = id => S.plays.reduce((n, p) => n + (p.rid === id), 0);
