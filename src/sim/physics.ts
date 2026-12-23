import type { Box, Mat } from './map';
import type { V3 } from './math';

export const BODY_R = 0.34, STEP = 0.36, STAND_H = 1.8, CROUCH_H = 1.25;

export function overlaps(boxes: Box[], x: number, y: number, z: number, h: number, r = BODY_R): boolean {
  for (const b of boxes)
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1) return true;
  return y < 0;
}
/** Topo mais alto sob os pés, até `maxY`. */
export function floorBelow(boxes: Box[], x: number, z: number, maxY: number, r = BODY_R): number {
  let top = 0;
  for (const b of boxes)
    if (b.y1 <= maxY && b.y1 > top && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) top = b.y1;
  return top;
}

export interface Mover { pos: V3; vel: V3; grounded: boolean; height: number }
const EPS = 1e-4;

export function moveBody(boxes: Box[], m: Mover, dt: number): void {
  const p = m.pos;
  const near: Box[] = [];
  const rx = Math.abs(m.vel.x * dt) + BODY_R + 0.05, rz = Math.abs(m.vel.z * dt) + BODY_R + 0.05;
  for (const b of boxes) if (p.x + rx > b.x0 && p.x - rx < b.x1 && p.z + rz > b.z0 && p.z - rz < b.z1) near.push(b);

  const wasGrounded = m.grounded;
  for (const axis of ['x', 'z'] as const) {
    const d = m.vel[axis] * dt;
    if (!d) continue;
    const old = p[axis];
    p[axis] = old + d;
    if (!overlaps(near, p.x, p.y, p.z, m.height)) continue;
    if (wasGrounded) {
      const top = floorBelow(near, p.x, p.z, p.y + STEP);
      if (top > p.y && !overlaps(near, p.x, top + EPS, p.z, m.height)) { p.y = top + EPS; continue; }
    }
    p[axis] = old; m.vel[axis] = 0;
  }

  const dy = m.vel.y * dt;
  if (dy > 0) {
    if (overlaps(near, p.x, p.y + dy, p.z, m.height)) m.vel.y = 0; else p.y += dy;
    m.grounded = false;
    return;
  }
  const floor = floorBelow(near, p.x, p.z, p.y + 0.01);
  if (p.y + dy <= floor + EPS || (wasGrounded && p.y - floor <= STEP)) { p.y = floor + EPS; m.vel.y = 0; m.grounded = true; }
  else { p.y += dy; m.grounded = false; }
}

export interface RayHit { t: number; nx: number; ny: number; nz: number }
/** Interseção raio-caixa; devolve a distância ou -1. */
export function rayBox(o: V3, d: V3, b: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }, max: number, out?: RayHit): number {
  let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    const oo = i === 0 ? o.x : i === 1 ? o.y : o.z, dd = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const lo = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, hi = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1;
    if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return -1; continue; }
    let a = (lo - oo) / dd, c = (hi - oo) / dd, s = -1;
    if (a > c) { const q = a; a = c; c = q; s = 1; }
    if (a > t0) { t0 = a; ax = i; sg = s; }
    if (c < t1) t1 = c;
    if (t0 > t1) return -1;
  }
  if (out) { out.t = t0; out.nx = ax === 0 ? sg : 0; out.ny = ax === 1 ? sg : 0; out.nz = ax === 2 ? sg : 0; }
  return t0;
}
export function raycast(boxes: Box[], o: V3, d: V3, max: number): RayHit | null {
  const cur: RayHit = { t: 0, nx: 0, ny: 0, nz: 0 };
  let best: RayHit | null = null, lim = max;
  for (const b of boxes) {
    const t = rayBox(o, d, b, lim, cur);
    if (t >= 0 && t < lim) { lim = t; best = { ...cur }; }
  }
  if (d.y < 0) { const t = -o.y / d.y; if (t >= 0 && t < lim) best = { t, nx: 0, ny: 1, nz: 0 }; }
  return best;
}
export function clearLine(boxes: Box[], a: V3, b: V3): boolean {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const l = Math.hypot(d.x, d.y, d.z) || 1e-6;
  d.x /= l; d.y /= l; d.z /= l;
  for (const q of boxes) if (rayBox(a, d, q, l - 0.01) >= 0) return false;
  return true;
}

export interface Slab { t0: number; t1: number; n0: V3; n1: V3; box: Box }
type BoxLike = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
/** Interseção raio-caixa com entrada, saída e normais (entrada fica {0,0,0} se a origem estiver dentro). */
export function raySlab(o: V3, d: V3, b: BoxLike, max: number): Omit<Slab, 'box'> | null {
  let t0 = 0, t1 = max, a0 = -1, s0 = 0, a1 = -1, s1 = 0;
  for (let i = 0; i < 3; i++) {
    const oo = i === 0 ? o.x : i === 1 ? o.y : o.z, dd = i === 0 ? d.x : i === 1 ? d.y : d.z;
    const lo = i === 0 ? b.x0 : i === 1 ? b.y0 : b.z0, hi = i === 0 ? b.x1 : i === 1 ? b.y1 : b.z1;
    if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) return null; continue; }
    let a = (lo - oo) / dd, c = (hi - oo) / dd, sa = -1, sc = 1;
    if (a > c) { const q = a; a = c; c = q; sa = 1; sc = -1; }
    if (a > t0) { t0 = a; a0 = i; s0 = sa; }
    if (c < t1) { t1 = c; a1 = i; s1 = sc; }
    if (t0 > t1) return null;
  }
  const n = (ax: number, s: number): V3 => ({ x: ax === 0 ? s : 0, y: ax === 1 ? s : 0, z: ax === 2 ? s : 0 });
  return { t0, t1, n0: n(a0, s0), n1: n(a1, s1) };
}
/** Todas as caixas atravessadas pelo raio, da mais próxima à mais distante. Ignora caixas que contêm a origem. */
export function raycastAll(boxes: Box[], o: V3, d: V3, max: number): Slab[] {
  const out: Slab[] = [];
  for (const b of boxes) {
    const s = raySlab(o, d, b, max);
    if (s && s.t1 > s.t0 && (s.n0.x || s.n0.y || s.n0.z)) out.push({ ...s, box: b });
  }
  return out.sort((p, q) => p.t0 - q.t0);
}

/** Material da superfície onde o pé pisa (a mais alta que não passa de `maxY`). */
export function floorMat(boxes: Box[], x: number, z: number, maxY: number): Mat | 'ground' {
  let top = 0, mat: Mat | 'ground' = 'ground';
  for (const b of boxes) if (b.y1 <= maxY && b.y1 > top && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) { top = b.y1; mat = b.mat; }
  return mat;
}
