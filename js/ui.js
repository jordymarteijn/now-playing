export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const out = v => v == null || v === false || v === true ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : esc(v);
export const h = (s, ...v) => new Raw(s.reduce((a, x, i) => a + x + (i < v.length ? out(v[i]) : ''), ''));
const I = {
  bak: '<path d="M4 9.5h16l-1.4 10H5.4z"/><path d="M6 9V6.8h12V9M8 6.500V4.500h8v2"/>', hart: '<path d="M12 20s-7.500-4.700-7.500-10.200A4.200 4.200 0 0 1 12 7.300a4.200 4.200 0 0 1 7.500 2.500C19.500 15.300 12 20 12 20z"/>', zoek: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  plaat: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.200"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>', meer: '<path d="M4 7h16M4 12h16M4 17h16"/>', plus: '<path d="M12 5v14M5 12h14"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  scan: '<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M8 8.500v7M11 8.500v7M13.500 8.500v7M16 8.500v7"/>', terug: '<path d="m14.500 5-7 7 7 7"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', dots: '<g fill="currentColor" stroke="none"><circle cx="5.500" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="18.500" cy="12" r="1.600"/></g>',
  raster: '<path d="M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"/>', lijst: '<path d="M4 6h3M10 6h10M4 12h3M10 12h10M4 18h3M10 18h10"/>', kast: '<path d="M3.500 20h17M6 20V5M9 20V5M12 20V5M15 20V5M6 5h9M17 19.500 20 6"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>', sorteer: '<path d="M8 5v14m0 0-3.500-3.500M8 19l3.500-3.500M16 19V5m0 0-3.500 3.500M16 5l3.500 3.500"/>',
  play: '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>', pauze: '<path d="M8.500 6v12M15.500 6v12" stroke-width="3"/>', volgende: '<path d="M6 6v12l8.500-6zM18 6v12" />', vorige: '<path d="M18 6v12l-8.500-6zM6 6v12"/>', draai: '<path d="M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2M19 4.500V9h-4.500M5 19.500V15h4.500"/>', dobbel: '<rect x="4.500" y="4.500" width="15" height="15" rx="3.500"/><g fill="currentColor" stroke="none"><circle cx="9" cy="9" r="1.400"/><circle cx="15" cy="15" r="1.400"/><circle cx="12" cy="12" r="1.400"/></g>',
  map: '<path d="M3.500 18.500v-12h6l2 2.500h9v9.500z"/>', stat: '<path d="M5 20v-7M10 20V5M15 20v-9M20 20v-5"/>', geld: '<path d="M3.500 12.500 12 4h7.500v7.500L11 20z"/><circle cx="15.500" cy="8.500" r="1.300"/>', oor: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3.500v6H5.500A1.500 1.500 0 0 1 4 18.500zM20 14h-3.500v6h2a1.500 1.500 0 0 0 1.500-1.500z"/>', tandwiel: '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v3M12 17.500v3M3.500 12h3M17.500 12h3M6 6l2.100 2.100M15.900 15.900 18 18M18 6l-2.100 2.100M8.100 15.900 6 18"/>', pen: '<path d="m5 19 1-4L16 5l3 3L9 18z"/>', link: '<path d="M9 6H5v13h13v-4M13 5h6v6M19 5l-9 9"/>', camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>', ster: '<path d="m12 4 2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>', muziek: '<path d="M9 17.500V6l10-2v11.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>'
};
export const ic = n => raw(`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`);
export const eur = v => v == null || v === '' || isNaN(v) ? '' : (+v).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR', maximumFractionDigits: v % 1 ? 2 : 0 });
export const dt = (t, o = { day: 'numeric', month: 'short', year: 'numeric' }) => t ? new Date(t).toLocaleDateString('nl-NL', o) : '';
export const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const num = v => { const n = parseFloat(String(v ?? '').replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isNaN(n) ? null : n; };
export const plural = (n, a, b) => `${n.toLocaleString('nl-NL')} ${n === 1 ? a : b}`;
let tt;
export function toast(m, act) { const t = $('#toast'); t.innerHTML = h`<span>${m}</span>${act ? h`<button type="button">${act[0]}</button>` : ''}`.s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 6500 : 3200); if (act) $('button', t).onclick = () => { t.classList.remove('on'); act[1](); }; const d = $$('dialog[open]').pop(); (d || document.body).append(t); }
export function sheet(title, body, { wide, onclose, cls = '' } = {}) {
  const d = document.createElement('dialog'); d.className = 'sheet ' + cls + (wide ? ' wide' : '');
  d.innerHTML = h`<header><h2>${title}</h2><button type="button" class="ib" data-close aria-label="Sluiten">${ic('x')}</button></header><div class="sb">${body}</div>`.s;
  document.body.append(d); d.showModal();
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.addEventListener('close', () => { const t = $('#toast'); if (d.contains(t)) document.body.append(t); d.remove(); onclose?.(); });
  return d;
}
export const ask = (title, text, ok, danger) => new Promise(r => { let v = false; const d = sheet(title, h`<p>${text}</p><div class="btns"><button type="button" class="btn ${danger ? 'bad' : 'pri'}" data-ok>${ok}</button><button type="button" class="btn" data-close>Annuleer</button></div>`, { onclose: () => r(v) }); $('[data-ok]', d).onclick = () => { v = true; d.close(); }; });
export const prompt1 = (title, lab, val = '', ok = 'Bewaar') => new Promise(r => { let v = null; const d = sheet(title, h`<form method="dialog"><label class="f"><span>${lab}</span><input name="v" value="${val}" required autocomplete="off"></label><div class="btns"><button class="btn pri">${ok}</button></div></form>`, { onclose: () => r(v) }); $('form', d).onsubmit = () => { v = $('input', d).value.trim() || null; }; $('input', d).select(); });
export const menu = (title, items) => { const d = sheet(title, h`<div class="menu">${items.filter(Boolean).map((i, n) => h`<button type="button" data-n="${n}" class="${i.bad ? 'bad' : ''}" ${i.on != null ? raw(`aria-pressed="${!!i.on}"`) : ''}>${i.ic ? ic(i.ic) : ''}<span>${i.t}</span>${i.on ? ic('check') : ''}</button>`)}</div>`); $('.menu', d).onclick = e => { const b = e.target.closest('[data-n]'); if (b) { d.close(); items.filter(Boolean)[b.dataset.n].f(); } }; };
// Titels vullen de regel: korte titels worden breed gezet, lange smal.
export function fit(root = document) {
  for (const el of $$('[data-fit]', root)) {
    const w = el.clientWidth; if (!w) continue; const max = +el.dataset.fit; el.style.whiteSpace = 'nowrap'; el.style.fontSize = max + 'px';
    if (document.documentElement.dataset.label === 'hout') { // Garamond heeft geen breedte-as: schaal het corps
      el.style.fontVariationSettings = ''; const big = max * 1.16; el.style.fontSize = big + 'px'; const k = w / el.scrollWidth; if (k < 1) { if (k > .56) el.style.fontSize = big * k * .99 + 'px'; else { el.style.whiteSpace = ''; el.style.fontSize = max * (el.closest('.ct') ? .62 : el.textContent.length > 44 ? .66 : .82) + 'px'; } } continue; }
    let lo = 50, hi = 150; const set = v => { el.style.fontVariationSettings = `"wdth" ${v}`; return el.scrollWidth <= w + 1; };
    if (set(hi)) continue;
    if (!set(lo)) { el.style.whiteSpace = ''; const l = el.textContent.length; el.style.fontVariationSettings = `"wdth" ${l > 34 ? 62 : 74}`; el.style.fontSize = max * (l > 44 ? .62 : .78) + 'px'; continue; }
    for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; set(m) ? lo = m : hi = m; } set(lo);
  }
}
