import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INDOOR, type Box, type GameMap, type Lamp, type Mat } from '../sim/map';
import { makeRng, type V3 } from '../sim/math';
import { clearLine, rayBox } from '../sim/physics';
import { canvasTex, glowTex, groundTex, makeTextures, signTex, TEX_SCALE } from './textures';

interface Buf { pos: number[]; col: number[]; uv: number[]; idx: number[] }
const newBuf = (): Buf => ({ pos: [], col: [], uv: [], idx: [] });
const toGeo = (b: Buf) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setIndex(b.idx); return g;
};
const MOON = new THREE.Vector3(-0.45, 0.8, -0.4).normalize(), MOON_C = [0.2, 0.27, 0.46];
const SKY_C = [0.2, 0.2, 0.36], BOUNCE_C = [0.13, 0.08, 0.15];
export const FOG = 0x130f26;

/** Calcula a luz uma única vez no carregamento e a grava nos vértices. */
class Baker {
  private lamps: { l: Lamp; c: THREE.Color; near: Box[] }[];
  constructor(private boxes: Box[], lamps: Lamp[]) {
    this.lamps = lamps.map((l) => ({ l, c: new THREE.Color(l.color), near: boxes.filter((b) => b.x1 > l.x - l.range && b.x0 < l.x + l.range && b.z1 > l.z - l.range && b.z0 < l.z + l.range) }));
  }
  at(p: V3, n: V3, near: Box[]): [number, number, number] {
    const o = { x: p.x + n.x * 0.06, y: p.y + n.y * 0.06, z: p.z + n.z * 0.06 };
    // Oclusão: quão fechado está o entorno, e se há céu acima
    const t: V3 = Math.abs(n.y) > 0.5 ? { x: 1, y: 0, z: 0 } : { x: n.z, y: 0, z: -n.x }, b = { x: n.y * t.z - n.z * t.y, y: n.z * t.x - n.x * t.z, z: n.x * t.y - n.y * t.x };
    let open = 0;
    for (const [i, j] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
      const k = Math.sqrt(1 - Math.min(1, i * i + j * j)), d = { x: n.x * k + t.x * i + b.x * j, y: n.y * k + t.y * i + b.y * j, z: n.z * k + t.z * i + b.z * j };
      let m = 2.2; for (const q of near) { const h = rayBox(o, d, q, m); if (h >= 0) m = h; }
      open += m / 2.2;
    }
    const ao = 0.25 + 0.75 * (open / 5);
    const covered = o.x > INDOOR.x0 - 0.3 && o.x < INDOOR.x1 + 0.3 && o.z > INDOOR.z0 - 0.3 && o.y < INDOOR.y1 - 0.25;
    const sky = (0.55 + 0.45 * n.y) * (covered ? 0.4 : 1), out = [0, 1, 2].map((i) => (SKY_C[i] * sky + BOUNCE_C[i]) * ao) as [number, number, number];
    const md = n.x * MOON.x + n.y * MOON.y + n.z * MOON.z;
    if (md > 0 && !covered && clearLine(this.boxes, o, { x: o.x + MOON.x * 40, y: o.y + MOON.y * 40, z: o.z + MOON.z * 40 })) for (let i = 0; i < 3; i++) out[i] += MOON_C[i] * md;
    for (const { l, c, near: nb } of this.lamps) {
      const dx = l.x - o.x, dy = l.y - o.y, dz = l.z - o.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.range * l.range) continue;
      const d = Math.sqrt(d2) || 0.01, nl = (n.x * dx + n.y * dy + n.z * dz) / d;
      if (nl <= 0 || !clearLine(nb, o, l)) continue;
      const f = 1 - d2 / (l.range * l.range), e = (l.power * f * f * (0.15 + 0.85 * nl)) / (2.5 + d2 * 0.32);
      out[0] += c.r * e * ao; out[1] += c.g * e * ao; out[2] += c.b * e * ao;
    }
    return out;
  }
  quad(buf: Buf, o: V3, u: V3, v: V3, n: V3, cell: number, scale: number, tint: THREE.Color) {
    const lu = Math.hypot(u.x, u.y, u.z), lv = Math.hypot(v.x, v.y, v.z), nu = Math.max(1, Math.round(lu / cell)), nv = Math.max(1, Math.round(lv / cell)), base = buf.pos.length / 3;
    const lo = { x: Math.min(o.x, o.x + u.x + v.x), y: Math.min(o.y, o.y + u.y + v.y), z: Math.min(o.z, o.z + u.z + v.z) }, hi = { x: Math.max(o.x, o.x + u.x + v.x), y: Math.max(o.y, o.y + u.y + v.y), z: Math.max(o.z, o.z + u.z + v.z) }, M = 2.4;
    const near = this.boxes.filter((b) => b.x1 > lo.x - M && b.x0 < hi.x + M && b.y1 > lo.y - M && b.y0 < hi.y + M && b.z1 > lo.z - M && b.z0 < hi.z + M);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = i / nu, c = j / nv, p = { x: o.x + u.x * a + v.x * c, y: o.y + u.y * a + v.y * c, z: o.z + u.z * a + v.z * c };
      // Amostra um pouco para dentro das bordas, evitando cantos dentro de paredes
      const ia = Math.min(Math.max(a, 0.08 / lu), 1 - 0.08 / lu), ic = Math.min(Math.max(c, 0.08 / lv), 1 - 0.08 / lv);
      const L = this.at({ x: o.x + u.x * ia + v.x * ic, y: o.y + u.y * ia + v.y * ic, z: o.z + u.z * ia + v.z * ic }, n, near);
      buf.pos.push(p.x, p.y, p.z); buf.col.push(L[0] * tint.r, L[1] * tint.g, L[2] * tint.b);
      if (n.y) buf.uv.push(p.x / scale, -p.z / scale); else buf.uv.push((n.x ? -n.x * p.z : n.z * p.x) / scale, p.y / scale);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; buf.idx.push(a, b, d, a, d, c); }
  }
}

/** Compensa fotos muito escuras, para ninguém sumir na frente de uma caixa preta. */
const PHOTO_GAIN: Partial<Record<Mat, number>> = { container: 4, crate: 2.6 };

export interface Level { root: THREE.Group; update(t: number): void }
const pause = () => new Promise((r) => setTimeout(r));

export async function buildLevel(map: GameMap, envMap: THREE.Texture, progress: (p: number) => void, photos: Partial<Record<Mat, THREE.Texture>> = {}): Promise<Level> {
  const root = new THREE.Group(), stat = new THREE.Group(), rng = makeRng(9), baker = new Baker(map.boxes, map.lamps);
  const tex = { ...makeTextures(), ...photos }, bufs = new Map<Mat, Buf>();
  if (!photos.car && photos.metal) tex.car = photos.metal;
  let slice = performance.now();
  for (let i = 0; i < map.boxes.length; i++) {
    const b = map.boxes[i];
    if (b.mat === 'car') continue;
    let buf = bufs.get(b.mat); if (!buf) bufs.set(b.mat, (buf = newBuf()));
    const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, s = TEX_SCALE[b.mat], t = new THREE.Color(b.tint), cell = b.mat === 'facade' ? 1.6 : 1.1;
    const q = (o: V3, u: V3, v: V3, n: V3) => baker.quad(buf, o, u, v, n, cell, s, t);
    if (b.x1 < 40.5) q({ x: b.x1, y: b.y0, z: b.z1 }, { x: 0, y: 0, z: -d }, { x: 0, y: h, z: 0 }, { x: 1, y: 0, z: 0 });
    if (b.x0 > -40.5) q({ x: b.x0, y: b.y0, z: b.z0 }, { x: 0, y: 0, z: d }, { x: 0, y: h, z: 0 }, { x: -1, y: 0, z: 0 });
    if (b.z1 < 30.5) q({ x: b.x0, y: b.y0, z: b.z1 }, { x: w, y: 0, z: 0 }, { x: 0, y: h, z: 0 }, { x: 0, y: 0, z: 1 });
    if (b.z0 > -30.5) q({ x: b.x1, y: b.y0, z: b.z0 }, { x: -w, y: 0, z: 0 }, { x: 0, y: h, z: 0 }, { x: 0, y: 0, z: -1 });
    if (b.y1 < 8.9) q({ x: b.x0, y: b.y1, z: b.z1 }, { x: w, y: 0, z: 0 }, { x: 0, y: 0, z: -d }, { x: 0, y: 1, z: 0 });
    if (b.y0 > 0.01) q({ x: b.x0, y: b.y0, z: b.z0 }, { x: w, y: 0, z: 0 }, { x: 0, y: 0, z: d }, { x: 0, y: -1, z: 0 });
    if (performance.now() - slice > 40) { progress((i / map.boxes.length) * 0.7); await pause(); slice = performance.now(); }
  }
  for (const [m, b] of bufs) stat.add(new THREE.Mesh(toGeo(b), new THREE.MeshBasicMaterial({ map: tex[m], vertexColors: true, color: photos[m] ? new THREE.Color(0x8a8e9a).multiplyScalar(PHOTO_GAIN[m] ?? 1) : 0xffffff })));

  // Chão de asfalto
  const gb = newBuf(), white = new THREE.Color(1, 1, 1);
  for (let x = -40; x < 40; x += 10) { for (let z = -30; z < 30; z += 10) baker.quad(gb, { x, y: 0, z: z + 10 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, { x: 0, y: 1, z: 0 }, 0.8, 11, white); progress(0.7 + ((x + 40) / 80) * 0.25); await pause(); }
  root.add(new THREE.Mesh(toGeo(gb), new THREE.MeshBasicMaterial({ map: groundTex(), vertexColors: true })));

  // Letreiros e brilho
  const glow = glowTex(), plane = new THREE.PlaneGeometry(1, 1), flicker: THREE.MeshBasicMaterial[] = [];
  const glowBuf: THREE.BufferGeometry[] = [];
  map.signs.forEach((s, i) => {
    const css = '#' + s.color.toString(16).padStart(6, '0'), mat = new THREE.MeshBasicMaterial({ map: signTex(s.text, css, s.w, s.h), toneMapped: false });
    const m = new THREE.Mesh(plane, mat); m.scale.set(s.w, s.h, 1); m.position.set(s.x + s.nx * 0.03, s.y, s.z + s.nz * 0.03); m.rotation.y = Math.atan2(s.nx, s.nz); stat.add(m);
    if (i % 5 === 2) flicker.push(mat);
    const g = new THREE.PlaneGeometry(s.w * 2.1, s.h * 3.2).rotateY(m.rotation.y).translate(s.x + s.nx * 0.12, s.y, s.z + s.nz * 0.12), c = new THREE.Color(s.color);
    g.setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [c.r, c.g, c.b]), 3)); glowBuf.push(g);
  });
  // Faixas de neon nas quinas e lâmpadas
  const strips: THREE.BufferGeometry[] = [];
  const strip = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number, k = 1.5) => {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c = new THREE.Color(hex);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }).flatMap(() => [c.r * k, c.g * k, c.b * k]), 3)); strips.push(g);
  };
  const CY = 0x18e0ff, PK = 0xff2a8a, AM = 0xff9a30, VI = 0x9a4dff;
  for (const [s, a, b] of [[-1, CY, VI], [1, PK, AM]]) {
    const X = (p: number, q: number): [number, number] => (s < 0 ? [-q, -p] : [p, q]);
    strip(...X(16, 28), 3.3, 3.38, -8.98, -8.9, a); strip(...X(2, 11), 3.3, 3.38, -8.98, -8.9, b);
    strip(...X(16, 28), 3.3, 3.38, -16.1, -16.02, b); strip(...X(8, 20), 7.02, 7.12, 11.7, 11.78, a);
    strip(...X(29.15, 30.05), 4, 4.08, -6, 6, a); strip(...X(39.9, 39.98), 3.2, 3.3, -30, 30, a);
    strip(...X(13, 14), 3.12, 3.19, 15.9, 16.1, 0xcfe4ff, 2); strip(...X(13, 14), 6.92, 6.99, 23.9, 24.1, 0xcfe4ff, 2); strip(...X(13.4, 13.6), 3.12, 3.19, 22, 26, a); strip(...X(13.4, 13.6), 6.92, 6.99, 14, 18, b);
  }
  strip(-7, 7, 3.24, 3.32, 9.22, 9.29, VI); strip(-40, 40, 7.2, 7.3, -29.98, -29.9, VI); strip(-2, 2, 6.92, 6.99, 15.9, 16.1, CY); strip(-0.6, 0.6, 3.12, 3.19, 16.9, 17.1, AM, 2);
  for (const z of [-0.04, 3.02]) strip(-2, 2, 3.12, 3.2, z, z + 0.02, AM);
  stat.add(new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ vertexColors: true })));

  // Janelas acesas nas fachadas
  const lit: THREE.Matrix4[] = [], cols: THREE.Color[] = [], dm = new THREE.Object3D();
  for (const b of map.boxes) if (b.mat === 'facade') for (const [ax, at, n, from, to] of [['x', b.z1, 1, b.x0, b.x1], ['x', b.z0, -1, b.x0, b.x1], ['z', b.x1, 1, b.z0, b.z1], ['z', b.x0, -1, b.z0, b.z1]] as const) {
    if (Math.abs(at) > (ax === 'x' ? 30.5 : 40.5)) continue;
    for (let q = from + 1.3; q < to - 1; q += 2.1) for (const y of [4.6, 7.4]) {
      const px = ax === 'x' ? q : at + n * 0.02, pz = ax === 'x' ? at + n * 0.02 : q;
      if (Math.abs(px) > 40.1 || Math.abs(pz) > 30.1 || map.signs.some((s) => Math.hypot(s.x - px, s.z - pz) < s.w / 2 + 0.9 && Math.abs(s.y - y) < s.h / 2 + 0.8)) continue;
      dm.position.set(px, y, pz); dm.rotation.y = ax === 'x' ? (n > 0 ? 0 : Math.PI) : (n * Math.PI) / 2; dm.scale.set(1.15, 1.5, 1); dm.updateMatrix(); lit.push(dm.matrix.clone());
      const on = rng() < 0.38; cols.push(new THREE.Color(on ? [0xffc070, 0x7fd8ff, 0xff86b8, 0xffe0b0][Math.floor(rng() * 4)] : 0x10131f).multiplyScalar(on ? 0.35 + rng() * 0.55 : 1));
    }
  }
  const winTex = canvasTex(64, 96, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 96); c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 8; y < 60; y += 6) c.fillRect(4, y, 56, 2); c.fillStyle = '#111'; c.fillRect(0, 0, 64, 4); c.fillRect(0, 92, 64, 4); c.fillRect(0, 0, 4, 96); c.fillRect(60, 0, 4, 96); c.fillRect(30, 0, 4, 96); }, false);
  const wins = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: winTex }), lit.length);
  lit.forEach((m, i) => { wins.setMatrixAt(i, m); wins.setColorAt(i, cols[i]); }); stat.add(wins);

  // Carros
  const paint = (hex: number) => new THREE.MeshStandardMaterial({ color: hex, metalness: 0.6, roughness: 0.32, envMap, envMapIntensity: 0.8 });
  const shape = new THREE.Shape(); shape.moveTo(-2.15, 0.3); for (const [x, y] of [[-2.2, 0.72], [-1.95, 0.9], [-1.2, 0.95], [-0.75, 1.38], [0.45, 1.42], [1.2, 0.98], [2.05, 0.8], [2.2, 0.55], [2.15, 0.3]]) shape.lineTo(x, y);
  const body = new THREE.ExtrudeGeometry(shape, { depth: 1.62, bevelSize: 0.07, bevelThickness: 0.1, bevelSegments: 2 }).translate(0, 0, -0.81);
  const glass = new THREE.Shape(); for (const [i, [x, y]] of [[-1.05, 0.98], [-0.68, 1.32], [0.4, 1.35], [0.98, 1]].entries()) i ? glass.lineTo(x, y) : glass.moveTo(x, y);
  const dark = mergeGeometries([...[-1.4, 1.4].flatMap((x) => [-0.8, 0.8].map((z) => new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16).rotateX(Math.PI / 2).translate(x, 0.36, z).toNonIndexed())), new THREE.ExtrudeGeometry(glass, { depth: 1.86, bevelEnabled: false }).translate(0, 0, -0.93)]);
  const darkM = new THREE.MeshStandardMaterial({ color: 0x0a0c12, metalness: 0.6, roughness: 0.18, envMap });
  const carGlow = (hex: number, x: number) => new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 1.5).translate(x, 0.72, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.6) }));
  for (const c of map.cars) { const g = new THREE.Group(); g.add(new THREE.Mesh(body, paint(c.color)), new THREE.Mesh(dark, darkM), carGlow(0xd8f0ff, 2.23), carGlow(0xff1a30, -2.25)); g.position.set(c.x, 0, c.z); if (c.dir < 0) g.rotation.y = Math.PI; stat.add(g); }

  root.add(stat);
  const glows = new THREE.Mesh(mergeGeometries(glowBuf), new THREE.MeshBasicMaterial({ map: glow, vertexColors: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); root.add(glows);

  // Céu
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: canvasTex(4, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#05050f'); g.addColorStop(0.32, '#130d2b'); g.addColorStop(0.45, '#4a1d55'); g.addColorStop(0.5, '#8a2f62'); g.addColorStop(0.56, '#3a1846'); g.addColorStop(1, '#0a0816'); c.fillStyle = g; c.fillRect(0, 0, 4, 256); }, false) }));
  sky.renderOrder = -2; root.add(sky);
  root.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  progress(1);
  return {
    root,
    update(t) {
      flicker.forEach((m, i) => m.color.setScalar(Math.sin(t * 31 + i * 9) * Math.sin(t * 2.3 + i * 4) > 0.72 ? 0.25 : 1));
    },
  };
}
