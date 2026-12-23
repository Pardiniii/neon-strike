import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { gunModel } from '../src/client/models';
import { viewGun } from '../src/client/guns';
import type { WeaponId } from '../src/sim/weapons';

const IDS: WeaponId[] = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol', 'knife'];
const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };

describe('modelos de arma', () => {
  for (const id of IDS) {
    it(`${id}: tem cores por vértice e geometria`, () => {
      const m = gunModel(id);
      expect(m.body.attributes.color).toBeDefined();
      expect(m.body.attributes.position.count).toBeGreaterThan(0);
    });
    it(`${id}: cabe no orçamento de triângulos`, () => {
      const m = gunModel(id);
      expect(tris(m.body) + tris(m.glow) + (m.mag ? tris(m.mag) : 0) + (m.bolt ? tris(m.bolt) : 0)).toBeLessThanOrEqual(12000);
    });
  }
  for (const id of ['rifle', 'smg', 'sniper', 'pistol', 'shotgun'] as const) {
    it(`${id}: tem peça móvel (ferrolho, ferrolho da pistola ou bomba)`, () => {
      const m = gunModel(id);
      expect(m.bolt).toBeDefined();
      expect(m.bolt!.attributes.position.count).toBeGreaterThan(0);
      expect(m.boltTravel).toBeGreaterThan(0);
    });
  }
  it('karambit é pequeno e tem fio brilhante', () => {
    const m = gunModel('knife'), s = size(m.body);
    expect(Math.max(s.x, s.y, s.z)).toBeLessThanOrEqual(0.22);
    expect(m.glow.attributes.position.count).toBeGreaterThan(0);
  });
  it('karambit é curvo: a ponta desce em relação ao cabo', () => {
    expect(size(gunModel('knife').body).y).toBeGreaterThan(0.05);
  });
});

describe('armas detalhadas da primeira pessoa', () => {
  for (const id of IDS) it(`${id}: material por vértice e orçamento de triângulos`, () => {
    const g = viewGun(id), parts = [g.body, g.prop, g.bolt].filter((x) => !!x);
    for (const p of parts) { expect(p.attributes.rm.count).toBe(p.attributes.position.count); expect(p.attributes.color.count).toBe(p.attributes.position.count); }
    expect(parts.reduce((n, p) => n + tris(p), 0)).toBeLessThanOrEqual(45000);
  });
  for (const id of ['rifle', 'smg', 'sniper', 'shotgun', 'pistol'] as const) it(`${id}: tem ferrolho/bomba e pente ou cartucho separados`, () => { const g = viewGun(id); expect(g.bolt).toBeDefined(); expect(g.prop).toBeDefined(); expect(g.travel).toBeGreaterThan(0); });
  it('karambit: anel na origem e lâmina em garra', () => { const s = size(viewGun('knife').body); expect(s.x).toBeGreaterThan(0.18); expect(s.z).toBeGreaterThan(0.08); expect(s.y).toBeLessThan(0.02); });
});
