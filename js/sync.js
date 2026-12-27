// Synchronisatie (optioneel). Vergelijkt de lokale staat met wat het laatst is verstuurd, dus geen enkele knop hoeft hier iets van te weten.
// Volgorde: wijzigingen vaststellen, ophalen, versturen. Bij een conflict wint de laatste wijziging.
import { S, URLS, SIG, sigOf, get, put, del, kv, all, delRec, saveCover, hook } from './db.js';
import { SUPA } from './config.js';
import { sleeve } from './art.js';
import * as api from './api.js';
const AUTH = 'np-auth', KV = ['folders', 'lists', 'fields'];
let sb, Y = null, busy = false, again = false, t = 0, onchange = () => {}, onstatus = () => {}, covering = false;
export const ST = { step: 'uit', email: '', msg: '', busy: false }; // uit | code | totp | aan
const canon = v => Array.isArray(v) ? '[' + v.map(x => canon(x ?? null)).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null);
const hash = v => { const s = canon(v); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const clean = v => JSON.parse(JSON.stringify(v).replace(/\\u0000/g, ''));
function docs() {
  const m = new Map(), real = [...S.recs.values()].filter(r => !r.demo), used = new Set(real.map(r => r.folder));
  for (const r of real) m.set('recs/' + r.id, r);
  for (const p of S.plays) if (!S.recs.get(p.rid)?.demo) m.set('plays/' + p.id, p);
  for (const k of KV) for (const x of S[k]) if (!x.demo || used.has(x.id)) m.set(k + '/' + x.id, x);
  return m;
}
const local = id => { const [k, i] = id.split('/'); return k === 'recs' ? S.recs.get(i) : S[k]?.find(x => x.id === i); };
const save = () => put('kv', { k: 'sync', v: Y });
// Y: { uid, cur: laatst geziene volgnummer, sh: {id: hash}, d: {id: tijd van nog niet verstuurde wijziging}, up: {plaat: verstuurde foto}, first }
function scan() {
  const D = docs(), now = Date.now(); let n = 0;
  for (const [id, v] of D) { const x = hash(v); if (Y.sh[id] === x) { delete Y.d[id]; continue; } n++;
    if (id.startsWith('recs/') && (Y.first || Y.sh[id])) Y.d[id] = v.upd || 1; else Y.d[id] ||= Y.first ? 1 : now; }
  for (const id in Y.sh) if (!D.has(id)) { Y.d[id] ||= now; n++; }
  for (const id in Y.d) if (!D.has(id) && !(id in Y.sh)) delete Y.d[id];
  return { D, n };
}
async function apply(row) {
  const [k, i] = row.id.split('/'); if (!i || !['recs', 'plays', ...KV].includes(k)) return false;
  const cur = local(row.id), h = row.del ? null : hash(row.data);
  if (row.del ? !cur : cur && hash(cur) === h) { if (row.del) delete Y.sh[row.id]; else Y.sh[row.id] = h; delete Y.d[row.id]; return false; }
  if (Y.d[row.id] > row.upd) return false; // onze wijziging is nieuwer en gaat zo mee
  if (k === 'recs') { if (row.del) { if (S.session?.rid === i) { S.session = null; await kv('session'); } await delRec(i); } else { S.recs.set(i, row.data); await put('recs', row.data); } }
  else if (k === 'plays') { S.plays = S.plays.filter(p => p.id !== i); if (row.del) await del('plays', i); else { S.plays.push(row.data); S.plays.sort((a, b) => b.ts - a.ts); await put('plays', row.data); } }
  else { const j = S[k].findIndex(x => x.id === i); if (row.del) S[k] = S[k].filter(x => x.id !== i); else if (j >= 0) S[k][j] = row.data; else S[k].push(row.data); await kv(k); }
  if (row.del) delete Y.sh[row.id]; else Y.sh[row.id] = h; delete Y.d[row.id]; return true;
}
const ok = r => { if (r.error) throw r.error; return r.data; };
const photo = r => `${Y.uid}/${r.id}-${r.cv}.jpg`;
export function sync() { if (busy) { again = true; return busy; } busy = run().finally(() => { busy = false; if (again) { again = false; soon(); } }); return busy; }
export const soon = (ms = 1500) => { if (!Y) return; clearTimeout(t); t = setTimeout(sync, ms); };
async function run() {
  if (!Y) return; let ch = false; scan(); await save();
  if (ST.step !== 'aan' || !sb || !navigator.onLine) return status();
  ST.busy = true; status();
  try {
    for (let c = Math.max(0, Y.cur - 20); ;) {
      const R = ok(await sb.from('np_docs').select('id,data,upd,del,seq').gt('seq', c).order('seq').limit(400));
      for (const row of R) { ch = await apply(row) || ch; c = row.seq; } Y.cur = Math.max(Y.cur, c); if (R.length < 400) break;
    }
    const { D } = scan(); Y.first = false; const ids = Object.keys(Y.d);
    for (let i = 0; i < ids.length; i += 100) {
      const rows = [], done = [];
      for (const id of ids.slice(i, i + 100)) { const v = D.get(id);
        if (!v) { rows.push({ id, upd: Y.d[id], del: true, data: null }); done.push([id, null, Y.d[id]]); continue; }
        if (id.startsWith('recs/') && v.own) await upload(v);
        const data = clean(v); rows.push({ id, upd: Y.d[id], del: false, data }); done.push([id, hash(data), Y.d[id]]); }
      ok(await sb.rpc('np_push', { rows }));
      for (const [id, x, at] of done) { if (x) Y.sh[id] = x; else delete Y.sh[id]; if (Y.d[id] === at) delete Y.d[id]; } await save();
    }
    Y.at = Date.now(); ST.msg = ''; await save(); covers();
  } catch (e) { fail(e); await save(); }
  ST.busy = false; status(); if (ch) onchange();
}
async function upload(r) {
  if (Y.up[r.id] === r.cv) return; const c = await get('covers', r.cover); if (!c || SIG.get(r.cover) !== sigOf(r)) return;
  const e = (await sb.storage.from('np-covers').upload(photo(r), c.b, { contentType: 'image/jpeg', upsert: true })).error; if (e) throw e;
  if (Y.up[r.id]) sb.storage.from('np-covers').remove([`${Y.uid}/${r.id}-${Y.up[r.id]}.jpg`]).catch(() => {}); Y.up[r.id] = r.cv;
}
// Hoezen uit de open bronnen haalt elk apparaat zelf op; alleen eigen foto's staan in de cloud.
async function covers() {
  if (covering) return; covering = true; let n = 0;
  try { for (const r of [...S.recs.values()]) {
    if (r.demo || !r.cover || !navigator.onLine || (URLS.has(r.cover) && SIG.get(r.cover) === sigOf(r)) || tried.has(r.id + sigOf(r))) continue;
    tried.add(r.id + sigOf(r)); const s = sigOf(r); let b = null;
    if (r.own) { const x = await sb.storage.from('np-covers').download(photo(r)).catch(() => ({})); b = x.data; if (b) Y.up[r.id] = r.cv; } else if (!r.gen) b = await api.coverBlob(r).catch(() => null);
    if (!S.recs.has(r.id)) continue; await saveCover(r.cover, b || await sleeve(r.artist || 'Onbekend', r.title || 'Zonder titel'), b || r.gen ? s : 'x'); if (++n % 12 === 0) onchange();
  } } finally { covering = false; if (n) onchange(); }
}
const tried = new Set();
const isNet = e => e?.name === 'AuthRetryableFetchError' || e?.status === 0 || /fetch|network|load failed|timeout|timed out|abort/i.test(e?.message || '');
function fail(e) {
  console.warn('sync', e); if (isNet(e)) ST.msg = 'Geen verbinding met de server. Je wijzigingen gaan mee zodra het weer kan.';
  else if (/np_docs|np_push|schema cache|does not exist|PGRST20[25]/i.test((e.message || '') + (e.code || ''))) ST.msg = 'De database is nog niet ingericht. Voer eerst het SQL-bestand uit in Supabase.';
  else if (e.code === '42501' || /row-level|permission|jwt|refresh token|session/i.test(e.message || '')) ST.msg = 'De server geeft geen toegang meer. Log uit en opnieuw in.';
  else ST.msg = 'Synchroniseren lukte niet: ' + (e.message || 'onbekende fout');
}
const status = () => onstatus();
export const pending = () => Y ? Object.keys(Y.d).length : 0;
export const lastAt = () => Y?.at || 0;
export const known = () => !!Y;

// ---------- Inloggen ----------
async function client() {
  if (sb) return sb;
  if (!window.supabase?.createClient) await new Promise((y, n) => { const s = document.createElement('script'); s.src = 'lib/supabase.js'; s.onload = y; s.onerror = () => n(Error('network')); document.head.append(s); });
  // Eigen sleutel, zodat uitloggen bij het kookboek (zelfde domein) deze app niet raakt.
  sb = window.supabase.createClient(SUPA.url, SUPA.key, { auth: { storageKey: AUTH, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && ST.step === 'aan') { ST.step = 'uit'; ST.msg = 'Je bent uitgelogd. Log opnieuw in om te synchroniseren.'; status(); } });
  return sb;
}
const say = e => isNet(e) ? 'Geen verbinding met de server. Probeer het zo opnieuw.' : /rate|seconds|security purposes/i.test(e.message) ? 'Je kunt over een minuut opnieuw een code aanvragen.' : /signups not allowed|user not found/i.test(e.message) ? 'Dit adres is niet bekend. Gebruik het adres waarmee je bij Ons Kookboek inlogt.' : 'Dat lukte niet: ' + e.message;
export async function sendCode(email) { try { await client(); const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }); if (error) throw error; Object.assign(ST, { step: 'code', email, msg: '' }); } catch (e) { ST.msg = say(e); } status(); }
export async function mailCode(token) { try { const { error } = await sb.auth.verifyOtp({ email: ST.email, token: token.replace(/\D/g, ''), type: 'email' }); if (error) throw error; await enter(); } catch (e) { ST.msg = isNet(e) ? say(e) : 'Deze code klopt niet of is verlopen. Vraag een nieuwe aan.'; } status(); }
export async function appCode(code) {
  try { const f = ok(await sb.auth.mfa.listFactors()).totp.find(x => x.status === 'verified'); if (!f) { ST.msg = 'Er is nog geen authenticator-app gekoppeld. Log eerst één keer in bij Ons Kookboek; daar stel je hem in.'; return status(); }
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: code.replace(/\D/g, '') }); if (error) { ST.msg = isNet(error) ? say(error) : 'Deze code klopt niet. Hij verandert elke 30 seconden; probeer de nieuwste.'; return status(); } await enter(); }
  catch (e) { ST.msg = say(e); } status();
}
async function enter() {
  const s = ok(await sb.auth.getSession()).session; if (!s) { ST.step = 'uit'; return; } ST.email = s.user.email; ST.msg = '';
  if (ok(await sb.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel !== 'aal2') { ST.step = 'totp'; return; }
  if (Y && Y.uid !== s.user.id) { await logout(); ST.msg = 'Op dit apparaat staat de collectie van een ander account. Kies eerst Wis alles bij Opslag als je hier wilt wisselen.'; return; }
  Y ||= { uid: s.user.id, cur: 0, sh: {}, d: {}, up: {}, first: true }; ST.step = 'aan'; await save(); navigator.storage?.persist?.(); sync();
}
export async function logout() { try { await sb?.auth.signOut({ scope: 'local' }); } catch { } try { localStorage.removeItem(AUTH); } catch { } Object.assign(ST, { step: 'uit', msg: '', busy: false }); status(); }
export const cancel = () => logout();
export async function start(o) {
  onchange = o.onchange; onstatus = o.onstatus; Y = (await get('kv', 'sync'))?.v || null; hook(() => soon());
  let has = false; try { has = !!localStorage.getItem(AUTH); } catch { }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(200); }); addEventListener('online', () => { tried.clear(); has && ST.step !== 'aan' ? go() : soon(200); });
  setInterval(() => { if (!document.hidden && ST.step === 'aan') sync(); }, 45000);
  async function go() { try { await client(); await enter(); } catch (e) { ST.step = 'aan'; fail(e); } status(); }
  if (has) { ST.step = 'aan'; await go(); }
}
