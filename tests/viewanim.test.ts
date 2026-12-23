import { describe, expect, it } from 'vitest';
import { clipFor, sample, SHAPES, type Clip } from '../src/client/viewanim';
import { reloadTime, WEAPONS } from '../src/sim/weapons';

const GUNS = ['rifle', 'smg', 'sniper', 'shotgun', 'pistol'] as const;
const every = (c: Clip) => [c.gun, c.prop, c.bolt];

describe('clipes de recarga em primeira pessoa', () => {
  for (const id of GUNS) {
    const c = clipFor('reload', id, WEAPONS[id].mag);
    it(`${id}: dura o mesmo que a recarga da simulação`, () => expect(c.dur).toBeCloseTo(WEAPONS[id].reload, 5));
    it(`${id}: arma e ferrolho começam e terminam no repouso`, () => {
      for (const tr of [c.gun, c.bolt]) for (const t of [0, c.dur]) sample(tr, t).forEach((x) => expect(x).toBeCloseTo(0, 5));
    });
    it(`${id}: mãos começam e terminam segurando a arma`, () => {
      for (const h of [c.L, c.R]) { const a = h[0], b = h[h.length - 1]; expect(a.t).toBe(0); expect(b.t).toBeCloseTo(c.dur, 5); expect(b.p).toEqual(a.p); expect(b.s).toBe(a.s); }
    });
    it(`${id}: chaves em ordem e poses de mão existentes`, () => {
      for (const tr of every(c)) for (let i = 1; i < tr.length; i++) expect(tr[i][0]).toBeGreaterThan(tr[i - 1][0]);
      for (const h of [c.L, c.R]) h.forEach((k, i) => { expect(SHAPES[k.h]).toHaveLength(17); if (i) expect(k.t).toBeGreaterThan(h[i - 1].t); });
    });
    it(`${id}: a arma não dá saltos`, () => {
      for (let t = 0; t < c.dur - 0.01; t += 0.01) { const a = sample(c.gun, t), b = sample(c.gun, t + 0.01); a.forEach((x, i) => expect(Math.abs(x - b[i])).toBeLessThan(i < 3 ? 0.02 : 0.12)); }
    });
    it(`${id}: os sons caem dentro do clipe, em ordem`, () => {
      expect(c.cues.length).toBeGreaterThan(1);
      c.cues.forEach(([t], i) => { expect(t).toBeLessThan(c.dur); if (i) expect(t).toBeGreaterThan(c.cues[i - 1][0]); });
    });
  }
  it('fuzil: a mão esquerda leva o pente e depois puxa a alavanca', () => {
    const c = clipFor('reload', 'rifle', 30), spaces = c.L.map((k) => k.s);
    expect(spaces.indexOf('prop')).toBeGreaterThan(0); expect(spaces.indexOf('bolt')).toBeGreaterThan(spaces.lastIndexOf('prop'));
    let back = 0; for (let t = 0; t < c.dur; t += 0.01) back = Math.max(back, sample(c.bolt, t)[0]);
    expect(back).toBeGreaterThan(0.95);
  });
});

describe('escopeta: um cartucho por vez', () => {
  for (const n of [1, 3, 7]) it(`${n} cartucho(s) que faltam = ${n} entrando`, () => {
    const c = clipFor('reload', 'shotgun', n);
    expect(c.cues.filter(([, k]) => k === 'shell')).toHaveLength(n);
    expect(c.dur).toBeCloseTo(reloadTime(WEAPONS.shotgun, n), 5);
  });
  it('recarga parcial é mais curta; cheia mantém o tempo original', () => {
    expect(reloadTime(WEAPONS.shotgun, 7)).toBeCloseTo(2.7, 5); expect(reloadTime(WEAPONS.shotgun, 1)).toBeLessThan(1.5);
    expect(reloadTime(WEAPONS.rifle, 1)).toBe(WEAPONS.rifle.reload);
  });
});

describe('karambit e ferrolho', () => {
  it('saque e inspeção giram voltas inteiras e param encaixados', () => {
    for (const k of ['draw', 'inspect'] as const) { const c = clipFor(k, 'knife'), end = sample(c.prop, c.dur)[4] / (2 * Math.PI), start = sample(c.prop, 0)[4] / (2 * Math.PI); expect(Math.abs(end - start)).toBeGreaterThanOrEqual(1); expect(Math.abs(end - Math.round(end))).toBeLessThan(1e-6); }
  });
  it('golpes cabem no intervalo entre facadas', () => { for (const k of ['slashA', 'slashB'] as const) expect(clipFor(k, 'knife').dur).toBeLessThanOrEqual(60 / WEAPONS.knife.rpm + 1e-9); });
  it('ferrolho da sniper é operado pela mão direita e cabe no ciclo do tiro', () => {
    const c = clipFor('cycle', 'sniper'); expect(c.R.some((k) => k.s === 'bolt')).toBe(true); expect(c.dur).toBeLessThanOrEqual(60 / WEAPONS.sniper.rpm);
  });
});
