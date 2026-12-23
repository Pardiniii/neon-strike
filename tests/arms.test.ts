import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Arm, basis, FORE, solveElbow, UPPER } from '../src/client/arms';
import { SHAPES } from '../src/client/viewanim';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
describe('braço articulado', () => {
  it('cotovelo respeita o comprimento dos ossos, mesmo com o alvo longe', () => {
    for (const w of [V(0.15, -0.2, -0.4), V(0, -0.1, -1.4), V(0.2, -0.3, 0.02)]) {
      const s = V(0.2, -0.35, 0.1), e = V(0, 0, 0); solveElbow(s, w, V(0, 0, -1), V(0.4, -1, 0.2), e);
      expect(e.distanceTo(w)).toBeCloseTo(FORE, 3); expect(e.distanceTo(s)).toBeCloseTo(UPPER, 3);
    }
  });
  it('a base aponta os dedos e a palma para onde foi pedido', () => {
    const q = basis(V(1, 0, 0), V(0, 1, 0), new THREE.Quaternion());
    expect(V(0, 0, -1).applyQuaternion(q).distanceTo(V(1, 0, 0))).toBeLessThan(1e-6); expect(V(0, -1, 0).applyQuaternion(q).distanceTo(V(0, 1, 0))).toBeLessThan(1e-6);
  });
  it('mão chega ao alvo e fechar os dedos aproxima as pontas da palma', () => {
    for (const side of [1, -1] as const) {
      const a = new Arm(side, new THREE.MeshBasicMaterial()), tip = (h: number[]) => { a.pose(V(0.1, -0.2, -0.5), V(0, 0, -1), V(0, -1, 0), h); a.root.updateMatrixWorld(true); return a.fingers[1][2].getWorldPosition(V(0, 0, 0)); };
      const open = tip(SHAPES.open), wrist = a.hand.getWorldPosition(V(0, 0, 0)), fist = tip(SHAPES.fist);
      expect(fist.distanceTo(wrist)).toBeLessThan(open.distanceTo(wrist) - 0.02); expect(fist.y).toBeLessThan(open.y);
      expect(a.palm(V(0, 0, 0)).distanceTo(V(0.1, -0.2, -0.5))).toBeLessThan(1e-5);
    }
  });
});
