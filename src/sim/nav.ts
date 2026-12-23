import { HALF_X, HALF_Z, type Box } from './map';
import { floorBelow, overlaps, STAND_H, STEP } from './physics';
import type { V3 } from './math';

interface Node { x: number; y: number; z: number; to: number[]; cost: number[] }

/** Grade de 1 m com várias alturas por célula, gerada a partir das caixas do mapa. */
export class NavGrid {
  nodes: Node[] = [];
  private cells = new Map<number, number[]>();
  private key = (i: number, j: number) => (i + 64) * 256 + (j + 64);

  constructor(private boxes: Box[]) {
    for (let i = -HALF_X; i < HALF_X; i++) for (let j = -HALF_Z; j < HALF_Z; j++) {
      const x = i + 0.5, z = j + 0.5, hs = new Set([0]);
      for (const b of boxes) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) hs.add(b.y1);
      for (const y of hs) {
        if (y > 4 || overlaps(boxes, x, y + STEP, z, STAND_H - STEP, 0.36)) continue;
        const list = this.cells.get(this.key(i, j)) ?? [];
        list.push(this.nodes.length);
        this.cells.set(this.key(i, j), list);
        this.nodes.push({ x, y, z, to: [], cost: [] });
      }
    }
    for (const n of this.nodes) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const m = this.link(n, dx, dz);
      if (m < 0) continue;
      if (dx && dz && (this.link(n, dx, 0) < 0 || this.link(n, 0, dz) < 0)) continue;
      const drop = n.y - this.nodes[m].y;
      n.to.push(m); n.cost.push(Math.hypot(dx, dz) + (drop > 0.7 ? 3 : 0));
    }
  }

  /** Nó vizinho alcançável andando (ou caindo), ou -1. */
  private link(n: Node, dx: number, dz: number): number {
    let best = -1, bestY = -1;
    for (const id of this.cells.get(this.key(Math.floor(n.x + dx), Math.floor(n.z + dz))) ?? []) {
      const m = this.nodes[id], up = m.y - n.y;
      if (up > 0.6 || up < -3.8 || m.y <= bestY) continue;
      const mx = n.x + dx / 2, mz = n.z + dz / 2, top = Math.max(n.y, m.y);
      if (overlaps(this.boxes, mx, top + STEP, mz, STAND_H - STEP, 0.34)) continue;
      // Queda: a coluna acima do destino precisa estar livre (não atravessar pisos)
      if (up < -STEP && overlaps(this.boxes, m.x, m.y + STEP, m.z, n.y + STAND_H - m.y - STEP, 0.34)) continue;
      if (up > STEP) { const f = floorBelow(this.boxes, mx, mz, m.y + 0.01, 0.05); if (f - n.y > STEP || m.y - f > STEP) continue; }
      best = id; bestY = m.y;
    }
    return best;
  }

  nearest(p: V3): number {
    let best = -1, bd = Infinity;
    const ci = Math.floor(p.x), cj = Math.floor(p.z);
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) for (const id of this.cells.get(this.key(i, j)) ?? []) {
      const n = this.nodes[id], d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2 + ((n.y - p.y) * 3) ** 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  /** Há chão contínuo em linha reta entre dois pontos? */
  walkable(a: V3, b: V3): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
    let y = a.y;
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
      let ok = false;
      for (const id of this.cells.get(this.key(Math.floor(x), Math.floor(z))) ?? [])
        if (Math.abs(this.nodes[id].y - y) < 0.6) { y = this.nodes[id].y; ok = true; break; }
      if (!ok || overlaps(this.boxes, x, y + STEP, z, STAND_H - STEP)) return false;
    }
    return true;
  }

  path(from: V3, to: V3): V3[] | null {
    const s = this.nearest(from), g = this.nearest(to);
    if (s < 0 || g < 0) return null;
    const N = this.nodes, goal = N[g];
    const cost = new Map<number, number>([[s, 0]]), prev = new Map<number, number>(), closed = new Set<number>();
    const heap: [number, number][] = [[0, s]];
    const h = (n: Node) => Math.hypot(n.x - goal.x, n.z - goal.z);
    while (heap.length) {
      const [, id] = pop(heap);
      if (id === g) {
        const out: V3[] = [];
        for (let c: number | undefined = g; c !== undefined; c = prev.get(c)) out.push({ x: N[c].x, y: N[c].y, z: N[c].z });
        return out.reverse();
      }
      if (closed.has(id)) continue;
      closed.add(id);
      const n = N[id], base = cost.get(id)!;
      for (let k = 0; k < n.to.length; k++) {
        const c = base + n.cost[k], m = n.to[k];
        if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); prev.set(m, id); push(heap, [c + h(N[m]), m]); }
      }
    }
    return null;
  }
}

function push(h: [number, number][], v: [number, number]) {
  let i = h.push(v) - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
}
function pop(h: [number, number][]): [number, number] {
  const top = h[0], last = h.pop()!;
  if (h.length) {
    h[0] = last;
    for (let i = 0; ;) {
      let c = 2 * i + 1;
      if (c >= h.length) break;
      if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++;
      if (h[i][0] <= h[c][0]) break;
      [h[i], h[c]] = [h[c], h[i]]; i = c;
    }
  }
  return top;
}
