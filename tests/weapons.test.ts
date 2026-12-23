import { describe, expect, it } from 'vitest';
import { CLASSES, RUN_SPEED, WEAPONS, type WeaponId } from '../src/sim/weapons';

const speed = (id: WeaponId) => RUN_SPEED * WEAPONS[id].mobility;

describe('velocidade por arma', () => {
  it('segue a tabela do design', () => {
    for (const id of ['rifle', 'smg', 'shotgun'] as const) expect(speed(id)).toBeCloseTo(5.08, 1);
    expect(speed('sniper')).toBeCloseTo(4.64, 1);
    expect(speed('pistol')).toBeCloseTo(5.94, 1);
    expect(speed('knife')).toBeCloseTo(6.91, 1);
  });
  it('principal < pistola < faca, com folga de 0,5 m/s', () => {
    for (const c of CLASSES) {
      expect(speed('pistol') - speed(c.primary)).toBeGreaterThanOrEqual(0.5);
      expect(speed('knife') - speed('pistol')).toBeGreaterThanOrEqual(0.5);
    }
  });
  it('faca golpeia a cada 0,4 s', () => {
    expect(60 / WEAPONS.knife.rpm).toBeCloseTo(0.4, 2);
  });
});

import { duel, run } from './helpers';

describe('ciclo do ferrolho da sniper', () => {
  it('fecha a mira depois do tiro e reabre quando o ciclo termina', () => {
    const { w, a } = duel('sniper');
    run(w, a.id, { aim: true }, 0.5);
    expect(a.aiming).toBe(true);
    run(w, a.id, { aim: true, fire: true }, 1 / 60);
    run(w, a.id, { aim: true }, 1 / 60);
    expect(a.aiming).toBe(false);
    expect(w.cycleProgress(a)).toBeLessThan(0.1);
    run(w, a.id, { aim: true }, 1.3);
    expect(a.aiming).toBe(true);
    expect(w.cycleProgress(a)).toBe(1);
  });
  it('outras armas mantêm a mira ao atirar', () => {
    const { w, a } = duel('assault');
    run(w, a.id, { aim: true }, 0.5);
    run(w, a.id, { aim: true, fire: true }, 0.1);
    expect(a.aiming).toBe(true);
    expect(w.cycleProgress(a)).toBe(1);
  });
});
