// Nu draaien: volgt kant voor kant welk nummer er speelt, en houdt een luisterlogboek bij.
import { S, kv, savePlay, uid, URLS } from './db.js';
import * as api from './api.js';
import { h, ic, mmss, $, toast } from './ui.js';
import { disc } from './art.js';
const DEF = 21e4; let timer, wl;
export const P = () => S.session;
export const sides = r => [...new Set((r.tracks || []).map(t => t.side))];
const tr = p => { const r = S.recs.get(p.rid); return (r?.tracks || []).filter(t => t.side === p.side); };
const len = t => t.len || DEF;
const now = p => p.off + (p.t0 ? Date.now() - p.t0 : 0);
export function where(p) { const T = tr(p); let pos = now(p), i = 0; while (i < T.length && pos >= len(T[i])) pos -= len(T[i++]); const tot = T.reduce((s, t) => s + len(t), 0); return { T, i, pos, tot, frac: tot ? Math.min(1, now(p) / tot) : 0, end: i >= T.length }; }
const payload = (r, t, ts) => ({ ...(ts ? { listened_at: Math.floor(ts / 1000) } : {}), track_metadata: { artist_name: t.a || r.artist, track_name: t.t, release_name: r.title, additional_info: { media_player: 'Now Playing', submission_client: 'Now Playing', ...(r.mbid ? { release_mbid: r.mbid } : {}), ...(t.len ? { duration_ms: t.len } : {}) } } });
function log(r, t, ts) {
  const p = S.session; let e = S.plays.find(x => x.id === p?.id) || { id: p?.id || uid(), rid: r.id, ts, artist: r.artist, title: r.title, tracks: [] };
  e.tracks.push({ t: t.t, ts }); savePlay(e); if (S.set.lb) { S.lbq.push(payload(r, t, ts)); kv('lbq'); flush(); }
}
let flushing = false;
export async function flush() { if (flushing || !S.set.lb || !S.lbq.length || !navigator.onLine) return; flushing = true; try { while (S.lbq.length) { const b = S.lbq.slice(0, 50); await api.listen(S.set.lb, b.length > 1 ? 'import' : 'single', b); S.lbq.splice(0, b.length); await kv('lbq'); } } catch { /* blijft in de wachtrij */ } flushing = false; }
function sync() { // boekt nummers die intussen zijn afgelopen, ook als de app dicht was
  const p = S.session; if (!p) return; const w = where(p), r = S.recs.get(p.rid); if (!r) return stop(); let acc = 0, ch = false;
  w.T.forEach((t, i) => { if (i < w.i && !p.done.includes(p.side + i)) { p.done.push(p.side + i); const base = p.t0 ? p.t0 - p.off : Date.now() - now(p); log(r, t, base + acc); ch = true; } acc += len(t); });
  if (w.end && p.t0) { p.off = w.tot; p.t0 = 0; ch = true; navigator.vibrate?.([80, 60, 80]); }
  const k = p.side + w.i; if (p.t0 && p.ann !== k) { p.ann = k; ch = true; if (S.set.lb && w.T[w.i]) api.listen(S.set.lb, 'playing_now', [payload(r, w.T[w.i])]).catch(() => {}); }
  if (ch) kv('session');
}
async function wake(on) { try { if (on && S.set.wake && !wl && document.visibilityState === 'visible') { wl = await navigator.wakeLock?.request('screen'); wl?.addEventListener('release', () => wl = null); } else if (!on) { await wl?.release(); wl = null; } } catch { } }
export function start(id, side) { const r = S.recs.get(id), s = side || sides(r)[0]; if (S.session?.rid !== id) S.session = { id: uid(), rid: id, side: s, off: 0, t0: Date.now(), done: [], ann: '' }; else if (s !== S.session.side || where(S.session).end) Object.assign(S.session, { side: s, off: 0, t0: Date.now(), ann: '', done: S.session.done.filter(x => !(x.startsWith(s) && /^\d+$/.test(x.slice(s.length)))) }); else S.session.t0 ||= Date.now(); kv('session'); run(); }
export function stop() { S.session = null; kv('session'); clearInterval(timer); timer = 0; wake(false); $('#mini').hidden = true; }
export function toggle() { const p = P(); if (!p) return; if (p.t0) { p.off = now(p); p.t0 = 0; } else { if (where(p).end) p.off = 0; p.t0 = Date.now(); } kv('session'); tick(); }
export function jump(i) { const p = P(), w = where(p); i = Math.max(0, Math.min(i, w.T.length)); // vooruit: het huidige nummer telt mee als het voor de helft gespeeld is
  if (i > w.i) for (let k = w.i; k < i; k++) if ((k > w.i || w.pos < len(w.T[k]) / 2) && !p.done.includes(p.side + k)) p.done.push(p.side + k);
  if (i > w.i && w.pos >= len(w.T[w.i]) / 2 && !p.done.includes(p.side + w.i)) { p.done.push(p.side + w.i); log(S.recs.get(p.rid), w.T[w.i], Date.now() - w.pos); }
  p.off = w.T.slice(0, i).reduce((s, t) => s + len(t), 0); if (p.t0) p.t0 = Date.now(); kv('session'); tick(); }
export const step = d => { const p = P(), w = where(p); jump(d < 0 && w.pos > 5000 ? w.i : w.i + d); };
export function flip() { const p = P(), s = sides(S.recs.get(p.rid)); start(p.rid, s[(s.indexOf(p.side) + 1) % s.length]); }
export function logAll(id) { const r = S.recs.get(id), keep = S.session; S.session = { id: uid() }; let t = Date.now() - r.tracks.reduce((s, x) => s + len(x), 0); if (!r.tracks.length) savePlay({ id: S.session.id, rid: id, ts: Date.now(), artist: r.artist, title: r.title, tracks: [] }); for (const x of r.tracks) { log(r, x, t); t += len(x); } S.session = keep; toast('In je logboek gezet'); }
export function run() { if (!P()) return; clearInterval(timer); timer = setInterval(tick, 500); tick(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && P()) tick(); });
function tick() {
  sync(); const p = P(); if (!p) return; const r = S.recs.get(p.rid), w = where(p), mini = $('#mini'), here = location.hash.startsWith('#/draai'); wake(!!p.t0 && here);
  mini.hidden = here; if (!here) { const c = w.T[w.i]; mini.innerHTML = h`<a href="#/draai"><img src="${URLS.get(r.cover) || ''}" alt=""><span><b>${w.end ? 'Kant ' + p.side + ' is afgelopen' : c?.t || r.title}</b><small>${r.artist}</small></span></a><button class="ib" data-a="ptoggle" aria-label="${p.t0 ? 'Pauzeer' : 'Speel'}">${ic(p.t0 ? 'pauze' : 'play')}</button>`.s; mini.style.setProperty('--f', w.frac * 100 + '%'); return; }
  const D = $('#deck'); if (!D) return; D.classList.toggle('on', !!p.t0); D.classList.toggle('end', w.end);
  // Naald: driehoek tussen draaipunt, middelpunt en straal op de plaat.
  const small = r.fmt === '7"', ri = small ? .56 : .41, rad = p.t0 || p.off ? .95 - (.95 - ri) * w.frac : 1.13, DD = 1.0800 ** 2 + .86 ** 2, L = 1.3, a = 141.5 - Math.acos((DD + L * L - rad * rad) / (2 * Math.sqrt(DD) * L)) * 180 / Math.PI;
  $('#arm').style.transform = `rotate(${(a - 90).toFixed(2)}deg)`;
  const t = w.T[w.i], S2 = sides(r), next = S2[(S2.indexOf(p.side) + 1) % S2.length];
  $('#pt').textContent = w.end ? (S2.length > 1 ? 'Draai om voor ' + name(next) : 'Einde van de plaat') : t.t;
  $('#ps').textContent = w.end ? `${name(p.side)} is afgelopen` : `${mmss(w.pos)} van ${mmss(len(t))}${t.len ? '' : ' (geschat)'}`;
  $('#pp').innerHTML = ic(p.t0 ? 'pauze' : 'play').s; $('#pp').setAttribute('aria-label', p.t0 ? 'Pauzeer' : 'Speel');
  $('#pbar').style.width = (w.end ? 100 : w.pos / len(t) * 100) + '%';
  document.querySelectorAll('#ptl [data-i]').forEach(e => { const on = !w.end && +e.dataset.i === w.i; e.classList.toggle('cur', on); if (on) e.setAttribute('aria-current', 'true'); else e.removeAttribute('aria-current'); });
}
export const name = s => /^[A-Z]{1,2}$/.test(s) ? 'kant ' + s : s === 'Schijf' ? 'de schijf' : s.toLowerCase();
export function view() {
  const p = P(), r = S.recs.get(p.rid), T = tr(p), s = sides(r);
  return h`<section class="pl"><div class="deckw"><div id="deck" class="deck f${r.fmt === '7"' ? '45' : '33'}"><div class="plat"><div class="rec" id="rec"></div></div><div class="arm" id="arm"><i></i></div><b class="pivot"></b></div><div class="plank" aria-hidden="true">NOW PLAYING</div></div>
<div class="plr"><a class="pall" href="#/r/${r.id}">${r.artist}, <span>${r.title}</span></a><h1 id="pt" aria-live="polite"></h1><p id="ps" class="mut tn"></p><div class="pbar"><i id="pbar"></i></div>
<div class="ctl"><button class="ib" data-a="pstep" data-d="-1" aria-label="Vorig nummer">${ic('vorige')}</button><button class="pbig" id="pp" data-a="ptoggle"></button><button class="ib" data-a="pstep" data-d="1" aria-label="Volgend nummer">${ic('volgende')}</button>${s.length > 1 ? h`<button class="btn" data-a="pflip">${ic('draai')}Draai om</button>` : ''}</div>
${s.length > 1 ? h`<div class="seg" role="group" aria-label="Kant">${s.map(x => h`<button data-a="pside" data-s="${x}" aria-pressed="${String(x === p.side)}">${/^[A-Z]{1,2}$/.test(x) ? 'Kant ' + x : x}</button>`)}</div>` : ''}
<ol id="ptl" class="tl">${T.map((t, i) => h`<li><button data-a="pjump" data-i="${i}"><span class="tn">${t.p}</span><b>${t.t}</b><span class="tn">${t.len ? mmss(t.len) : ''}</span></button></li>`)}</ol>
<div class="btns"><button class="btn" data-a="apple" data-id="${r.id}">${ic('muziek')}Luister in Apple Music</button><button class="btn" data-a="pstop">Leg de plaat terug</button></div></div></section>`;
}
export function mount() { const r = S.recs.get(P().rid); $('#rec').innerHTML = disc(r, tr(P()), URLS.get(r.cover)); run(); }
