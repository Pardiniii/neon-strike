import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Braços em primeira pessoa: malha com ossos (braço, antebraço, mão e 3 juntas por dedo).
 *  Espaço da mão: origem no punho, dedos para -Z, palma para -Y. O polegar fica em -X na direita e +X na esquerda. */
export const UPPER = 0.29, FORE = 0.265;
type V = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PALM = v3(0, -0.018, -0.066);

const bx = v3(), by = v3(), bz = v3(), bm = new THREE.Matrix4();
/** Rotação que leva os dedos (-Z) para `f` e a palma (-Y) para o lado de `palm`. */
export function basis(f: V, palm: V, out: THREE.Quaternion) {
  bz.copy(f).normalize().negate(); by.copy(palm).addScaledVector(bz, -palm.dot(bz)).normalize().negate(); bx.crossVectors(by, bz);
  return out.setFromRotationMatrix(bm.makeBasis(bx, by, bz));
}

const ax = v3(), want = v3();
/** Cotovelo por dois ossos. O punho fica o mais reto possível; se o alvo está longe, o ombro (fora da tela) acompanha. */
export function solveElbow(s: V, w: V, fingers: V, pole: V, out: V) {
  ax.copy(w).sub(s); let d = ax.length(); ax.divideScalar(d || 1);
  const max = (UPPER + FORE) * 0.97, min = 0.16;
  if (d > max || d < min) { const n = d > max ? max : min; s.copy(w).addScaledVector(ax, -n); d = n; }
  const a = (d * d + UPPER * UPPER - FORE * FORE) / (2 * d), h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a));
  want.copy(w).addScaledVector(fingers, -FORE).lerp(pole, 0.4).sub(s); want.addScaledVector(ax, -want.dot(ax));
  if (want.lengthSq() < 1e-8) want.set(0, -1, 0).addScaledVector(ax, ax.y);
  return out.copy(s).addScaledVector(ax, a).addScaledVector(want.normalize(), h);
}

// ---------- Malha ----------
/** [rugosidade, metal, grão]: lido pelo material das mãos e das armas. */
type Rm = [number, number, number];
const SKIN: Rm = [0.52, 0, 0.35], GLOVE: Rm = [0.8, 0, 1], PAD: Rm = [0.72, 0, 0.6], CLOTH: Rm = [0.95, 0, 1.6];
const cSkin = 0xa8714e, cGlove = 0x17191e, cPad = 0x24272e, cHem = 0x0c0d10, cSleeve = 0x35383a, cTrim = 0x12a9c4;
type W = [number, number][];
interface Ring { c: V; r: V; u: V; rx: number; ry: number; w: W; e?: number; fold?: number }

class Skin {
  pos: number[] = []; col: number[] = []; rm: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = []; nor: number[] = [];
  private push(p: V, hex: number, rm: Rm, w: W, n: V) {
    const c = new THREE.Color(hex); this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.rm.push(...rm);
    for (let i = 0; i < 4; i++) { this.si.push(w[i]?.[0] ?? 0); this.sw.push(w[i]?.[1] ?? 0); }
  }
  add(g: THREE.BufferGeometry, hex: number, rm: Rm, w: W) {
    const o = this.pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) this.push(v3().fromBufferAttribute(p, i), hex, rm, w, v3().fromBufferAttribute(n, i));
    const ix = g.index; for (let i = 0; i < (ix ? ix.count : p.count); i++) this.idx.push(o + (ix ? ix.getX(i) : i));
  }
  /** Tubo por anéis de superelipse, fechado nas pontas. */
  tube(rings: Ring[], hex: number, rm: Rm, seg = 14, cap = true) {
    const P: V[] = [], WW: W[] = [], ix: number[] = [], n = rings.length;
    for (const k of rings) for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, e = 2 / (k.e ?? 2), c = Math.cos(a), s = Math.sin(a), f = 1 + (k.fold ? k.fold * Math.sin(a * 3 + k.c.z * 90) : 0);
      P.push(k.c.clone().addScaledVector(k.r, Math.sign(c) * Math.abs(c) ** e * k.rx * f).addScaledVector(k.u, Math.sign(s) * Math.abs(s) ** e * k.ry * f)); WW.push(k.w);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg; ix.push(a, b, c, b, d, c); }
    if (cap) for (const j of [0, n - 1]) { const m = P.length; P.push(rings[j].c.clone()); WW.push(rings[j].w); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg); if (j) ix.push(a, b, m); else ix.push(b, a, m); } }
    // Garante faces para fora, seja qual for o sentido dos eixos do anel
    const flip = v3().crossVectors(rings[0].r, rings[0].u).dot(v3().subVectors(rings[n - 1].c, rings[0].c)) < 0;
    if (flip) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setIndex(ix); g.computeVertexNormals();
    const o = this.pos.length / 3, N = g.attributes.normal; P.forEach((p, i) => this.push(p, hex, rm, WW[i], v3().fromBufferAttribute(N, i))); ix.forEach((i) => this.idx.push(o + i));
  }
  build() {
    const g = new THREE.BufferGeometry();
    for (const [n, a, s] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['rm', this.rm, 3], ['skinWeight', this.sw, 4]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setIndex(this.idx); return mergeVertices(g, 1e-6);
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Dedos: posição da junta na palma, comprimento das falanges, raio e abertura. */
export const FINGERS = [
  { at: [-0.0295, 0.001, -0.09], len: [0.044, 0.026, 0.022], r: 0.0094, yaw: -0.07 },
  { at: [-0.0095, 0.003, -0.095], len: [0.048, 0.03, 0.023], r: 0.0097, yaw: -0.01 },
  { at: [0.0105, 0.002, -0.091], len: [0.044, 0.028, 0.023], r: 0.0092, yaw: 0.05 },
  { at: [0.0285, -0.001, -0.081], len: [0.035, 0.021, 0.02], r: 0.0082, yaw: 0.12 },
  { at: [-0.0215, -0.009, -0.026], len: [0.046, 0.034, 0.027], r: 0.0112, yaw: 0 },
] as const;

export class Arm {
  root = new THREE.Group(); hand: THREE.Bone; upper: THREE.Bone; fore: THREE.Bone; fingers: THREE.Bone[][] = [];
  shoulder: V; pole: V; mesh: THREE.SkinnedMesh; private bind: THREE.Quaternion[] = []; private s = v3(); private e = v3(); private q = new THREE.Quaternion(); private d = v3(); private up = v3();
  constructor(readonly side: 1 | -1, mat: THREE.Material) {
    const S = side, bones: THREE.Bone[] = [], bone = (parent: THREE.Object3D) => { const b = new THREE.Bone(); parent.add(b); bones.push(b); return b; };
    this.shoulder = v3(0.2 * S, -0.34, 0.12); this.pole = v3(0.42 * S, -0.62, 0.02);
    this.upper = bone(this.root); this.fore = bone(this.root); this.hand = bone(this.root); this.upper.position.z = UPPER + FORE; this.fore.position.z = FORE;
    for (const [i, f] of FINGERS.entries()) {
      const chain: THREE.Bone[] = []; let parent: THREE.Object3D = this.hand;
      for (let j = 0; j < 3; j++) { const b = bone(parent); if (j) b.position.z = -f.len[j - 1]; else b.position.set(f.at[0] * S, f.at[1], f.at[2]); chain.push(b); parent = b; }
      const q = new THREE.Quaternion(); if (i === 4) basis(v3(-0.62 * S, -0.3, -0.72), v3(0.55 * S, -0.8, -0.2), q); else q.setFromEuler(new THREE.Euler(0, -f.yaw * S, 0));
      chain[0].quaternion.copy(q); this.bind.push(q.clone()); this.fingers.push(chain);
    }
    this.root.updateMatrixWorld(true);
    this.mesh = new THREE.SkinnedMesh(this.geometry(S), mat); this.mesh.frustumCulled = false; this.root.add(this.mesh); this.mesh.bind(new THREE.Skeleton(bones));
  }
  private geometry(S: 1 | -1) {
    const k = new Skin(), X = v3(1, 0, 0), Y = v3(0, 1, 0), HAND = 2, FOREB = 1;
    // Manga, com dobras de tecido, e punho
    const sleeve: Ring[] = [], bend = (z: number): W => { const t = step(FORE - 0.05, FORE + 0.05, z); return [[FOREB, 1 - t], [0, t]]; };
    for (let i = 0; i <= 22; i++) { const z = 0.046 + (i / 22) * (FORE + UPPER - 0.1); sleeve.push({ c: v3(0, 0, z), r: X, u: Y, rx: mix(0.034, 0.053, Math.min(1, z / 0.24)) + 0.0016 * Math.sin(i * 2.1), ry: mix(0.031, 0.05, Math.min(1, z / 0.24)) + 0.0016 * Math.cos(i * 1.7), w: bend(z), fold: 0.022 }); }
    k.tube(sleeve, cSleeve, CLOTH, 20);
    const cuff = (z0: number, z1: number, rx: number, ry: number, hex: number, rm: Rm, w: W) => k.tube([0, 0.2, 0.8, 1].map((t, i) => ({ c: v3(0, 0, mix(z0, z1, t)), r: X, u: Y, rx: rx - (i % 3 ? 0 : 0.0022), ry: ry - (i % 3 ? 0 : 0.0022), w })), hex, rm, 20);
    cuff(0.036, 0.058, 0.0365, 0.0335, 0x26292b, CLOTH, [[FOREB, 1]]); cuff(0.062, 0.0655, 0.0368, 0.034, cTrim, PAD, [[FOREB, 1]]);
    // Punho de pele entre a manga e a luva
    k.tube([0.056, 0.044, 0.036, 0.028, 0.02, 0.01, -0.004].map((z) => ({ c: v3(0, 0, z), r: X, u: Y, rx: 0.0262, ry: 0.0192, w: [[FOREB, step(0.002, 0.044, z)], [HAND, 1 - step(0.002, 0.044, z)]] as W })), cSkin, SKIN, 16);
    // Palma enluvada
    const palm: Ring[] = [[0.012, 0.0285, 0.0215, 0], [0, 0.03, 0.0215, 0], [-0.018, 0.035, 0.0205, -0.001], [-0.04, 0.0395, 0.0185, -0.001], [-0.064, 0.0415, 0.0165, 0], [-0.084, 0.0405, 0.0145, 0.001], [-0.096, 0.0365, 0.011, 0.001], [-0.101, 0.03, 0.007, 0.001]].map(([z, rx, ry, y]) => ({ c: v3(0.0005 * S, y, z), r: X, u: Y, rx, ry, e: 2.5, w: [[HAND, 1]] as W }));
    k.tube(palm, cGlove, GLOVE, 22);
    k.tube([0.016, 0.013, -0.009, -0.012].map((z, i) => ({ c: v3(0, 0, z), r: X, u: Y, rx: i % 3 ? 0.0338 : 0.0315, ry: i % 3 ? 0.0246 : 0.0225, w: [[HAND, 1]] as W })), cPad, PAD, 20);
    k.add(new THREE.SphereGeometry(1, 14, 10).scale(0.0165, 0.0145, 0.03).rotateY(0.5 * S).translate(-0.0225 * S, -0.0095, -0.036), cGlove, GLOVE, [[HAND, 1]]);
    k.add(new THREE.SphereGeometry(1, 12, 8).scale(0.012, 0.0115, 0.03).translate(0.026 * S, -0.0085, -0.034), cGlove, GLOVE, [[HAND, 1]]);
    for (const [i, f] of FINGERS.entries()) this.finger(k, i, f);
    return k.build();
  }
  private finger(k: Skin, i: number, f: (typeof FINGERS)[number]) {
    const b0 = 3 + i * 3, L = f.len[0] + f.len[1] + f.len[2], j1 = f.len[0], j2 = j1 + f.len[1], base = this.fingers[i][0], o = base.getWorldPosition(v3()), q = base.getWorldQuaternion(new THREE.Quaternion());
    const X = v3(1, 0, 0).applyQuaternion(q), Y = v3(0, 1, 0).applyQuaternion(q), D = v3(0, 0, -1).applyQuaternion(q);
    const w = (t: number): W => { const a = step(j1 - 0.006, j1 + 0.006, t), b = step(j2 - 0.005, j2 + 0.005, t), h = i === 4 ? step(0.004, -0.012, t) : step(0.007, -0.007, t); return t < j1 * 0.5 ? [[2, h], [b0, 1 - h]] : [[b0, 1 - a], [b0 + 1, a * (1 - b)], [b0 + 2, a * b]]; };
    // Raio: engrossa nas juntas e afina até a ponta
    const rad = (t: number) => f.r * (mix(1.08, 0.8, t / L) + 0.07 * Math.exp(-(((t - j1) / 0.007) ** 2)) + 0.05 * Math.exp(-(((t - j2) / 0.006) ** 2)));
    const ring = (t: number, r: number): Ring => ({ c: o.clone().addScaledVector(D, t), r: X, u: Y, rx: r, ry: r * 0.94, w: w(t), e: 2.15 }), hem = i === 4 ? j1 + 0.007 : j1 + 0.004;
    const skin: Ring[] = []; for (let t = hem - 0.008; t < L - f.r * 0.8; t += 0.0035) skin.push(ring(t, rad(t)));
    for (const a of [0.25, 0.55, 0.8, 0.95]) skin.push(ring(L - f.r * 0.8 * (1 - a), rad(L) * Math.sqrt(1 - a * a)));
    k.tube(skin, cSkin, SKIN, 12);
    const glove: Ring[] = []; for (let t = -0.012; t < hem; t += 0.004) glove.push(ring(t, rad(t) + 0.0016)); k.tube(glove, cGlove, GLOVE, 12);
    k.tube([ring(hem - 0.004, rad(hem) + 0.0016), ring(hem - 0.003, rad(hem) + 0.0026), ring(hem - 0.0005, rad(hem) + 0.0026), ring(hem + 0.0006, rad(hem) + 0.001)], cHem, GLOVE, 12);
    // Unha e proteção da junta
    const place = (g: THREE.BufferGeometry, t: number, y: number) => g.applyQuaternion(q).translate(...o.clone().addScaledVector(D, t).addScaledVector(Y, y).toArray());
    k.add(place(new THREE.SphereGeometry(1, 10, 6).scale(f.r * 0.62, 0.0014, 0.0062), L - 0.0075, rad(L) * 0.8), 0xc99a80, [0.3, 0, 0], [[b0 + 2, 1]]);
    if (i < 4) k.add(place(new THREE.SphereGeometry(1, 12, 8).scale(f.r * 0.92, 0.0055, 0.0105), 0.002, f.r * 0.98), cPad, PAD, [[2, 0.5], [b0, 0.5]]);
  }
  /** Leva o centro da palma até `p`, com dedos para `f`, palma para `palm` e a pose de dedos `h` (17 ângulos em graus). */
  pose(p: V, f: V, palm: V, h: ArrayLike<number>) { basis(f, palm, this.q); this.poseQ(p, this.q, h); }
  poseQ(p: V, q: THREE.Quaternion, h: ArrayLike<number>) {
    const w = this.hand.position.copy(PALM).applyQuaternion(q).negate().add(p); this.hand.quaternion.copy(q);
    this.d.set(0, 0, -1).applyQuaternion(q); this.up.set(0, -1, 0).applyQuaternion(q);
    solveElbow(this.s.copy(this.shoulder), w, this.d, this.pole, this.e);
    this.fore.position.copy(this.e); basis(this.d.subVectors(w, this.e), this.up, this.fore.quaternion);
    this.upper.position.copy(this.s); basis(this.d.subVectors(this.e, this.s), this.up, this.upper.quaternion);
    const R = Math.PI / 180, S = this.side;
    for (let i = 0; i < 4; i++) {
      const c = this.fingers[i]; e1.set(-h[i * 3] * R, -h[12] * R * (i - 1.5) * 0.5 * S, 0); c[0].quaternion.copy(this.bind[i]).multiply(q1.setFromEuler(e1));
      c[1].rotation.x = -h[i * 3 + 1] * R; c[2].rotation.x = -h[i * 3 + 2] * R;
    }
    const t = this.fingers[4]; e1.set(-h[14] * R, h[13] * R * S, 0); t[0].quaternion.copy(this.bind[4]).multiply(q1.setFromEuler(e1)); t[1].rotation.x = -h[15] * R; t[2].rotation.x = -h[16] * R;
  }
  palm(out: V) { return out.copy(PALM).applyQuaternion(this.hand.quaternion).add(this.hand.position); }
}
const e1 = new THREE.Euler(), q1 = new THREE.Quaternion();
