/** Lecture de code-barres sur l'appareil. Safari iOS n'a pas de lecteur natif : décodeur ZXing (WebAssembly) servi par l'application. */
type Lecteur = { detect: (s: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
let pret: Promise<Lecteur> | null = null;
export const lecteur = () => (pret ??= (async () => { const m = await import('barcode-detector/ponyfill'); m.prepareZXingModule({ overrides: { locateFile: (p: string, b: string) => (p.endsWith('.wasm') ? new URL('wasm/zxing_reader.wasm', document.baseURI).href : b + p) } }); return new m.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }) as unknown as Lecteur; })().catch((e) => { pret = null; throw e; }));
export const nettoyer = (c: string) => { const x = c.replace(/\D/g, ''); return x.length === 12 ? '0' + x : x; };
export async function lireImage(f: Blob) { const b = await createImageBitmap(f); try { return (await (await lecteur()).detect(b))[0]?.rawValue; } finally { b.close(); } }
