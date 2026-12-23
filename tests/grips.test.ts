import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Arm } from '../src/client/arms';
import { viewGun } from '../src/client/guns';
import { ViewModel } from '../src/client/viewmodel';
import { reloadTime, WEAPONS } from '../src/sim/weapons';
import { buried, probes, Solid } from './grip';

/** Conta pontos dos dedos e da palma dentro da arma, com a mesma animação que aparece na tela. */
const vm = new ViewModel(null as never, new THREE.MeshBasicMaterial(), null), pts = { L: probes(0.0025, -1), R: probes(0.0025, 1) };
type Inside = { gun: THREE.Group; body: THREE.Mesh; prop: THREE.Mesh; bolt: THREE.Mesh; R: never; L: never; shotT: number };
const o = vm as unknown as Inside;
describe('dedos não atravessam a arma', () => {
  for (const id of ['rifle', 'smg', 'sniper', 'shotgun', 'pistol'] as const) {
    const g = viewGun(id), solids = [g.body, g.prop, g.bolt].map((x) => new Solid(x)), n = WEAPONS[id].mag, T = reloadTime(WEAPONS[id], n);
    const measure = (reloadT: number, cycle = 1) => {
      o.shotT = 9; vm.update(1e-4, { id, speed: 0, grounded: true, aiming: false, switchT: 0, reloadT, reloadDur: T, reloadN: n, cycle, t: 0 }); vm.scene.updateMatrixWorld(true);
      return (['L', 'R'] as const).map((h) => [o.body, o.prop, o.bolt].reduce((s, m, i) => (m.visible ? s + buried(o[h], solids[i], m.matrixWorld.clone().invert(), pts[h]).reduce((a, b) => a + b, 0) : s), 0));
    };
    it(`${id}: repouso`, () => { measure(0); for (const x of measure(0)) expect(x).toBeLessThanOrEqual(6); });
    if (id !== 'pistol') it(`${id}: pulso natural e palma apoiada na mão da frente`, () => {
      measure(0); const arm = vm['L' as never] as Arm, dir = (b: THREE.Object3D) => new THREE.Vector3(0, 0, -1).applyQuaternion(b.quaternion);
      expect(THREE.MathUtils.radToDeg(dir(arm.fore).angleTo(dir(arm.hand)))).toBeLessThan(28);
      const skin = probes(-0.004).filter((q) => q.finger === 5), touch = [o.body, o.bolt].reduce((n, m, i) => n + buried(arm, solids[i * 2], m.matrixWorld.clone().invert(), skin)[5], 0);
      expect(touch / skin.length).toBeGreaterThan(0.15);
    });
    it(`${id}: recarga encosta sem atravessar; no máximo passagens de um instante`, () => {
      let bad = 0; const N = 120; for (let i = 1; i < N; i++) if (Math.max(...measure(T * (1 - i / N))) > 25) bad++;
      expect(bad / N).toBeLessThan(0.08);
    });
    if (id === 'sniper') it('sniper: ferrolho', () => { let bad = 0; for (let i = 0; i < 100; i++) if (Math.max(...measure(0, i / 100)) > 25) bad++; expect(bad).toBeLessThan(8); });
  }
});
