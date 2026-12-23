import { describe, expect, it } from 'vitest';
import { KNIFE_SWING_SECONDS, knifePose, reloadPose, REST, SHOTGUN_SHELLS, shotKick, type Pose } from '../src/client/anim';
import type { WeaponId } from '../src/sim/weapons';

const GUNS: WeaponId[] = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol'];
const nums = (p: Pose) => [...p.pos, ...p.rot, p.mag, p.bolt, p.insert];
const same = (a: Pose, b: Pose) => nums(a).forEach((x, i) => expect(x).toBeCloseTo(nums(b)[i], 4));
const mag = (p: Pose) => Math.hypot(...p.pos, ...p.rot);
/** Maior salto entre dois k vizinhos (passo 0,01); o cartucho da escopeta pulsa mais rápido, então tem limite próprio. */
const jump = (f: (k: number) => Pose) => {
  let gun = 0, ins = 0;
  for (let k = 0; k < 0.995; k += 0.01) {
    const a = nums(f(k)), b = nums(f(k + 0.01));
    a.forEach((x, i) => { const d = Math.abs(x - b[i]); if (i === 8) ins = Math.max(ins, d); else gun = Math.max(gun, d); });
  }
  return { gun, ins };
};

describe('animações: pose de repouso nas pontas', () => {
  for (const w of GUNS) it(`recarga de ${w} começa e termina no repouso`, () => { same(reloadPose(w, 0), REST); same(reloadPose(w, 1), REST); });
  for (const ph of ['swingL', 'swingR'] as const) it(`golpe ${ph} começa e termina no repouso`, () => { same(knifePose(ph, 0), REST); same(knifePose(ph, 1), REST); });
});

describe('animações: sem saltos bruscos', () => {
  for (const w of GUNS) it(`recarga de ${w}`, () => { const j = jump((k) => reloadPose(w, k)); expect(j.gun).toBeLessThan(0.15); expect(j.ins).toBeLessThan(0.35); });
  for (const ph of ['swingL', 'swingR'] as const) it(`faca ${ph}`, () => expect(jump((k) => knifePose(ph, k)).gun).toBeLessThan(0.15));
});

describe('animações: conteúdo', () => {
  for (const w of ['rifle', 'smg', 'sniper', 'pistol'] as const) {
    it(`${w} tira o pente por completo durante a recarga`, () => {
      let max = 0; for (let k = 0.2; k <= 0.6; k += 0.01) max = Math.max(max, reloadPose(w, k).mag);
      expect(max).toBeGreaterThan(0.9);
    });
  }
  it(`escopeta coloca ${SHOTGUN_SHELLS} cartuchos, um por pulso`, () => {
    let peaks = 0, prev = 0, up = false;
    for (let k = 0; k <= 1; k += 0.001) {
      const v = reloadPose('shotgun', k).insert;
      if (v > prev) up = true;
      else if (v < prev && up) { if (prev > 0.9) peaks++; up = false; }
      prev = v;
    }
    expect(peaks).toBe(SHOTGUN_SHELLS);
  });
  it('coice é máximo no tiro, some em meio segundo e cresce com a potência', () => {
    for (const w of GUNS) { expect(mag(shotKick(w, 0))).toBeGreaterThan(mag(shotKick(w, 0.1))); same(shotKick(w, 0.5), REST); }
    expect(mag(shotKick('sniper', 0))).toBeGreaterThan(mag(shotKick('rifle', 0)));
    expect(mag(shotKick('rifle', 0))).toBeGreaterThan(mag(shotKick('pistol', 0)));
  });
  it('golpes da faca alternam o lado', () => {
    expect(Math.sign(knifePose('swingL', 0.5).rot[2])).toBe(-Math.sign(knifePose('swingR', 0.5).rot[2]));
  });
  it('golpe cabe entre duas facadas', () => {
    expect(KNIFE_SWING_SECONDS).toBeLessThanOrEqual(0.4);
  });
});
