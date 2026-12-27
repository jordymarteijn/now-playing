// Muziekgegevens uit open bronnen: MusicBrainz, Cover Art Archive, Wikipedia en Apple's openbare catalogus.
import { S, get, put } from './db.js';
const MB = 'https://musicbrainz.org/ws/2/', CAA = 'https://coverartarchive.org/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let chain = Promise.resolve(), last = 0;
export class NetError extends Error {}

async function raw(url, tries = 9) {
  for (let i = 0; ; i++) {
    let r = null;
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
    try { r = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/json' } }); } catch { /* netwerkfout of time-out */ } finally { clearTimeout(t); }
    if (r?.ok) return r.json();
    if (r && r.status !== 503 && r.status !== 429 && r.status < 500) throw new NetError(r.status === 404 ? 'Niet gevonden.' : 'De muziekdatabase gaf fout ' + r.status + '.');
    if (i >= tries - 1 || !navigator.onLine) throw new NetError(navigator.onLine ? 'De muziekdatabase is nu druk. Probeer het over een minuut opnieuw.' : 'Je bent offline. Eerder bekeken pagina\'s en je collectie werken wel.');
    if (!r && i >= 2) throw new NetError('De muziekdatabase is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.');
    await sleep(1100 + i * 250); // bij drukte wijst MusicBrainz willekeurig verzoeken af; rustig herhalen helpt
  }
}
// MusicBrainz staat gemiddeld één verzoek per seconde toe: alles gaat door één rij.
function queued(url) {
  const p = chain.then(async () => { const w = last + 1100 - Date.now(); if (w > 0) await sleep(w); last = Date.now(); try { return await raw(url); } finally { last = Date.now(); } });
  chain = p.catch(() => {}); return p;
}
async function cached(url, { days = 30, force = false, mb = true } = {}) {
  const c = await get('cache', url).catch(() => null);
  if (c && !force && Date.now() - c.t < days * 864e5) return c.d;
  try { const d = await (mb ? queued(url) : raw(url, 2)); put('cache', { u: url, t: Date.now(), d }).catch(() => {}); return d; }
  catch (e) { if (c) return c.d; throw e; }
}
const q = (path, p, o) => cached(MB + path + '?' + new URLSearchParams({ ...p, fmt: 'json' }), o);
const lu = s => s.replace(/([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)/g, '\\$1');
const terms = (s, f) => s.trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).map(w => '(' + f.map(x => `${x}:${lu(w)}`).join(' OR ') + ')').join(' AND ');

export const isVinyl = f => /vinyl|shellac|flexi/i.test(f || '');
export function fmtOf(media = []) {
  const f = media.map(m => m.format || '').find(isVinyl) || media.map(m => m.format || '').find(Boolean) || '', n = isVinyl(f) ? media.filter(m => isVinyl(m.format)).length : media.length; // een box met lp's en cd's telt alleen de lp's
  if (/7"/.test(f)) return ['7"', n]; if (/10"/.test(f)) return ['10"', n];
  if (isVinyl(f)) return [media[0]?.['track-count'] <= 3 && /12"/.test(f) && n === 1 ? '12"' : 'LP', n];
  if (/cd/i.test(f)) return ['CD', n]; if (/cassette/i.test(f)) return ['MC', n]; if (/digital/i.test(f)) return ['Digitaal', n];
  return [f || 'Onbekend', n];
}
export const credit = ac => (ac || []).map(a => (a.name || a.artist?.name) + (a.joinphrase || '')).join('');
const yr = d => +(d || '').slice(0, 4) || null;
export function slim(r) { // release -> compacte vorm
  const li = r['label-info']?.[0], [fmt, qty] = fmtOf(r.media), rg = r['release-group'];
  return { mbid: r.id, rgid: rg?.id, title: r.title, dis: r.disambiguation || '', artist: credit(r['artist-credit']), artistId: r['artist-credit']?.[0]?.artist?.id,
    sort: r['artist-credit']?.[0]?.artist?.['sort-name'] || '', year: yr(r.date), oyear: yr(rg?.['first-release-date']), country: r.country || '', barcode: r.barcode || '', label: li?.label?.name || '', labelId: li?.label?.id, catno: li?.['catalog-number'] || '',
    fmt, qty, mfmt: r.media?.[0]?.format || '', type: rg?.['primary-type'] || '' };
}
export async function searchReleases(s, { vinyl, mode } = {}) {
  let Q; const digits = s.replace(/[\s-]/g, '');
  if (mode === 'catno') Q = `catno:"${lu(s)}" OR catno:${lu(digits)}`;
  else if (/^\d{8,14}$/.test(digits)) { const b = digits.replace(/^0+/, ''); Q = [...new Set([digits, b, '0' + b, '00' + b])].map(x => 'barcode:' + x).join(' OR '); }
  else Q = terms(s, ['release', 'artist', 'label', 'catno']);
  const ean = mode !== 'catno' && /^\d{8,14}$/.test(digits); if (ean) vinyl = false; if (vinyl) Q = `(${Q}) AND format:*vinyl*`;
  const d = await q('release', { query: Q, limit: 100 }, { days: 7 });
  return { list: (d.releases || []).map(slim), count: d.count || 0, ean };
}
export const searchAlbums = async s => ((await q('release-group', { query: terms(s, ['releasegroup', 'artist']), limit: 50 }, { days: 7 }))['release-groups'] || []).map(albumSlim);
export const albumSlim = g => ({ rgid: g.id, title: g.title, artist: credit(g['artist-credit']), artistId: g['artist-credit']?.[0]?.artist?.id, sort: g['artist-credit']?.[0]?.artist?.['sort-name'] || '', year: yr(g['first-release-date']), type: g['primary-type'] || 'Overig', sec: g['secondary-types'] || [] });
export const searchArtists = async s => (await q('artist', { query: terms(s, ['artist', 'alias']), limit: 30 }, { days: 7 })).artists || [];
export const searchLabels = async s => (await q('label', { query: terms(s, ['label', 'alias']), limit: 30 }, { days: 7 })).labels || [];

const topGenres = (...xs) => { for (const x of xs) if (x?.length) return [...x].sort((a, b) => b.count - a.count).slice(0, 4).map(g => g.name); return []; };
export async function release(id, o) {
  if (id.startsWith('dg-')) return dgRelease(id.slice(3), o);
  const r = await q('release/' + id, { inc: 'recordings+artist-credits+labels+release-groups+media+genres+url-rels' }, o);
  const x = slim(r); x.genres = topGenres(r['release-group']?.genres, r.genres, r['artist-credit']?.[0]?.artist?.genres); x.tracks = [];
  for (const m of r.media || []) for (const t of m.tracks || []) {
    const num = String(t.number || t.position), v = num.match(/^([A-Z]{1,2})\d*$/i);
    x.tracks.push({ p: num, side: v ? v[1].toUpperCase() : (r.media.length > 1 ? 'Schijf ' + m.position : 'Schijf'), t: t.title, len: t.length || t.recording?.length || 0, a: credit(t['artist-credit']) !== x.artist ? credit(t['artist-credit']) : '' });
  }
  x.packaging = r.packaging || ''; x.status = r.status || ''; return x;
}
export async function album(id, o) {
  const g = await q('release-group/' + id, { inc: 'artist-credits+genres' }, o), a = albumSlim(g);
  a.genres = topGenres(g.genres);
  const d = await q('release', { 'release-group': id, inc: 'media+labels+artist-credits', limit: 100 }, o);
  a.rels = (d.releases || []).map(slim).sort((x, y) => (x.year || 9999) - (y.year || 9999)); a.more = (d['release-count'] || 0) - a.rels.length;
  return a;
}
async function wiki(rels) {
  const wd = rels?.find(r => r.type === 'wikidata')?.url?.resource?.match(/Q\d+/)?.[0]; if (!wd) return {};
  try {
    const e = (await cached(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${wd}&props=claims|sitelinks&format=json&origin=*`, { mb: false, days: 90 })).entities[wd];
    const pics = ['P18', 'P154'].flatMap(p => (e.claims?.[p] || []).map(c => c.mainsnak?.datavalue?.value)).filter(Boolean).slice(0, 6).map(f => 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(f) + '?width=900');
    const out = { pics };
    for (const l of ['nl', 'en']) { const s = e.sitelinks?.[l + 'wiki']?.title; if (!s) continue;
      const d = await cached(`https://${l}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(s.replace(/ /g, '_'))}`, { mb: false, days: 90 }).catch(() => null);
      if (d?.extract) { out.bio = d.extract; out.url = d.content_urls?.desktop?.page; break; } }
    return out;
  } catch { return {}; }
}
export async function artist(id, o) {
  const a = await q('artist/' + id, { inc: 'url-rels+genres' }, o); let g = [], n = 1;
  for (let off = 0; off < n && off < 700; off += 100) { const d = await q('release-group', { artist: id, inc: 'artist-credits', limit: 100, offset: off }, o); n = d['release-group-count']; g.push(...d['release-groups']); }
  return { id, name: a.name, dis: a.disambiguation || '', area: a.area?.name || '', from: yr(a['life-span']?.begin), to: a['life-span']?.ended ? yr(a['life-span']?.end) : null, genres: topGenres(a.genres), albums: g.map(albumSlim), wiki: await wiki(a.relations) };
}
export async function label(id, o) {
  const a = await q('label/' + id, { inc: 'url-rels' }, o), d = await q('release', { label: id, inc: 'artist-credits+media+labels+release-groups', limit: 100 }, o);
  return { id, name: a.name, dis: a.disambiguation || '', area: a.area?.name || '', from: yr(a['life-span']?.begin), rels: d.releases.map(slim), count: d['release-count'], wiki: await wiki(a.relations) };
}
export async function gallery(mbid) {
  const d = await cached(CAA + 'release/' + mbid, { mb: false, days: 90 });
  const NL = { Front: 'Voorkant', Back: 'Achterkant', Booklet: 'Boekje', Medium: 'Label', Spine: 'Rug', Tray: 'Binnenkant', Sticker: 'Sticker', Liner: 'Binnenhoes', Poster: 'Poster', Obi: 'Obi' };
  return d.images.map(i => ({ th: https(i.thumbnails['250'] || i.thumbnails.small), big: https(i.thumbnails['1200'] || i.thumbnails['500'] || i.thumbnails.large || i.image), t: (i.types || []).map(t => NL[t] || t).join(', ') }));
}
const https = u => u.replace(/^http:/, 'https:');
export const coverUrl = (x, s = 250) => x.thumb && !x.mbid ? (s > 250 ? x.dimg || x.thumb : x.thumb) : x.mbid ? `${CAA}release/${x.mbid}/front-${s}` : x.rgid ? `${CAA}release-group/${x.rgid}/front-${s}` : '';
export const rgCover = (id, s = 250) => `${CAA}release-group/${id}/front-${s}`;

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/^the /, '').replace(/[^a-z0-9]/g, '');
export async function apple(x) { // zoek hetzelfde album in Apple Music: eerst op barcode, dan op naam, dan in alle albums van de artiest
  const it = p => cached('https://itunes.apple.com/' + p, { mb: false, days: 60 }).then(d => (d.results || []).filter(r => r.collectionName));
  const A = norm(x.artist), T = norm(x.title), art = r => { const a = norm(r.artistName); return A && a && (a.includes(A) || A.includes(a)); };
  const pick = l => { l = l.filter(art); return l.find(r => norm(r.collectionName) === T) || (T.length > 3 && l.find(r => norm(r.collectionName).startsWith(T))) || null; };
  if (x.barcode) { const m = pick(await it('lookup?' + new URLSearchParams({ upc: x.barcode.replace(/^0+/, ''), entity: 'album', country: 'nl' })).catch(() => [])); if (m) return m; }
  const l = await it('search?' + new URLSearchParams({ term: `${x.artist} ${x.title}`, entity: 'album', country: 'nl', limit: 25 })), m = pick(l); if (m) return m;
  const id = l.find(r => norm(r.artistName) === A)?.artistId;
  return id ? pick(await it('lookup?' + new URLSearchParams({ id, entity: 'album', country: 'nl', limit: 200 }))) : null;
}
export const appleUpc = async c => (await cached('https://itunes.apple.com/lookup?' + new URLSearchParams({ upc: c, entity: 'album', country: 'nl' }), { mb: false, days: 60 }).catch(() => null))?.results?.find(r => r.collectionName) || null;
export async function coverBlob(x) {
  const c = []; if (x.mbid) c.push(`${CAA}release/${x.mbid}/front-500`); if (x.rgid) c.push(rgCover(x.rgid, 500));
  const grab = async u => { try { const r = await fetch(u); if (!r.ok) return null; const b = await r.blob(); return b.type.startsWith('image/') || b.size > 2000 ? b : null; } catch { return null; } };
  if (!x.mbid && x.dimg) c.unshift('https://wsrv.nl/?' + new URLSearchParams({ url: x.dimg, w: 600, output: 'jpg', q: 86 })); // Discogs staat zelf geen ophalen door apps toe
  for (const u of c) { const b = await grab(u); if (b) return b; }
  const a = await apple(x).catch(() => null);
  return a?.artworkUrl100 ? grab(a.artworkUrl100.replace(/\d+x\d+bb/, '600x600bb')) : null;
}
export async function listen(token, type, payload) {
  const r = await fetch('https://api.listenbrainz.org/1/submit-listens', { method: 'POST', headers: { Authorization: 'Token ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ listen_type: type, payload }) });
  if (!r.ok) throw new NetError('ListenBrainz gaf fout ' + r.status + '.');
}
export async function lbCheck(token) { const r = await fetch('https://api.listenbrainz.org/1/validate-token', { headers: { Authorization: 'Token ' + token } }); const d = await r.json(); return d.valid ? d.user_name : null; }

// ---------- Discogs (optioneel, met een gratis persoonlijk token) ----------
async function dg(path, p = {}, { days = 7, force } = {}) {
  const url = 'https://api.discogs.com/' + path + '?' + new URLSearchParams(p), c = await get('cache', url).catch(() => null);
  if (c && !force && Date.now() - c.t < days * 864e5) return c.d;
  let r = null; const tk = S.set.dg;
  for (const go of [() => fetch(url, { headers: { Authorization: 'Discogs token=' + tk } }), () => fetch(url + '&token=' + encodeURIComponent(tk))]) { try { r = await go(); break; } catch { /* sommige browsers mogen de koptekst niet meesturen */ } }
  if (r?.ok) { const d = await r.json(); put('cache', { u: url, t: Date.now(), d }).catch(() => {}); return d; }
  if (c) return c.d;
  throw new NetError(!r ? 'Discogs geeft geen antwoord. Controleer je verbinding en je Discogs-token bij Instellingen.' : r.status === 401 ? 'Discogs accepteert je token niet. Maak een nieuw token en vul het in bij Instellingen.' : r.status === 429 ? 'Discogs vraagt even rust. Probeer het over een minuut opnieuw.' : 'Discogs gaf fout ' + r.status + '.');
}
const dname = n => (n || '').replace(/ \(\d+\)$/, '').replace(/\*$/, '');
const COLORS = [[/\b(red|ruby)\b/i, 'rood'], [/orange/i, 'oranje'], [/yellow/i, 'geel'], [/green/i, 'groen'], [/blue/i, 'blauw'], [/purple|violet/i, 'paars'], [/pink|magenta/i, 'roze'], [/white|cream/i, 'wit'], [/clear|transparent/i, 'transparant'], [/gold/i, 'goud']];
function dfmt(F = []) { const f = F.find(x => /vinyl|shellac|flexi/i.test(x.name)) || F[0] || {}, D = (f.descriptions || []).join(' '), n = +f.qty || 1, t = f.text || '';
  const fmt = /vinyl|shellac|flexi/i.test(f.name || '') ? /7"/.test(D) ? '7"' : /10"/.test(D) ? '10"' : /LP/.test(D) ? 'LP' : /12"/.test(D) ? '12"' : 'LP' : /CD/i.test(f.name || '') ? 'CD' : /cass/i.test(f.name || '') ? 'MC' : /file/i.test(f.name || '') ? 'Digitaal' : f.name || 'LP';
  return { fmt, qty: n, mfmt: f.name || '', dis: t, vinyl: COLORS.find(c => c[0].test(t))?.[1] || 'zwart' }; }
export async function searchDiscogs(s, { vinyl, mode, ean } = {}) {
  const base = { type: 'release', per_page: 50 }, z = s.replace(/\D/g, ''); if (vinyl && !ean) base.format = 'Vinyl'; let l = [];
  for (const p of ean ? [...new Set([z, z.replace(/^0+/, '')])].map(barcode => ({ barcode })) : [mode === 'catno' ? { catno: s } : { q: s }]) { l = (await dg('database/search', { ...base, ...p })).results || []; if (l.length) break; }
  return l.map(r => { const i = r.title.indexOf(' - '), f = dfmt(r.formats || [{ name: r.format?.[0], descriptions: r.format }]); return { mbid: '', did: r.id, artist: i < 0 ? '' : r.title.slice(0, i).split(', ').map(dname).join(', '), title: i < 0 ? r.title : r.title.slice(i + 3), year: +r.year || null, land: r.country || '', label: r.label?.[0] || '', catno: r.catno || '', thumb: r.thumb || '', dimg: r.cover_image || '', ...f }; });
}
const secs = d => (d || '').split(':').reduce((a, x) => a * 60 + (+x || 0), 0) * 1000;
async function dgRelease(id, o) {
  const r = await dg('releases/' + id, { curr_abbr: 'EUR' }, { days: 30, ...o }), ac = a => (a || []).map((x, i, A) => (dname(x.anv || x.name)) + (i < A.length - 1 ? (/^[,;]/.test(x.join || ',') ? '' : ' ') + (x.join || ',') + ' ' : '')).join(''), li = r.labels?.[0] || {}, im = r.images?.find(x => x.type === 'primary') || r.images?.[0], tracks = [];
  const add = t => { if (t.type_ === 'heading') return; if (t.sub_tracks?.length && !t.position) return t.sub_tracks.forEach(add); const p = t.position || String(tracks.length + 1), v = p.match(/^([A-Z]{1,2})\d*[a-z]?$/), cd = p.match(/^(?:CD)?(\d+)[-.]\d+/); tracks.push({ p, side: v ? v[1] : cd ? 'Schijf ' + cd[1] : 'Schijf', t: t.title, len: secs(t.duration), a: t.artists ? ac(t.artists) : '' }); };
  (r.tracklist || []).forEach(add); const a0 = r.artists?.[0];
  return { mbid: '', did: r.id, rgid: '', artist: ac(r.artists), sort: '', title: r.title, year: r.year || null, oyear: null, land: r.country || '', country: '', label: dname(li.name), catno: li.catno === 'none' ? '' : li.catno || '', barcode: (r.identifiers || []).find(x => x.type === 'Barcode')?.value.replace(/\D/g, '') || '', genres: [...(r.styles || []), ...(r.genres || [])].slice(0, 4).map(g => g.toLowerCase()), tracks, thumb: im?.uri150 || r.thumb || '', dimg: im?.uri || '', ...dfmt(r.formats) };
}
// Koppelt een Discogs-plaat aan hetzelfde album in MusicBrainz, voor hoes, artiestpagina en andere persingen.
export async function linkAlbum(r) { const l = await searchAlbums(r.artist + ' ' + r.title.replace(/\(.*?\)/g, '')), g = l.find(x => norm(x.title) === norm(r.title) && norm(x.artist) === norm(r.artist)); if (g) Object.assign(r, { rgid: g.rgid, artistId: g.artistId, sort: g.sort, oyear: g.year }); return !!g; }
export const market = id => dg('marketplace/stats/' + id, { curr_abbr: 'EUR' }, { days: .5 });
export async function dgCheck(token) { const old = S.set.dg; S.set.dg = token; try { return (await dg('oauth/identity', {}, { force: true })).username; } finally { S.set.dg = old; } }
