import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { WeaponId } from '../sim/weapons';

/** Armas detalhadas da primeira pessoa. Cano para -Z, +Y para cima; origem no alto do cabo. Bots usam os modelos simples de models.ts. */
export interface ViewGun {
  body: THREE.BufferGeometry; glow: THREE.BufferGeometry; muzzle: number;
  /** Pente ou cartucho que a mão carrega, e o ponto em torno do qual ele gira. */
  prop?: THREE.BufferGeometry; pivot: [number, number, number];
  bolt?: THREE.BufferGeometry; travel: number; /** Altura do eixo do ferrolho e quanto a alavanca gira (rad). */ axis: number; lift: number;
}
type P2 = [number, number]; type P3 = [number, number, number];
/** [rugosidade, metal, grão] */
type Rm = [number, number, number];
const STEEL: Rm = [0.3, 0.95, 0.25], BLUED: Rm = [0.4, 0.8, 0.4], COAT: Rm = [0.52, 0.45, 0.5], POLY: Rm = [0.7, 0, 0.9], RUBBER: Rm = [0.92, 0, 1.4], BRASS: Rm = [0.28, 1, 0.2], PLASTIC: Rm = [0.38, 0, 0.2];
const cBlack = 0x16181c, cGun = 0x2b2f36, cPoly = 0x1b1d22, cTan = 0x5a5243, cSteel = 0x9aa0aa, cBrass = 0xc9973f, cHole = 0x050608;
const CY = 0x18e0ff, PK = 0xff2a8a, AM = 0xff9a30, GR = 0x3dffa0;

class Kit {
  private g: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, hex: number, rm: Rm = POLY, k = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new THREE.Color(hex).multiplyScalar(k), a = new Float32Array(n * 3), r = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); r.set(rm, i * 3); }
    g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('rm', new THREE.BufferAttribute(r, 3)); this.g.push(g); return this;
  }
  /** Perfil lateral recortado: pontos [z, y], espessura `w`, chanfro `b` e furos. */
  side(pts: P2[], w: number, hex: number, rm: Rm = POLY, b = 0.002, holes: P2[][] = [], x = 0) {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, w - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 2 });
    return this.add(g.translate(0, 0, -(w - 2 * b) / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), hex, rm);
  }
  box(s: P3, p: P3, hex: number, rm: Rm = POLY, r = 0.0015, rot: P3 = [0, 0, 0], k = 1) {
    const g = r ? new RoundedBoxGeometry(...s, 2, Math.min(r, Math.min(...s) / 2.1)) : new THREE.BoxGeometry(...s);
    return this.add(g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...p), hex, rm, k);
  }
  /** Torno ao longo do cano: perfil [z, raio]. */
  turn(prof: P2[], x: number, y: number, hex: number, rm: Rm = BLUED, seg = 20) {
    return this.add(new THREE.LatheGeometry(prof.map(([z, r]) => new THREE.Vector2(Math.max(1e-5, r), z)), seg).rotateX(Math.PI / 2).translate(x, y, 0), hex, rm);
  }
  tube(r: number, z0: number, z1: number, x: number, y: number, hex: number, rm: Rm = BLUED, seg = 20) { const c = Math.min(r * 0.18, 0.0012); return this.turn([[z1, 0], [z1, r - c], [z1 + c, r], [z0 - c, r], [z0, r - c], [z0, 0]], x, y, hex, rm, seg); }
  /** Pino ou parafuso na lateral. */
  pin(z: number, y: number, x: number, r = 0.0032, hex = cSteel, rm: Rm = STEEL) { return this.add(new THREE.CylinderGeometry(r, r, 0.0016, 14).rotateZ(Math.PI / 2).translate(x, y, z), hex, rm).add(new THREE.BoxGeometry(0.0004, r * 1.3, r * 0.3).translate(x + Math.sign(x) * 0.0008, y, z), cHole, RUBBER); }
  rail(z0: number, z1: number, y: number, w = 0.021) { this.box([w * 0.72, 0.004, z0 - z1], [0, y - 0.004, (z0 + z1) / 2], cBlack, COAT, 0); for (let z = z0 - 0.003; z > z1; z -= 0.0101) this.box([w, 0.0052, 0.0054], [0, y, z], cBlack, COAT, 0.0008); return this; }
  join(g: THREE.BufferGeometry) { this.g.push(g); return this; }
  merge() { return mergeGeometries(this.g); }
  get empty() { return !this.g.length; }
}
const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };

function grip(b: Kit, hex = cPoly, dz = 0) {
  b.side(([[0.008, 0.004], [0.044, 0.004], [0.049, -0.012], [0.047, -0.03], [0.066, -0.1], [0.062, -0.106], [0.03, -0.11], [0.025, -0.105], [0.017, -0.07], [0.012, -0.055], [0.013, -0.04], [0.005, -0.02]] as P2[]).map(([z, y]) => [z + dz, y]), 0.03, hex, POLY, 0.007);
  both((s) => { for (let i = 0; i < 6; i++) b.box([0.0012, 0.0045, 0.022], [s * 0.0148, -0.034 - i * 0.0098, 0.031 + dz + i * 0.0026], cHole, RUBBER, 0.0005, [0.26, 0, 0]); });
}
function trigger(b: Kit, dz = 0) {
  b.side(([[0.012, 0.002], [0.012, -0.012], [0.0, -0.036], [-0.05, -0.036], [-0.062, -0.026], [-0.066, 0.002]] as P2[]).map(([z, y]) => [z + dz, y]), 0.011, cPoly, POLY, 0.0014, [([[0.006, -0.004], [-0.003, -0.0315], [-0.048, -0.0315], [-0.058, -0.024], [-0.06, -0.004]] as P2[]).map(([z, y]) => [z + dz, y])]);
  b.side(([[-0.02, 0.0], [-0.029, 0.0], [-0.0275, -0.012], [-0.031, -0.024], [-0.0265, -0.026], [-0.021, -0.013]] as P2[]).map(([z, y]) => [z + dz, y]), 0.0065, cSteel, STEEL, 0.0014);
}
/** Altura da linha de visada de cada arma: a câmera usa este valor ao mirar. */
export const SIGHT: Record<WeaponId, number> = { rifle: 0.125, smg: 0.101, sniper: 0.13, shotgun: 0.082, pistol: 0.058, knife: 0 };
/** Mira holográfica compacta (da largura da arma), com janela, vidro e ponto aceso. */
function holo(b: Kit, g: Kit, y: number, z: number, base: number, dot: number) {
  const K = 0.7, foot = y - 0.0205 * K + 0.002;
  b.side([[z + 0.026, base], [z + 0.026, foot - 0.001], [z + 0.013, foot], [z - 0.022, foot], [z - 0.027, base]], 0.027, cBlack, COAT, 0.0016);
  const s = new THREE.Shape(), r = (p: THREE.Shape | THREE.Path, a: number, t: number, c: number) => { a *= K; t *= K; c *= K; p.moveTo(-a + c, -t); p.lineTo(a - c, -t); p.lineTo(a, -t + c); p.lineTo(a, t - c); p.lineTo(a - c, t); p.lineTo(-a + c, t); p.lineTo(-a, t - c); p.lineTo(-a, -t + c); p.closePath(); }, hole = new THREE.Path();
  r(s, 0.0215, 0.0205, 0.006); r(hole, 0.0184, 0.0172, 0.005); s.holes.push(hole);
  b.add(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 1 }).translate(0, y, z - 0.016), cBlack, COAT);
  const mid = (base + foot) / 2; both((q) => b.pin(z + 0.016, mid, q * 0.0138, 0.003)); b.box([0.005, 0.005, 0.01], [0.0148, mid, z - 0.01], cSteel, STEEL);
  g.box([0.0012, 0.0012, 0.0005], [0, y, z - 0.008], dot, POLY, 0, [0, 0, 0], 2.4); for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; g.box([0.0016, 0.0004, 0.0004], [Math.cos(a) * 0.0048, y + Math.sin(a) * 0.0048, z - 0.008], dot, POLY, 0, [0, 0, a + Math.PI / 2], 1.3); }
}
/** Pente curvo: arco com nervuras e cartucho aparecendo no topo. */
function curvedMag(m: Kit, z: number, top: number, len: number, bend: number, depth: number, w: number, hex: number, rm: Rm) {
  const N = 9, F: P2[] = [], B: P2[] = [], at = (t: number): [number, number, number] => { const a = bend * t, R = len / bend; return [z - R * (1 - Math.cos(a)), top - R * Math.sin(a), a]; };
  for (let i = 0; i <= N; i++) { const [cz, cy, a] = at(i / N), h = depth / 2; F.push([cz - h * Math.cos(a), cy + h * Math.sin(a)]); B.push([cz + h * Math.cos(a), cy - h * Math.sin(a)]); }
  m.side([...F, ...B.reverse()], w, hex, rm, 0.003);
  for (let i = 1; i < 7; i++) { const [cz, cy, a] = at(0.2 + i * 0.105); both((s) => m.box([0.0016, 0.004, depth * 0.72], [s * (w / 2), cy, cz], hex, rm, 0.0006, [a, 0, 0], 1.5)); }
  const [ez, ey, ea] = at(1); m.box([w + 0.004, 0.008, depth + 0.006], [0, ey, ez], cBlack, POLY, 0.002, [ea, 0, 0]);
  round(m, 0, top + 0.004, z + depth * 0.36, depth * 0.78, 0.0048);
}
/** Munição deitada, ponta para a frente. */
function round(m: Kit, x: number, y: number, z: number, len: number, r: number) { m.turn([[z - len, 0], [z - len * 0.93, r * 0.35], [z - len * 0.8, r * 0.62]], x, y, 0xb06a3c, BRASS, 10).turn([[z - len * 0.8, r * 0.64], [z - len * 0.72, r * 0.68], [z - len * 0.64, r], [z - 0.002, r], [z, r * 0.92], [z, 0]], x, y, cBrass, BRASS, 10); }

function rifle(b: Kit, g: Kit, m: Kit, k: Kit) {
  grip(b); trigger(b);
  b.side([[0.05, 0.004], [0.052, 0.05], [0.042, 0.064], [-0.236, 0.064], [-0.24, 0.006], [-0.158, 0.0], [-0.154, -0.012], [-0.088, -0.012], [-0.082, 0.001]], 0.038, cGun, COAT, 0.0025);
  // Tampa superior com nervuras
  b.side([[0.042, 0.06], [0.03, 0.084], [-0.224, 0.086], [-0.236, 0.062]], 0.034, cGun, COAT, 0.006); for (let i = 0; i < 6; i++) b.box([0.0345, 0.02, 0.004], [0, 0.07, 0.012 - i * 0.016], cBlack, COAT, 0.0015);
  b.box([0.002, 0.019, 0.075], [0.0186, 0.056, -0.075], cHole, RUBBER, 0).box([0.0035, 0.0045, 0.11], [0.0205, 0.0415, -0.05], cBlack, COAT);
  b.side([[0.02, 0.024], [0.026, 0.03], [-0.045, 0.03], [-0.05, 0.022], [-0.03, 0.019]], 0.0024, cBlack, BLUED, 0.0006, [], 0.0202); b.pin(0.014, 0.027, 0.0215, 0.0048);
  both((s) => { b.pin(-0.02, 0.012, s * 0.0194).pin(-0.052, 0.014, s * 0.0194).pin(-0.212, 0.03, s * 0.0194, 0.0045); b.box([0.0014, 0.03, 0.05], [s * 0.0192, 0.0, -0.121], cGun, COAT, 0.0005, [0, 0, 0], 0.7); });
  // Guarda-mão com recortes
  const slots = (y0: number, y1: number): P2[][] => [0, 1, 2, 3].map((i) => { const z = -0.262 - i * 0.05; return [[z, y0], [z - 0.034, y0], [z - 0.038, y1], [z - 0.004, y1]] as P2[]; });
  b.side([[-0.236, 0.008], [-0.236, 0.082], [-0.462, 0.078], [-0.468, 0.07], [-0.466, 0.02], [-0.452, 0.01]], 0.046, cTan, POLY, 0.005, slots(0.05, 0.062)).box([0.03, 0.03, 0.2], [0, 0.055, -0.35], cHole, RUBBER, 0);
  both((s) => { for (let i = 0; i < 4; i++) b.box([0.0014, 0.0085, 0.032], [s * 0.0232, 0.03, -0.28 - i * 0.05], cBlack, RUBBER, 0.0006); });
  b.tube(0.0088, -0.46, -0.66, 0, 0.045, cBlack).tube(0.0062, -0.46, -0.545, 0, 0.069, cGun).side([[-0.535, 0.03], [-0.535, 0.08], [-0.548, 0.084], [-0.565, 0.078], [-0.567, 0.032]], 0.022, cBlack, BLUED, 0.003);
  b.side([[-0.606, 0.034], [-0.606, 0.062], [-0.612, 0.1], [-0.62, 0.1], [-0.63, 0.06], [-0.63, 0.034]], 0.02, cBlack, BLUED, 0.0025, [[[-0.612, 0.06], [-0.614, 0.082], [-0.62, 0.082], [-0.623, 0.06]]]);
  b.turn([[-0.735, 0.006], [-0.737, 0.0115], [-0.733, 0.0128], [-0.712, 0.0128], [-0.71, 0.0098], [-0.703, 0.0098], [-0.701, 0.0128], [-0.688, 0.0128], [-0.686, 0.0098], [-0.679, 0.0098], [-0.677, 0.0128], [-0.655, 0.012], [-0.65, 0.009]], 0, 0.045, cBlack, BLUED, 22).tube(0.006, -0.734, -0.7372, 0, 0.045, cHole, RUBBER, 14);
  // Coronha vazada
  b.tube(0.0135, 0.15, 0.045, 0, 0.034, cBlack, COAT).side([[0.1, 0.058], [0.104, 0.012], [0.16, -0.012], [0.236, -0.062], [0.262, -0.064], [0.268, 0.062], [0.25, 0.068]], 0.034, cTan, POLY, 0.005, [[[0.17, 0.004], [0.232, -0.036], [0.24, 0.006], [0.18, 0.016]]]).side([[0.264, -0.066], [0.278, -0.062], [0.282, 0.0], [0.278, 0.06], [0.264, 0.064]], 0.036, cBlack, RUBBER, 0.004);
  b.rail(-0.03, -0.21, 0.0935); holo(b, g, SIGHT.rifle, -0.09, 0.094, PK);
  k.box([0.012, 0.017, 0.07], [0.0145, 0.0565, -0.075], cSteel, STEEL, 0.003); handle(k, 0.014, 0.036, 0.058, -0.052, 0.0055);
  curvedMag(m, -0.121, 0.006, 0.19, 0.62, 0.056, 0.025, 0x30343b, COAT);
  both((s) => g.box([0.0012, 0.0024, 0.09], [s * 0.0195, 0.018, -0.19], CY, POLY, 0));
}
/** Alavanca lateral: cilindro que sai do ferrolho para a direita. */
function handle(k: Kit, x0: number, x1: number, y: number, z: number, r: number) { k.add(new THREE.CylinderGeometry(r * 0.75, r * 0.75, x1 - x0, 14).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, y, z), cSteel, STEEL).add(new THREE.CapsuleGeometry(r, 0.012, 4, 14).rotateZ(Math.PI / 2).translate(x1, y, z), cGun, BLUED); for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(r, 0.0007, 5, 14).rotateY(Math.PI / 2).translate(x1 - 0.006 + i * 0.004, y, z), cSteel, STEEL); }

function smg(b: Kit, g: Kit, m: Kit, k: Kit) {
  grip(b); trigger(b);
  b.side([[0.046, 0.004], [0.05, 0.05], [0.038, 0.068], [-0.215, 0.068], [-0.22, 0.004], [-0.158, 0.0], [-0.156, -0.026], [-0.104, -0.026], [-0.1, 0.0]], 0.037, cGun, COAT, 0.004);
  b.box([0.002, 0.017, 0.055], [0.0184, 0.052, -0.062], cHole, RUBBER, 0); both((s) => { b.pin(-0.018, 0.013, s * 0.0188).pin(-0.19, 0.02, s * 0.0188); for (let i = 0; i < 4; i++) b.box([0.0012, 0.018, 0.004], [s * 0.0186, -0.012, -0.115 - i * 0.01], cBlack, POLY, 0.0004); });
  b.side([[-0.214, 0.008], [-0.214, 0.062], [-0.332, 0.058], [-0.338, 0.05], [-0.336, 0.016], [-0.326, 0.006]], 0.04, cPoly, POLY, 0.006, [0, 1].map((i) => { const z = -0.238 - i * 0.045; return [[z, 0.034], [z - 0.03, 0.034], [z - 0.033, 0.044], [z - 0.003, 0.044]] as P2[]; })).box([0.026, 0.026, 0.1], [0, 0.038, -0.275], cHole, RUBBER, 0);
  both((s) => { for (let i = 0; i < 7; i++) b.box([0.0014, 0.018, 0.0035], [s * 0.0202, 0.02, -0.232 - i * 0.0135], cHole, RUBBER, 0.0004); });
  b.turn([[-0.47, 0.007], [-0.472, 0.016], [-0.468, 0.018], [-0.345, 0.018], [-0.34, 0.012], [-0.33, 0.012]], 0, 0.036, cBlack, COAT, 24); for (let i = 0; i < 4; i++) b.turn([[-0.38 - i * 0.022, 0.0182], [-0.381 - i * 0.022, 0.0188], [-0.384 - i * 0.022, 0.0188], [-0.385 - i * 0.022, 0.0182]], 0, 0.036, cGun, BLUED, 24); b.tube(0.0062, -0.469, -0.4725, 0, 0.036, cHole, RUBBER, 14);
  both((s) => b.box([0.005, 0.007, 0.17], [s * 0.0155, 0.052, 0.125], cSteel, STEEL)); b.side([[0.2, 0.062], [0.2, -0.045], [0.214, -0.05], [0.218, 0.0], [0.214, 0.064]], 0.037, cBlack, RUBBER, 0.004); b.box([0.03, 0.03, 0.012], [0, 0.04, 0.048], cBlack, COAT);
  b.rail(0.0, -0.2, 0.0725); holo(b, g, SIGHT.smg, -0.07, 0.072, GR);
  k.box([0.01, 0.015, 0.05], [0.0145, 0.052, -0.062], cSteel, STEEL, 0.002); handle(k, 0.014, 0.034, 0.062, -0.02, 0.005);
  curvedMag(m, -0.13, -0.012, 0.18, 0.16, 0.036, 0.023, 0x24272d, COAT);
  both((s) => g.box([0.0012, 0.0024, 0.1], [s * 0.0189, 0.03, -0.14], PK, POLY, 0));
}
function sniper(b: Kit, g: Kit, m: Kit, k: Kit) {
  grip(b, cTan); trigger(b);
  // Chassi e guarda-mão
  b.side([[0.06, 0.004], [0.06, 0.05], [-0.26, 0.05], [-0.27, 0.008], [-0.205, -0.004], [-0.2, -0.022], [-0.102, -0.022], [-0.096, 0.0]], 0.042, cTan, POLY, 0.004);
  b.side([[-0.262, 0.004], [-0.262, 0.056], [-0.545, 0.05], [-0.556, 0.04], [-0.552, 0.012], [-0.53, 0.0]], 0.044, cTan, POLY, 0.005, [0, 1, 2, 3, 4].map((i) => { const z = -0.288 - i * 0.05; return [[z, 0.026], [z - 0.034, 0.026], [z - 0.038, 0.036], [z - 0.004, 0.036]] as P2[]; })).box([0.03, 0.02, 0.24], [0, 0.03, -0.4], cHole, RUBBER, 0);
  b.turn([[-0.27, 0.0], [-0.27, 0.019], [-0.262, 0.0205], [-0.12, 0.0205], [-0.118, 0.0195], [0.03, 0.0195], [0.034, 0.018], [0.036, 0.0]], 0, 0.068, cGun, COAT, 24); b.box([0.002, 0.018, 0.075], [0.0192, 0.075, -0.07], cHole, RUBBER, 0);
  b.turn([[-0.98, 0.0], [-0.98, 0.0095], [-0.6, 0.0115], [-0.32, 0.0155], [-0.27, 0.018]], 0, 0.066, cBlack, BLUED, 24);
  b.turn([[-1.085, 0.006], [-1.087, 0.017], [-1.08, 0.0185], [-1.062, 0.0185], [-1.06, 0.012], [-1.05, 0.012], [-1.048, 0.0185], [-1.03, 0.0185], [-1.028, 0.012], [-1.018, 0.012], [-1.016, 0.0185], [-0.985, 0.0165], [-0.975, 0.011]], 0, 0.066, cBlack, BLUED, 8).tube(0.0068, -1.084, -1.0875, 0, 0.066, cHole, RUBBER, 14);
  // Coronha com apoio de rosto
  b.side([[0.05, 0.046], [0.055, 0.004], [0.12, 0.0], [0.16, -0.022], [0.236, -0.072], [0.278, -0.076], [0.286, 0.056], [0.27, 0.062], [0.12, 0.054]], 0.038, cTan, POLY, 0.006, [[[0.168, 0.0], [0.24, -0.042], [0.25, 0.012], [0.176, 0.018]]]).side([[0.13, 0.058], [0.27, 0.066], [0.272, 0.084], [0.258, 0.09], [0.145, 0.086], [0.13, 0.076]], 0.034, cPoly, RUBBER, 0.007).side([[0.282, -0.078], [0.298, -0.074], [0.302, 0.0], [0.298, 0.058], [0.282, 0.062]], 0.04, cBlack, RUBBER, 0.005);
  // Luneta
  b.turn([[-0.285, 0.0], [-0.27, 0.024], [-0.288, 0.0245], [-0.29, 0.0285], [-0.286, 0.03], [-0.225, 0.03], [-0.185, 0.0172], [0.01, 0.0172], [0.035, 0.0215], [0.05, 0.0225], [0.078, 0.0225], [0.08, 0.021], [0.066, 0.019], [0.064, 0.0]], 0, 0.132, cBlack, COAT, 28);
  b.tube(0.0125, -0.075, -0.1, 0, 0.132, cBlack, COAT); both((s) => b.add(new THREE.CylinderGeometry(0.0105, 0.0115, 0.017, 20).rotateZ(-s * Math.PI / 2).translate(s * 0.024, 0.132, -0.088), cBlack, COAT)); b.add(new THREE.CylinderGeometry(0.0115, 0.0125, 0.02, 20).translate(0, 0.157, -0.088), cBlack, COAT);
  for (const z of [-0.03, -0.145]) b.side([[z + 0.011, 0.088], [z + 0.011, 0.152], [z - 0.011, 0.152], [z - 0.011, 0.088]], 0.016, cGun, COAT, 0.002).turn([[z - 0.011, 0.0175], [z - 0.0105, 0.0205], [z + 0.0105, 0.0205], [z + 0.011, 0.0175]], 0, 0.132, cGun, COAT, 24); b.rail(0.0, -0.2, 0.09);
  g.add(new THREE.CircleGeometry(0.0188, 24).translate(0, 0.132, 0.0665), 0x0c2c40).add(new THREE.CircleGeometry(0.0238, 24).rotateY(Math.PI).translate(0, 0.132, -0.274), 0x143a66); both((s) => g.box([0.0012, 0.0024, 0.12], [s * 0.0214, 0.014, -0.16], AM, POLY, 0));
  // Ferrolho com alavanca e bola
  k.turn([[-0.1, 0], [-0.1, 0.0125], [0.05, 0.0125], [0.053, 0.0135], [0.072, 0.0125], [0.078, 0.007], [0.079, 0]], 0, 0.068, cSteel, STEEL, 20); k.add(new THREE.CapsuleGeometry(0.0046, 0.06, 4, 12).rotateZ(Math.PI / 2 - 0.38).rotateY(-0.28).translate(0.044, 0.053, 0.036), cSteel, STEEL).add(new THREE.SphereGeometry(0.0105, 18, 12).translate(0.079, 0.038, 0.046), cBlack, COAT);
  m.side([[-0.108, -0.004], [-0.194, -0.004], [-0.2, -0.076], [-0.114, -0.082]], 0.027, 0x282b31, COAT, 0.003).box([0.031, 0.007, 0.094], [0, -0.081, -0.157], cBlack, POLY, 0.002, [-0.06, 0, 0]); both((s) => { for (let i = 0; i < 3; i++) m.box([0.0014, 0.05, 0.004], [s * 0.0136, -0.045, -0.132 - i * 0.02], cBlack, COAT, 0.0004); }); round(m, 0, 0.002, -0.112, 0.078, 0.0058);
}
const shellGeo = (m: Kit, x: number, y: number, z: number) => m.turn([[z - 0.058, 0], [z - 0.0585, 0.006], [z - 0.057, 0.0098], [z - 0.014, 0.0098]], x, y, 0xb01c1c, PLASTIC, 16).turn([[z - 0.014, 0.0102], [z - 0.002, 0.0102], [z - 0.0015, 0.0112], [z, 0.0112], [z, 0.003], [z - 0.0006, 0]], x, y, cBrass, BRASS, 16);
function shotgun(b: Kit, g: Kit, m: Kit, k: Kit) {
  grip(b); trigger(b);
  b.side([[0.05, 0.004], [0.05, 0.05], [0.036, 0.07], [-0.2, 0.07], [-0.21, 0.062], [-0.21, 0.002], [-0.07, 0.001]], 0.042, cGun, COAT, 0.004);
  // Janela de alimentação embaixo e janela de ejeção à direita
  b.box([0.024, 0.0022, 0.085], [0, 0.0012, -0.118], cHole, RUBBER, 0.001).box([0.002, 0.024, 0.075], [0.021, 0.048, -0.1], cHole, RUBBER, 0); both((s) => { b.pin(-0.02, 0.014, s * 0.0212).pin(-0.056, 0.014, s * 0.0212).pin(-0.185, 0.012, s * 0.0212); });
  b.turn([[-0.7, 0.0085], [-0.7, 0.0128], [-0.698, 0.0132], [-0.21, 0.0145]], 0, 0.052, cBlack, BLUED, 24).tube(0.0085, -0.69, -0.6995, 0, 0.052, cHole, RUBBER, 16).turn([[-0.652, 0], [-0.652, 0.0115], [-0.648, 0.0142], [-0.62, 0.0142], [-0.618, 0.0128], [-0.2, 0.0128]], 0, 0.016, cBlack, BLUED, 24);
  b.side([[-0.6, 0.0], [-0.6, 0.068], [-0.616, 0.068], [-0.616, 0.0]], 0.033, cBlack, BLUED, 0.004); for (let i = 0; i < 9; i++) b.box([0.006, 0.0026, 0.012], [0, 0.0685, -0.3 - i * 0.042], cBlack, BLUED, 0); b.box([0.005, 0.0035, 0.47], [0, 0.0712, -0.455], cBlack, BLUED, 0.001);
  b.rail(0.02, -0.18, 0.0745); both((s) => b.box([0.0035, 0.011, 0.01], [s * 0.006, 0.081, 0.0], cBlack, COAT, 0.0008));
  b.side([[0.044, 0.046], [0.05, 0.0], [0.12, -0.01], [0.25, -0.07], [0.276, -0.07], [0.282, 0.044], [0.27, 0.052], [0.12, 0.048]], 0.036, cPoly, POLY, 0.007).side([[0.278, -0.072], [0.294, -0.068], [0.298, 0.0], [0.294, 0.044], [0.278, 0.05]], 0.038, cBlack, RUBBER, 0.005);
  // Porta-cartuchos lateral
  b.box([0.003, 0.03, 0.12], [-0.0225, 0.034, -0.11], cPoly, POLY); for (let i = 0; i < 4; i++) { const t = new Kit(); shellGeo(t, 0, 0, 0.029); b.join(t.merge().rotateX(-Math.PI / 2).translate(-0.034, 0.036, -0.066 - i * 0.028)); b.box([0.0225, 0.016, 0.0245], [-0.034, 0.034, -0.066 - i * 0.028], cBlack, RUBBER, 0.004); }
  // Bomba estriada
  k.side([[-0.29, -0.01], [-0.288, 0.036], [-0.3, 0.041], [-0.455, 0.041], [-0.468, 0.034], [-0.47, -0.004], [-0.455, -0.012], [-0.305, -0.014]], 0.044, cPoly, POLY, 0.008); for (let i = 0; i < 10; i++) k.side([[-0.312 - i * 0.0145, -0.0155], [-0.312 - i * 0.0145, 0.034], [-0.32 - i * 0.0145, 0.034], [-0.32 - i * 0.0145, -0.0155]], 0.0465, cPoly, RUBBER, 0.003); both((s) => k.box([0.0028, 0.007, 0.13], [s * 0.0135, 0.026, -0.235], cSteel, STEEL));
  shellGeo(m, 0, -0.006, -0.06);
  both((s) => g.box([0.0012, 0.003, 0.07], [s * 0.0214, 0.026, -0.02], AM, POLY, 0)); g.add(new THREE.SphereGeometry(0.0026, 10, 8).translate(0, 0.0785, -0.688), AM, POLY, 2);
}
function pistol(b: Kit, g: Kit, m: Kit, k: Kit) {
  // Armação
  b.side([[0.034, 0.018], [0.036, 0.006], [0.05, 0.0], [0.049, -0.012], [0.052, -0.03], [0.068, -0.098], [0.066, -0.104], [0.03, -0.106], [0.026, -0.1], [0.01, -0.034], [0.002, -0.012], [-0.066, -0.004], [-0.152, 0.0], [-0.156, 0.018]], 0.027, cPoly, POLY, 0.004);
  both((s) => { for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) b.box([0.0012, 0.0036, 0.0036], [s * 0.0134, -0.036 - i * 0.0066, 0.024 + j * 0.0068 + i * 0.0017], cBlack, RUBBER, 0.0005); b.pin(-0.03, 0.009, s * 0.0138, 0.0024).pin(0.018, 0.004, s * 0.0138, 0.0024); });
  trigger(b, -0.004); for (let i = 0; i < 3; i++) b.box([0.021, 0.0035, 0.005], [0, -0.0035, -0.1 - i * 0.013], cPoly, POLY, 0.0006); b.box([0.003, 0.005, 0.026], [-0.0145, 0.012, -0.028], cBlack, BLUED); b.tube(0.0068, -0.05, -0.169, 0, 0.037, cSteel, STEEL).tube(0.0046, -0.165, -0.1695, 0, 0.037, cHole, RUBBER, 12);
  // Ferrolho com serrilhas, janela de ejeção e massas de mira
  k.side([[0.036, 0.018], [0.038, 0.046], [0.034, 0.0525], [-0.154, 0.0525], [-0.162, 0.046], [-0.164, 0.022], [-0.158, 0.018]], 0.0265, cGun, BLUED, 0.0035);
  both((s) => { for (let i = 0; i < 7; i++) k.box([0.0011, 0.024, 0.0022], [s * 0.0132, 0.0345, 0.029 - i * 0.0052], cHole, COAT, 0.0003, [0.14, 0, 0]); for (let i = 0; i < 4; i++) k.box([0.0011, 0.022, 0.0022], [s * 0.0132, 0.0335, -0.13 - i * 0.0052], cHole, COAT, 0.0003, [0.14, 0, 0]); });
  k.box([0.017, 0.0022, 0.034], [0.004, 0.0522, -0.055], cSteel, STEEL, 0).box([0.0016, 0.013, 0.034], [0.0131, 0.046, -0.055], cSteel, STEEL, 0);
  both((s) => k.box([0.0052, 0.0075, 0.008], [s * 0.0062, 0.056, 0.022], cBlack, COAT, 0.0008)); k.box([0.0034, 0.0075, 0.008], [0, 0.056, -0.148], cBlack, COAT, 0.0008);
  m.side([[0.018, 0.006], [0.043, 0.006], [0.0665, -0.1], [0.036, -0.103]], 0.0195, 0x3a3e46, STEEL, 0.002).side([[0.03, -0.102], [0.07, -0.099], [0.073, -0.108], [0.032, -0.112]], 0.027, cPoly, POLY, 0.003); round(m, 0, 0.009, 0.033, 0.026, 0.0045);
  both((s) => g.box([0.0012, 0.002, 0.05], [s * 0.0136, 0.0125, -0.1], CY, POLY, 0).box([0.0018, 0.0018, 0.0006], [s * 0.0062, 0.0572, 0.0262], GR, POLY, 0)); g.box([0.0018, 0.0018, 0.0006], [0, 0.0572, -0.1437], GR, POLY, 0);
}
/** Karambit: anel na origem, giro em Y, cabo para +X e lâmina curvando para -Z. */
function karambit(b: Kit) {
  const cx = 0.1, cw = 0.072, Rs = 0.0935, N = 26, end = 1.6, h = 0.0023;
  // Anel e espiga de aço
  b.add(new THREE.TorusGeometry(0.0158, 0.0033, 12, 32).rotateX(Math.PI / 2), 0x1b4fb8, STEEL);
  // Cabo com três ressaltos e parafusos
  const edge = (t: number, s: number): P2 => [0.017 + t * 0.082, -0.006 + s * (0.0105 + 0.002 * Math.sin(t * Math.PI)) + (s > 0 ? 0.0016 * Math.cos(t * Math.PI * 6) : 0) - 0.006 * Math.sin(t * Math.PI)], out: P2[] = [];
  for (let i = 0; i <= 24; i++) out.push(edge(i / 24, 1)); for (let i = 24; i >= 0; i--) out.push(edge(i / 24, -1));
  const slab = (w: number, hex: number, rm: Rm, bev: number, y: number, k = 1) => { const s = new THREE.Shape(out.map(([u, w2]) => new THREE.Vector2(0.058 + (u - 0.058) * k, -0.006 + (w2 + 0.006) * k))); b.add(new THREE.ExtrudeGeometry(s, { depth: w - 2 * bev, bevelSize: bev, bevelThickness: bev, bevelOffset: -bev, bevelSegments: 3 }).translate(0, 0, -(w - 2 * bev) / 2).rotateX(-Math.PI / 2).translate(0, y, 0), hex, rm); };
  slab(0.0042, 0x1b4fb8, STEEL, 0.0004, 0, 1.03); both((s) => { slab(0.0062, 0x121418, RUBBER, 0.0026, s * 0.0046); for (const u of [0.03, 0.058, 0.086]) b.add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0014, 16).translate(u, s * 0.0078, 0.0105), cSteel, STEEL).add(new THREE.CylinderGeometry(0.0014, 0.0014, 0.0016, 6).translate(u, s * 0.0079, 0.0105), cHole, RUBBER); });
  // Lâmina: dorso grosso, plano azul e chanfro polido até o fio, afinando em garra
  const pt = (a: number, r: number, y: number) => new THREE.Vector3(cx + Math.sin(a) * r, y, -(cw - Math.cos(a) * r)), blue: number[] = [], grind: number[] = [], tri = (to: number[], ...v: THREE.Vector3[]) => v.forEach((q) => to.push(q.x, q.y, q.z)), quad = (to: number[], a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => tri(to, a, c, d, a, d, e);
  const row = (i: number) => { const t = i / N, a = -0.06 + t * end, wid = 0.032 * (1 - t ** 2.3) + 0.0002, y = h * (1 - t * 0.75), re = Rs - wid; return { s: pt(a, Rs, y), s2: pt(a, Rs, -y), m: pt(a, re + wid * 0.5, y), m2: pt(a, re + wid * 0.5, -y), e: pt(a, re, 0) }; };
  for (let i = 0; i < N; i++) { const p = row(i), q = row(i + 1); quad(blue, p.s, p.m, q.m, q.s); quad(blue, p.s2, q.s2, q.m2, p.m2); quad(blue, p.s2, p.s, q.s, q.s2); quad(grind, p.m, p.e, q.e, q.m); quad(grind, p.m2, q.m2, q.e, p.e); }
  const geo = (a: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return g; };
  b.add(geo(blue), 0x1f58d0, [0.3, 0.5, 0.15]).add(geo(grind), 0xa9c0e0, [0.2, 0.55, 0.05]);
}

function make(id: WeaponId): ViewGun {
  const b = new Kit(), g = new Kit(), m = new Kit(), k = new Kit(); let muzzle = 0.3, travel = 0, axis = 0, lift = 0, pivot: P3 = [0, 0, 0];
  if (id === 'rifle') { rifle(b, g, m, k); muzzle = 0.74; travel = 0.062; pivot = [0, 0, -0.145]; }
  else if (id === 'smg') { smg(b, g, m, k); muzzle = 0.475; travel = 0.052; pivot = [0, -0.01, -0.13]; }
  else if (id === 'sniper') { sniper(b, g, m, k); muzzle = 1.09; travel = 0.08; axis = 0.068; lift = 1.05; pivot = [0, -0.01, -0.15]; }
  else if (id === 'shotgun') { shotgun(b, g, m, k); muzzle = 0.705; travel = 0.095; pivot = [0, -0.006, -0.09]; }
  else if (id === 'pistol') { pistol(b, g, m, k); muzzle = 0.175; travel = 0.038; pivot = [0, 0, 0.03]; }
  else karambit(b);
  return { body: b.merge(), glow: g.empty ? new THREE.BufferGeometry() : g.merge(), muzzle, travel, axis, lift, pivot, prop: m.empty ? undefined : m.merge(), bolt: k.empty ? undefined : k.merge() };
}
const cache = new Map<WeaponId, ViewGun>();
export const viewGun = (id: WeaponId): ViewGun => { let g = cache.get(id); if (!g) cache.set(id, (g = make(id))); return g; };
