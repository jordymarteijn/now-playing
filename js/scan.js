import { $, sheet, h, ic } from './ui.js';
let zx;
async function zxing() { if (!zx) zx = (async () => { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/zxing.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); await ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => new URL('lib/' + f, document.baseURI).href }, fireImmediately: true }); return ZXingWASM; })().catch(e => { zx = null; throw e; }); return zx; }
export const okEan = s => { if (!/^(\d{8}|\d{12,13})$/.test(s)) return false; const d = [...s].map(Number), c = d.pop(); return (10 - d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === c; };
export async function decode(src) { const Z = await zxing(), r = await Z.readBarcodes(src, { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryHarder: true, maxNumberOfSymbols: 1 }); return r.find(x => x.isValid !== false && x.text)?.text.replace(/\D/g, '') || null; }
const pixels = (src, x, y, w, H, max) => { const k = Math.min(1, max / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(H * k); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x, y, w, H, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); };
export async function decodePhoto(file) { // foto's van 12 megapixel eerst verkleinen; daarna ook het midden groter bekijken
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), { width: w, height: H } = b;
  for (const [x, y, a, c, m] of [[0, 0, w, H, 2000], [0, 0, w, H, 1100], [w * .2, H * .2, w * .6, H * .6, 2200]]) { const t = await decode(pixels(b, x, y, a, c, m)); if (t) return t; } return null;
}
export function scan(onCode) {
  let stream, track, stop = false, done = false, zoom = 0;
  const d = sheet('Scan een barcode', h`<div class="cam"><video playsinline muted autoplay></video><i></i><p id="cs" role="status">Camera wordt gestart…</p><div class="cb"><button type="button" data-z hidden>2×</button><button type="button" data-l hidden aria-pressed="false">Lamp</button></div></div>
<p class="mut cam-t">Houd je telefoon op ongeveer 20 cm, met de streepjes scherp in het kader.</p><div class="btns"><label class="btn">${ic('camera')}Maak of kies een foto<input type="file" accept="image/*" hidden></label></div>
<form class="inl"><input name="c" inputmode="numeric" placeholder="Of typ het nummer onder de streepjes" aria-label="Barcodenummer" autocomplete="off"><button class="btn pri">Zoek</button></form>`, { onclose: () => { stop = true; stream?.getTracks().forEach(t => t.stop()); } });
  const v = $('video', d), msg = t => { $('#cs', d).textContent = t; }, zb = $('[data-z]', d), lb = $('[data-l]', d);
  const hit = c => { if (done) return; done = true; navigator.vibrate?.(60); d.close(); onCode(c); };
  $('form', d).onsubmit = e => { e.preventDefault(); const c = e.target.c.value.replace(/\D/g, ''); if (c.length >= 8) hit(c); else msg('Een barcode heeft minstens 8 cijfers.'); };
  $('input[type=file]', d).onchange = async e => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; msg('Foto wordt bekeken…'); const c = await decodePhoto(f).catch(() => null); c ? hit(c) : msg('Geen barcode gevonden in de foto. Maak hem recht en scherp, of typ het nummer.'); };
  const HD = { width: { ideal: 3840 }, height: { ideal: 2160 } }, open = c => navigator.mediaDevices.getUserMedia({ video: { ...HD, ...c } });
  const setZoom = async z => { try { await track.applyConstraints({ advanced: [{ zoom: z }] }); zoom = z; zb.textContent = z + '×'; } catch { } };
  async function use(s) {
    stream = s; track = s.getVideoTracks()[0]; v.srcObject = s; await v.play().catch(() => {}); const k = track.getCapabilities?.() || {};
    if (k.focusMode?.includes?.('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (k.zoom?.max >= 2) { zb.hidden = false; await setZoom(2); zb.onclick = () => setZoom(zoom >= Math.min(4, Math.floor(k.zoom.max)) ? Math.max(1, k.zoom.min) : zoom + 1); }
    lb.hidden = !k.torch; lb.onclick = async () => { const on = lb.getAttribute('aria-pressed') !== 'true'; try { await track.applyConstraints({ advanced: [{ torch: on }] }); lb.setAttribute('aria-pressed', on); } catch { } };
  }
  (async () => {
    try { stream = await open({ facingMode: { ideal: 'environment' } }); } catch { return msg('Geen toegang tot de camera. Maak een foto of typ het nummer.'); }
    if (stop) return stream.getTracks().forEach(t => t.stop());
    // Toestellen met meer lenzen: de gecombineerde camera schakelt van dichtbij zelf naar de macrolens.
    try { const m = (await navigator.mediaDevices.enumerateDevices()).find(x => x.kind === 'videoinput' && /back|achter|rear/i.test(x.label) && /triple|dual|dri(e|evoudig)|dubbel|tweevoudig/i.test(x.label)); if (m && m.deviceId !== stream.getVideoTracks()[0].getSettings().deviceId) { const old = stream; old.getTracks().forEach(t => t.stop()); stream = await open({ deviceId: { exact: m.deviceId } }).catch(() => open({ facingMode: { ideal: 'environment' } })); } } catch { }
    if (stop) return stream.getTracks().forEach(t => t.stop());
    await use(stream); msg('Houd de barcode in het kader');
    let bd = null; try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) bd = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }); } catch { }
    const seen = new Map(), t0 = Date.now(); let n = 0, bad = 0, hint = false;
    while (!stop) {
      if (v.videoWidth && v.readyState >= 2) { let t = null;
        try {
          if (bd && n % 2) t = (await bd.detect(v).catch(() => { bd = null; return []; }))?.[0]?.rawValue;
          if (!t) { // alleen het zichtbare midden, op volle scherpte
            const W = v.videoWidth, H = v.videoHeight, k = Math.max(v.clientWidth / W, v.clientHeight / H) || 1, f = n % 3 === 2 ? .55 : .92, w = Math.min(W, v.clientWidth / k) * f, hh = Math.min(H, v.clientHeight / k) * (f * .75);
            t = await decode(pixels(v, (W - w) / 2, (H - hh) / 2, w, hh, 1600)); }
          bad = 0;
        } catch { if (++bad > 4) { msg('De scanner kon niet laden. Maak een foto of typ het nummer.'); break; } }
        n++; if (t && okEan(t)) { const c = (seen.get(t) || 0) + 1; if (c > 1) return hit(t); seen.set(t, c); msg('Bijna, houd stil…'); }
        if (!hint && Date.now() - t0 > 7000) { hint = true; msg(zb.hidden ? 'Lukt het niet? Maak er een foto van.' : 'Lukt het niet? Zoom in of maak een foto.'); } }
      await new Promise(r => setTimeout(r, 60));
    }
  })();
}
