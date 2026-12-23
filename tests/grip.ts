import * as THREE from 'three';
import { Arm, FINGERS } from '../src/client/arms';

const H = 0.001;
/** Sólido a partir de uma malha: raios em X numa grade de 1 mm em (y, z); a soma dos cruzamentos diz o que é dentro. */
export class Solid {
  private rays = new Map<number, [number, number][]>();
  constructor(...geos: (THREE.BufferGeometry | undefined)[]) {
    for (const g of geos) {
      if (!g?.attributes.position) continue; const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, at = (i: number) => (ix ? ix.getX(i) : i);
      for (let i = 0; i < n; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)], ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
        const D = (by - ay) * (cz - az) - (bz - az) * (cy - ay); if (Math.abs(D) < 1e-14) continue;
        for (let j = Math.ceil((Math.min(ay, by, cy)) / H - 0.137); j <= Math.floor(Math.max(ay, by, cy) / H - 0.137); j++) for (let k = Math.ceil(Math.min(az, bz, cz) / H - 0.271); k <= Math.floor(Math.max(az, bz, cz) / H - 0.271); k++) {
          const y = (j + 0.137) * H, z = (k + 0.271) * H, u = ((y - ay) * (cz - az) - (z - az) * (cy - ay)) / D, v = ((by - ay) * (z - az) - (bz - az) * (y - ay)) / D;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const key = j * 100003 + k; let r = this.rays.get(key); if (!r) this.rays.set(key, (r = [])); r.push([ax + u * (bx - ax) + v * (cx - ax), D > 0 ? -1 : 1]);
        }
      }
    }
  }
  inside(x: number, y: number, z: number) { const r = this.rays.get(Math.round(y / H - 0.137) * 100003 + Math.round(z / H - 0.271)); if (!r) return false; let s = 0; for (const [q, d] of r) if (q < x) s += d; return s > 0; }
}

export interface Probe { bone: number; p: THREE.Vector3; finger: number; joint: number }
/** Pontos na pele, encolhidos `slack` metros (a carne cede). Dedo 5 = palma. */
let palmGeo: THREE.BufferGeometry | undefined;
export function probes(slack = 0.0025, side: 1 | -1 = -1): Probe[] {
  const out: Probe[] = [];
  FINGERS.forEach((f, i) => f.len.forEach((L, j) => {
    const r = f.r * (0.98 - 0.09 * j) - slack;
    for (let a = 0.1; a <= 1.001; a += 0.15) for (let k = 0; k < 8; k++) { const end = j === 2 && a > 0.9, q = (k / 8) * Math.PI * 2; out.push({ bone: 3 + i * 3 + j, finger: i, joint: j, p: new THREE.Vector3(Math.cos(q) * r * (end ? 0.4 : 1), Math.sin(q) * r * (end ? 0.4 : 1), -L * a + (end ? slack : 0)) }); }
  }));
  // Palma: vértices reais da malha voltados para a arma, empurrados para dentro da carne
  const g = (palmGeo ??= new Arm(-1, new THREE.MeshBasicMaterial()).mesh.geometry), P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight;
  for (let i = 0; i < P.count; i += 2) if (I.getX(i) === 2 && W.getX(i) > 0.95 && N.getY(i) < -0.35 && P.getZ(i) < 0.004) out.push({ bone: 2, finger: 5, joint: 0, p: new THREE.Vector3(P.getX(i) * (side === 1 ? -1 : 1) - N.getX(i) * slack * (side === 1 ? -1 : 1), P.getY(i) - N.getY(i) * slack, P.getZ(i) - N.getZ(i) * slack) });
  return out;
}
const v = new THREE.Vector3(), m = new THREE.Matrix4();
/** Quantos pontos de cada dedo (0 a 4) e da palma (5) estão dentro do sólido, cujo espaço é `inv` a partir do mundo. */
export function buried(arm: Arm, solid: Solid, inv: THREE.Matrix4, pts: Probe[]): number[] {
  const n = [0, 0, 0, 0, 0, 0], bones = arm.mesh.skeleton.bones; let last = -1;
  for (const q of pts) { if (q.bone !== last) { m.multiplyMatrices(inv, bones[q.bone].matrixWorld); last = q.bone; } v.copy(q.p).applyMatrix4(m); if (solid.inside(v.x, v.y, v.z)) n[q.finger]++; }
  return n;
}
