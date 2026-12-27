// Beeld: hoezen tekenen voor platen zonder afbeelding, kleur uit een hoes halen, en de plaat zelf.
import { saveCover, sigOf } from './db.js';
const PAL = [['#F2B632', '#D7412F', '#17324D', '#F6EBD2'], ['#0F5C5A', '#F0A6B4', '#F7E3C0', '#C2362B'], ['#2B2A6B', '#EE6C4D', '#F4D9C6', '#79B8C8'], ['#E9DCC3', '#3B6E4F', '#E2872F', '#1E2B2A'],
  ['#7A1E3A', '#F3C14B', '#F2E6DC', '#2F6F9F'], ['#B9D3C6', '#1F3A5F', '#E4572E', '#F6E7B9'], ['#1C1B2E', '#B77BD0', '#F5C6A5', '#5BB5A2'], ['#D9502E', '#F8D9B0', '#26413C', '#F2A541']];
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export async function sleeve(artist, title) {
  await document.fonts?.load('800 40px Anybody').catch(() => {});
  const h = hash(artist + '|' + title), R = rng(h), N = 640, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const P = PAL[h % PAL.length], [bg, a, b, d] = P, circ = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  g.fillStyle = bg; g.fillRect(0, 0, N, N);
  const kind = (h >>> 5) % 7;
  if (kind === 0) { const x = N * (.3 + R() * .4), y = N * .62; for (let i = 9; i > 0; i--) circ(x, y, i * 38, [a, b, d][i % 3]); g.fillStyle = bg; g.fillRect(0, y, N, N); }
  else if (kind === 1) { for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const k = [a, b, d, bg][R() * 4 | 0], s = N / 5, x = i * s, y = N - (j + 1) * s; g.fillStyle = [b, d, a, bg][R() * 4 | 0]; g.fillRect(x, y, s, s); g.fillStyle = k; g.beginPath(); const q = R() * 4 | 0, cx = x + (q % 2) * s, cy = y + (q > 1) * s; g.moveTo(cx, cy); g.arc(cx, cy, s, [0, 1, 3, 2][q] * Math.PI / 2, ([0, 1, 3, 2][q] + 1) * Math.PI / 2); g.fill(); } }
  else if (kind === 2) { for (let i = 0; i < 9; i++) { g.fillStyle = [a, b, d][i % 3]; g.beginPath(); const y = N * .34 + i * 52; g.moveTo(0, N); for (let x = 0; x <= N; x += 8) g.lineTo(x, y + Math.sin(x / (70 + i * 9) + i * 1.3 + R() * .01) * (34 - i * 2)); g.lineTo(N, N); g.fill(); } }
  else if (kind === 3) { circ(N * .5, N * .6, N * .3, a); g.globalCompositeOperation = 'multiply'; circ(N * .36, N * .7, N * .24, b); circ(N * .66, N * .72, N * .22, d); g.globalCompositeOperation = 'source-over'; }
  else if (kind === 4) { for (let i = 0; i < 26; i++) { g.fillStyle = [a, d, b][i % 3]; g.save(); g.translate(N * .5, N * 1.02); g.rotate((i - 13) * .13); g.fillRect(-9, -N * (.42 + R() * .3), 18, N); g.restore(); } circ(N * .5, N * 1.02, N * .22, bg); }
  else if (kind === 5) { for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) circ(40 + i * 70, N - 40 - j * 66, 6 + 25 * Math.abs(Math.sin(i * .5 + j * .7 + h % 7)), [a, b, d][(i + j) % 3]); }
  else { g.lineWidth = 22; for (let i = 0; i < 12; i++) { g.strokeStyle = [a, b, d][i % 3]; g.beginPath(); g.arc(N * .92, N * .98, 60 + i * 44, Math.PI, Math.PI * 1.5); g.stroke(); } }
  const lum = x => { const n = parseInt(x.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; };
  const ink = lum(bg) > 140 ? '#16211d' : '#fff7e6'; g.fillStyle = ink; g.textBaseline = 'top';
  let fs = 74; const fit = (t, w) => { do g.font = `800 ${fs}px Anybody, sans-serif`; while (g.measureText(t).width > N - 64 && --fs > 24); };
  g.fillStyle = bg; g.fillRect(0, 0, N, 0); fit(title); const th = fs; 
  g.fillStyle = bg; g.fillRect(0, 0, N, th + 78); g.fillStyle = ink; g.fillText(title, 32, 30); g.font = '600 25px "Hanken Grotesk", sans-serif'; g.fillText(artist, 34, 36 + th);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .9));
}
export async function colorOf(blob) {
  try {
    const url = URL.createObjectURL(blob), im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = 28; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 28, 28); URL.revokeObjectURL(url);
    const d = g.getImageData(0, 0, 28, 28).data, B = new Map();
    for (let i = 0; i < d.length; i += 4) { const [r, gg, b] = [d[i], d[i + 1], d[i + 2]], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0, k = (r >> 5) + '-' + (gg >> 5) + '-' + (b >> 5), w = .25 + sat * (mx / 255) * 1.6, o = B.get(k) || [0, 0, 0, 0, 0]; B.set(k, [o[0] + r * w, o[1] + gg * w, o[2] + b * w, o[3] + w, 0]); }
    const t = [...B.values()].sort((a, b) => b[3] - a[3])[0]; return '#' + t.slice(0, 3).map(v => Math.round(v / t[3]).toString(16).padStart(2, '0')).join('');
  } catch { return '#3c5a52'; }
}
export const inkOn = hex => { const n = parseInt((hex || '#345').slice(1), 16), f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255) > .22 ? '#13201c' : '#fffaf0'; };
export async function setCover(rec, blob) {
  if (!blob) blob = await sleeve(rec.artist || 'Onbekend', rec.title || 'Zonder titel'), rec.gen = true; else rec.gen = false;
  rec.color = await colorOf(blob); const k = 'c-' + rec.id; await saveCover(k, blob, sigOf(rec)); rec.cover = k; return rec;
}
export async function shrink(file, n = 900) {
  const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = Math.min(n, s);
  c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', .86));
}
export const VINYL = { zwart: '#16161a', rood: '#b3202a', oranje: '#e0702a', geel: '#e8c23a', groen: '#2f7a4d', blauw: '#2a55a8', paars: '#6b3f9a', roze: '#e58aa8', wit: '#ece8df', transparant: '#b9c6c9', goud: '#b88a3a' };
// Groeven volgen de echte speelduur: tussen twee nummers zit een zichtbare baan.
export function disc(rec, tracks = [], cover = '') {
  const cd = rec.fmt === 'CD', small = rec.fmt === '7"', col = cd ? '#cfd6da' : VINYL[rec.vinyl] || VINYL.zwart, lab = small ? 25 : 17, inn = lab + 4.5, out = 47.5;
  const tot = tracks.reduce((s, t) => s + (t.len || 21e4), 0); let acc = 0, gaps = '';
  if (!cd) for (const t of tracks.slice(0, -1)) { acc += t.len || 21e4; gaps += `<circle cx="50" cy="50" r="${(out - (out - inn) * acc / tot).toFixed(2)}" class="gap"/>`; }
  const id = 'l' + Math.random().toString(36).slice(2, 8), dark = inkOn(col) !== '#13201c'; let gr = '';
  if (!cd) for (let r = inn; r < out; r += .55) gr += `<circle cx="50" cy="50" r="${r.toFixed(2)}"/>`;
  return `<svg class="disc" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${id}"><circle cx="50" cy="50" r="${cd ? 46 : lab}"/></clipPath></defs><g class="spin"><circle cx="50" cy="50" r="49.5" fill="${col}"/>
<g fill="none" stroke="${dark ? '#fff' : '#000'}" stroke-opacity="${dark ? .07 : .1}" stroke-width=".22">${gr}</g><g fill="none" stroke="${dark ? '#000' : '#fff'}" stroke-opacity=".6" stroke-width=".7">${gaps}</g>
${cover ? `<image href="${cover}" x="${cd ? 4 : 50 - lab}" y="${cd ? 4 : 50 - lab}" width="${cd ? 92 : lab * 2}" height="${cd ? 92 : lab * 2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>` : `<circle cx="50" cy="50" r="${lab}" fill="${rec.color || '#999'}"/>`}
<circle cx="50" cy="50" r="${small ? 8.6 : cd ? 9 : 1}" fill="var(--hole)"/>${small ? '<path d="M50 43.5a6.5 6.5 0 0 1 6.2 4.6l-4 1.2A2.3 2.3 0 0 0 50 47.7zM55.6 53.3a6.5 6.5 0 0 1-7.1 3l1-4a2.3 2.3 0 0 0 2.5-1zM44.4 53.4a6.5 6.5 0 0 1 .9-7.8l2.9 3a2.3 2.3 0 0 0-.3 2.7z" fill="var(--acc)"/>' : ''}</g></svg>`;
}
