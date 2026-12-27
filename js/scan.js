import { $, sheet, h, ic } from './ui.js';
let zx;
async function zxing() { if (!zx) zx = (async () => { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/zxing.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); await ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => new URL('lib/' + f, document.baseURI).href }, fireImmediately: true }); return ZXingWASM; })().catch(e => { zx = null; throw e; }); return zx; }
export const okEan = s => { if (!/^(\d{8}|\d{12,13})$/.test(s)) return false; const d = [...s].map(Number), c = d.pop(); return (10 - d.reverse().reduce((a, x, i) => a + x * (i % 2 ? 1 : 3), 0) % 10) % 10 === c; };
export async function decode(src) { const Z = await zxing(), r = await Z.readBarcodes(src, { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryHarder: true, maxNumberOfSymbols: 1 }); return r.find(x => x.isValid !== false && x.text)?.text.replace(/\D/g, '') || null; }
export function scan(onCode) {
  let stream, stop = false, done = false;
  const d = sheet('Scan een barcode', h`<div class="cam"><video playsinline muted></video><i></i><p id="cs" role="status">Camera wordt gestart…</p></div>
<div class="btns"><label class="btn">${ic('camera')}Kies een foto<input type="file" accept="image/*" hidden></label></div>
<form class="inl"><input name="c" inputmode="numeric" placeholder="Of typ het nummer onder de streepjes" aria-label="Barcodenummer" autocomplete="off"><button class="btn pri">Zoek</button></form>`, { onclose: () => { stop = true; stream?.getTracks().forEach(t => t.stop()); } });
  const v = $('video', d), msg = t => { $('#cs', d).textContent = t; };
  const hit = c => { if (done) return; done = true; navigator.vibrate?.(60); d.close(); onCode(c); };
  $('form', d).onsubmit = e => { e.preventDefault(); const c = e.target.c.value.replace(/\D/g, ''); if (c.length >= 8) hit(c); else msg('Een barcode heeft minstens 8 cijfers.'); };
  $('input[type=file]', d).onchange = async e => { const f = e.target.files[0]; if (!f) return; msg('Foto wordt bekeken…'); const c = await decode(f).catch(() => null); c ? hit(c) : msg('Geen barcode gevonden. Fotografeer hem recht en van dichtbij.'); };
  (async () => {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { return msg('Geen toegang tot de camera. Kies een foto of typ het nummer.'); }
    if (stop) return stream.getTracks().forEach(t => t.stop());
    v.srcObject = stream; await v.play().catch(() => {}); msg('Houd de barcode in het kader');
    let bd = null; try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) bd = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }); } catch { }
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); let prev = '';
    while (!stop) {
      if (v.videoWidth) { let t = null;
        try { if (bd) t = (await bd.detect(v))[0]?.rawValue; else { const w = v.videoWidth, H = v.videoHeight, ch = H * .6; c.width = Math.min(w, 960); c.height = ch * c.width / w; g.drawImage(v, 0, (H - ch) / 2, w, ch, 0, 0, c.width, c.height); t = await decode(g.getImageData(0, 0, c.width, c.height)); } } catch { msg('De scanner kon niet laden. Typ het nummer hieronder.'); break; }
        if (t && okEan(t)) { if (t === prev) return hit(t); prev = t; } }
      await new Promise(r => setTimeout(r, 90));
    }
  })();
}
