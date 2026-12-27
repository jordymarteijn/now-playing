// Exporteren, back-up en importeren
import { S, sigOf, saveRec, kv, all, saveCover, savePlay, uid, URLS } from './db.js';
import { num, toast } from './ui.js';
import { setCover } from './art.js';
import * as api from './api.js';
export async function send(name, type, data) {
  const f = new File([data], name, { type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); return true;
}
const day = t => t ? new Date(t).toISOString().slice(0, 10) : '';
const nl = v => v == null || v === '' ? '' : String(v).replace('.', ',');
const COL = [['Artiest', r => r.artist], ['Titel', r => r.title], ['Jaar', r => r.year], ['Label', r => r.label], ['Catalogusnummer', r => r.catno], ['Drager', r => r.fmt], ['Aantal', r => r.qty], ['Land', r => r.country], ['Barcode', r => r.barcode], ['Genres', r => (r.genres || []).join(', ')], ['Kleur vinyl', r => r.vinyl],
  ['Map', r => S.folders.find(f => f.id === r.folder)?.name], ['Waardering', r => r.rating || ''], ['Staat plaat', r => r.media], ['Staat hoes', r => r.sleeve], ['Betaald', r => nl(r.paid)], ['Waarde', r => nl(r.value)], ['Gekocht op', r => r.bought], ['Gekocht bij', r => r.place], ['Plek in de kast', r => r.shelf], ['Notities', r => r.notes], ['Maximumprijs', r => nl(r.maxp)], ['Vraagprijs', r => nl(r.sale?.price)], ['Verkocht voor', r => nl(r.sale?.soldp)], ['Toegevoegd', r => day(r.added)], ['MusicBrainz-id', r => r.mbid]];
// Een cel die met =, +, - of @ begint zou Excel als formule uitvoeren; barcodes blijven tekst.
const cell = (v, k) => { v = String(v ?? ''); if (k === 'Barcode' && v) return `"=""${v.replace(/\D/g, '')}"""`; if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(,\d+)?$/.test(v)) v = "'" + v; return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
export const csv = rs => { const C = [...COL, ...S.fields.map(f => [f.name, r => r.cf?.[f.id]])]; return '\ufeff' + [C.map(c => cell(c[0])).join(';'), ...rs.map(r => C.map(c => cell(c[1](r), c[0])).join(';'))].join('\r\n'); };
const b64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
export async function backup() {
  const covers = {}; for (const c of await all('covers')) covers[c.k] = await b64(c.b);
  const { lb, dg, ...set } = S.set; // het persoonlijke ListenBrainz-token gaat niet mee
  const ok = await send(`now-playing-${day(Date.now())}.json`, 'application/json', JSON.stringify({ app: 'now-playing', v: 1, recs: [...S.recs.values()], plays: S.plays, folders: S.folders, lists: S.lists, fields: S.fields, set, covers }));
  if (ok) { S.set.backup = Date.now(); kv('set'); } return ok;
}
const merge = (a, b) => { const m = new Map(a.map(x => [x.id, x])); for (const x of b || []) m.set(x.id, x); return [...m.values()]; };
export async function restore(d) {
  if (d?.app !== 'now-playing' || !Array.isArray(d.recs)) throw Error('Dit is geen back-up van Now Playing.'); let n = 0;
  for (const r of d.recs) { if (!r?.id) continue; const o = S.recs.get(r.id); if (o && (o.upd || 0) >= (r.upd || 0)) continue; const c = d.covers?.[r.cover]; if (typeof c === 'string' && c.startsWith('data:image/')) { if (r.own && !r.cv) r.cv = r.upd || 1; await saveCover(r.cover, await (await fetch(c)).blob(), sigOf(r)); } await saveRec(r, false); n++; }
  for (const p of d.plays || []) if (!S.plays.some(x => x.id === p.id)) await savePlay(p); S.plays.sort((a, b) => b.ts - a.ts);
  for (const k of ['folders', 'lists', 'fields']) { S[k] = merge(S[k], d[k]); await kv(k); } return n;
}
export function parse(t) {
  t = t.replace(/^\ufeff/, ''); const l1 = t.split('\n')[0], sep = [';', ',', '\t'].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], R = [[]]; let c = '', qd = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (qd) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else qd = false; } else c += x; } else if (x === '"' && !c) qd = true; else if (x === sep) { R.at(-1).push(c); c = ''; } else if (x === '\n') { R.at(-1).push(c.replace(/\r$/, '')); c = ''; R.push([]); } else c += x; }
  R.at(-1).push(c); return R.filter(r => r.some(x => x.trim()));
}
const MAP = { artist: ['artiest', 'artist', 'band'], title: ['titel', 'title', 'album'], year: ['jaar', 'released', 'year'], label: ['label'], catno: ['catalogusnummer', 'catalog#', 'catno', 'cat.nr'], fmt: ['drager', 'format', 'formaat'], barcode: ['barcode', 'ean'], country: ['land', 'country'], genres: ['genres', 'genre'], vinyl: ['kleur vinyl'], folder: ['map', 'collectionfolder', 'folder'], rating: ['waardering', 'rating'], media: ['staat plaat', 'collection media condition', 'media'], sleeve: ['staat hoes', 'collection sleeve condition', 'sleeve'], paid: ['betaald', 'prijs', 'price'], value: ['waarde', 'value'], bought: ['gekocht op'], place: ['gekocht bij'], shelf: ['plek in de kast'], notes: ['notities', 'collection notes', 'notes'], maxp: ['maximumprijs'], added: ['toegevoegd', 'date added'], mbid: ['musicbrainz-id'] };
export const GR = ['M', 'NM', 'VG+', 'VG', 'G+', 'G', 'F', 'P'];
const grade = s => { const m = (s || '').match(/\(([^)]+)\)/)?.[1] || s || ''; return GR.find(g => m.split(/ or /i).map(x => x.trim()).includes(g)) || ''; };
export async function importCsv(text, st) {
  const [H, ...R] = parse(text), hd = H.map(x => x.trim().toLowerCase()), ix = {}; for (const k in MAP) ix[k] = MAP[k].map(n => hd.indexOf(n)).find(i => i >= 0) ?? -1;
  if (ix.artist < 0 || ix.title < 0) throw Error('Het bestand heeft een kolom Artiest en een kolom Titel nodig.'); let n = 0; const fresh = [];
  const have = new Set([...S.recs.values()].map(r => [r.st, r.artist, r.title, r.catno].join('|').toLowerCase()));
  for (const row of R) {
    const g = k => ix[k] < 0 ? '' : (row[ix[k]] || '').trim().replace(/^="?(.*?)"?$/, '$1').replace(/^'(?=[=+\-@])/, ''), artist = g('artist').replace(/ \(\d+\)$/, ''), title = g('title'); if (!artist && !title) continue;
    const key = [st, artist, title, g('catno')].join('|').toLowerCase(); if (have.has(key)) continue; have.add(key);
    let folder = ''; if (g('folder') && g('folder') !== 'Uncategorized') { let f = S.folders.find(x => x.name === g('folder')); if (!f) S.folders.push(f = { id: uid(), name: g('folder') }); folder = f.id; }
    const ff = g('fmt'), fmt = ['LP', '7"', '10"', '12"', 'CD', 'MC', 'Digitaal'].includes(ff) ? ff : /7"/.test(ff) ? '7"' : /10"/.test(ff) ? '10"' : /LP|vinyl/i.test(ff) ? 'LP' : /12"/.test(ff) ? '12"' : /CD/i.test(ff) ? 'CD' : /cass/i.test(ff) ? 'MC' : /file|digi/i.test(ff) ? 'Digitaal' : 'LP';
    const mbid = /^[0-9a-f-]{36}$/.test(g('mbid')) ? g('mbid') : '';
    const r = { id: uid(), st, artist, title, sort: '', year: +(g('year').match(/\d{4}/)?.[0]) || null, label: g('label'), catno: g('catno'), barcode: g('barcode').replace(/\D/g, ''), country: g('country'), fmt, qty: 1, genres: g('genres') ? g('genres').split(/\s*,\s*/) : [], tracks: [], vinyl: g('vinyl') || 'zwart', folder, lists: [], rating: Math.min(5, +g('rating') || 0), media: grade(g('media')), sleeve: grade(g('sleeve')), paid: num(g('paid')), value: num(g('value')), bought: g('bought'), place: g('place'), shelf: g('shelf'), notes: g('notes'), maxp: num(g('maxp')), cf: {}, mbid, added: Date.parse(g('added')) || Date.now() };
    if (r.value != null) r.vhist = [{ d: Date.now(), v: r.value }]; await setCover(r); await saveRec(r); fresh.push(r.id); n++;
  }
  await kv('folders'); return { n, fresh };
}
// Zoekt bij platen zonder gegevens de hoes en nummers op, één voor één.
export let job = null;
export async function enrich(ids, onstep) {
  if (job) return; job = { n: 0, tot: ids.length, hit: 0, stop: false };
  try { for (const id of ids) { if (job.stop) break; const r = S.recs.get(id); if (r) { try { if (await enrichOne(r)) job.hit++; } catch (e) { if (!navigator.onLine) { toast(e.message); break; } } } job.n++; onstep?.(job); } } finally { const j = job; job = null; onstep?.({ ...j, done: true }); }
}
export async function enrichOne(r) {
  let x = null; if (r.mbid || r.did) x = await api.release(r.mbid || 'dg-' + r.did);
  else { const vin = /LP|"/.test(r.fmt), tries = [r.barcode, r.catno && r.catno + ' ' + r.artist, r.artist + ' ' + r.title].filter(Boolean); for (const t of tries) { const { list } = await api.searchReleases(t, { vinyl: vin }); const c = list.find(l => l.title.toLowerCase() === r.title.toLowerCase()) || (t === r.barcode ? list[0] : null); if (c) { x = await api.release(c.mbid); break; } } }
  if (x) { for (const k of ['mbid', 'rgid', 'artistId', 'labelId', 'sort', 'year', 'label', 'catno', 'country', 'barcode']) if (!r[k]) r[k] = x[k]; if (!r.tracks?.length) r.tracks = x.tracks; if (!r.genres?.length) r.genres = x.genres; }
  if (!r.own && r.gen) { const b = await api.coverBlob(r); if (b) await setCover(r, b); }
  await saveRec(r); return !!x;
}
