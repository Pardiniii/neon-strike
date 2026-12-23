import * as THREE from 'three';
import { makeRng } from '../sim/math';
import type { Mat } from '../sim/map';
import type { Manifest } from './samples';

type Ctx = CanvasRenderingContext2D;
export function canvasTex(w: number, h: number, draw: (c: Ctx) => void, repeat = true): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rng = makeRng(77);
const R = (a: number, b: number) => a + (b - a) * rng();
function grime(c: Ctx, base: string, n = 9000, amp = 0.09) {
  c.fillStyle = base; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26; i++) {
    const x = R(0, 512), y = R(0, 512), r = R(30, 130), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rng() < 0.6 ? '0,0,0' : '210,220,240'},${R(0.04, 0.13)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 512, 512);
  }
  for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${rng() * amp})`; c.fillRect(rng() * 512, rng() * 512, R(1, 3), R(1, 3)); }
}
const drips = (c: Ctx, n: number) => { for (let i = 0; i < n; i++) { const x = R(0, 512), y = R(0, 300), h = R(60, 210), g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(10,8,12,${R(0.15, 0.4)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, y, R(2, 9), h); } };
const seam = (c: Ctx, x: number, y: number, w: number, h: number) => { c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 4; c.strokeRect(x, y, w, h); c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1.5; c.strokeRect(x + 3, y + 3, w - 6, h - 6); };
const bolts = (c: Ctx, x: number, y: number, w: number, h: number) => { c.fillStyle = 'rgba(0,0,0,.55)'; for (const [a, b] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { c.beginPath(); c.arc(x + a, y + b, 4, 0, 7); c.fill(); } };

/** Metros cobertos por uma repetição de cada textura. */
export const TEX_SCALE: Record<Mat, number> = { facade: 4, concrete: 3, panel: 3.2, floor: 3, metal: 2, container: 2.6, crate: 1.2, kiosk: 2, car: 1 };
export function makeTextures(): Record<Mat, THREE.Texture> {
  const T = (d: (c: Ctx) => void) => canvasTex(512, 512, d);
  const concrete = T((c) => { grime(c, '#7d8088'); drips(c, 14); seam(c, 0, 0, 512, 512); c.fillStyle = 'rgba(0,0,0,.5)'; for (const x of [128, 384]) for (const y of [128, 384]) { c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); } });
  const metal = T((c) => { grime(c, '#626872', 4000); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${rng() * 0.07})`; c.fillRect(0, rng() * 512, 512, 1); } seam(c, 0, 0, 512, 512); bolts(c, 0, 0, 512, 512); });
  return {
    facade: T((c) => {
      grime(c, '#5a5d69'); drips(c, 22);
      for (let y = 0; y < 512; y += 128) for (let x = 0; x < 512; x += 256) seam(c, x + (y % 256 ? 128 : 0), y, 256, 128);
      c.fillStyle = '#33363f'; c.fillRect(60, 0, 16, 512); c.fillRect(84, 0, 8, 512); c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(63, 0, 3, 512);
      c.fillStyle = '#2b2e36'; c.fillRect(300, 300, 120, 74); c.strokeStyle = '#16181d'; c.lineWidth = 5; for (let y = 312; y < 370; y += 12) { c.beginPath(); c.moveTo(308, y); c.lineTo(412, y); c.stroke(); }
    }),
    concrete, metal, car: metal,
    panel: T((c) => { grime(c, '#6d7180', 5000, 0.06); for (let x = 0; x < 512; x += 128) seam(c, x, 0, 128, 400); c.fillStyle = '#343843'; c.fillRect(0, 400, 512, 112); c.fillStyle = '#c8973a'; c.fillRect(0, 398, 512, 5); drips(c, 6); }),
    floor: T((c) => { grime(c, '#575b66', 6000); for (let x = 0; x < 512; x += 128) for (let y = 0; y < 512; y += 128) seam(c, x, y, 128, 128); }),
    container: T((c) => { grime(c, '#c2c4c8', 5000); for (let x = 0; x < 512; x += 64) { const g = c.createLinearGradient(x, 0, x + 64, 0); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.25, 'rgba(255,255,255,.14)'); g.addColorStop(0.6, 'rgba(255,255,255,.05)'); g.addColorStop(0.75, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); c.fillStyle = g; c.fillRect(x, 0, 64, 512); } drips(c, 26); c.fillStyle = 'rgba(20,20,24,.85)'; c.fillRect(0, 0, 512, 22); c.fillRect(0, 490, 512, 22); }),
    crate: T((c) => { grime(c, '#5e6352', 5000); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(70, 70, 372, 372); seam(c, 0, 0, 512, 512); seam(c, 66, 66, 380, 380); bolts(c, 0, 0, 512, 512); c.fillStyle = '#c9a23c'; c.fillRect(100, 380, 312, 26); c.fillStyle = '#16181d'; for (let x = 100; x < 412; x += 40) c.fillRect(x, 380, 20, 26); c.fillStyle = 'rgba(230,230,230,.7)'; c.font = 'bold 74px Bahnschrift, Arial'; c.fillText('K-09', 160, 260); }),
    kiosk: T((c) => { grime(c, '#4a4458', 4000); for (let y = 0; y < 512; y += 256) seam(c, 0, y, 512, 256); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(40, 300, 432, 170); drips(c, 8); }),
  };
}
/** Asfalto seco: brita fina, manchas de óleo e rachaduras. */
export const groundTex = () => {
  const t = canvasTex(1024, 1024, (c) => {
    const im = c.createImageData(1024, 1024);
    for (let i = 0; i < 1024 * 1024; i++) { const b = 66 + (rng() - 0.5) * 30 + (rng() < 0.03 ? 26 : 0); im.data[i * 4] = b; im.data[i * 4 + 1] = b * 1.01; im.data[i * 4 + 2] = b * 1.07; im.data[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
    for (let i = 0; i < 40; i++) { const x = R(80, 944), y = R(80, 944), r = R(20, 80), g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rng() < 0.7 ? '0,0,0' : '150,155,170'},${R(0.08, 0.28)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.strokeStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 9; i++) { let x = R(100, 900), y = R(100, 900), a = R(0, 6.28); c.lineWidth = R(1, 2.6); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 14; k++) { a += R(-0.6, 0.6); x = Math.min(1000, Math.max(24, x + Math.cos(a) * 18)); y = Math.min(1000, Math.max(24, y + Math.sin(a) * 18)); c.lineTo(x, y); } c.stroke(); }
  });
  t.anisotropy = 8; return t;
};
export const glowTex = () => canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }, false);
export const signTex = (text: string, color: string, w: number, h: number) => canvasTex(512, Math.round((512 * h) / w), (c) => {
  const H = c.canvas.height;
  c.fillStyle = '#07060c'; c.fillRect(0, 0, 512, H);
  c.shadowColor = color; c.shadowBlur = 16; c.strokeStyle = color; c.lineWidth = 6; c.strokeRect(12, 12, 488, H - 24);
  let s = H * 0.56; c.textAlign = 'center'; c.textBaseline = 'middle';
  const font = () => (c.font = `bold ${s}px Bahnschrift, "Yu Gothic", "Hiragino Sans", "Noto Sans CJK JP", Arial, sans-serif`);
  font(); while (c.measureText(text).width > 440) { s *= 0.94; font(); }
  c.fillStyle = color; c.fillText(text, 256, H / 2 + s * 0.05); c.shadowBlur = 5; c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(text, 256, H / 2 + s * 0.05);
}, false);

/** Texturas de foto listadas no manifesto. Falhas de rede ou de arquivo só deixam aquele material com a textura desenhada. */
export async function photoTextures(
  files: Manifest['tex'],
  load: (url: string) => Promise<THREE.Texture> = (u) => new THREE.TextureLoader().loadAsync(u),
  base = 'assets/',
): Promise<Partial<Record<Mat, THREE.Texture>>> {
  const out: Partial<Record<Mat, THREE.Texture>> = {};
  await Promise.all((Object.entries(files) as [Mat, unknown][]).map(async ([mat, file]) => {
    if (typeof file !== 'string') return;
    try {
      const t = await load(base + file);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      out[mat] = t;
    } catch { /* fica a textura desenhada */ }
  }));
  return out;
}
