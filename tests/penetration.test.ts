import { describe, expect, it } from 'vitest';
import type { Box, GameMap, Mat } from '../src/sim/map';
import { TICK } from '../src/sim/match';
import { TeamDeathmatch } from '../src/sim/mode';
import { wallPass } from '../src/sim/materials';
import { raySlab } from '../src/sim/physics';
import type { ClassId } from '../src/sim/weapons';
import { idleCommand, World, type GameEvent } from '../src/sim/world';

describe('wallPass', () => {
  it('fachada e chão nunca são atravessados', () => {
    for (const mat of ['facade', 'floor'] as const) expect(wallPass(1000, mat, 0.1)).toBe(0);
  });
  it('concreto de 0,4 m: só a sniper passa', () => {
    expect(wallPass(40, 'concrete', 0.4)).toBeCloseTo(0.2, 2);
    expect(wallPass(22, 'concrete', 0.4)).toBe(0);
  });
  it('painel de 0,4 m: sniper, fuzil passam; pistola e SMG não', () => {
    expect(wallPass(40, 'panel', 0.4)).toBeCloseTo(0.6, 2);
    expect(wallPass(22, 'panel', 0.4)).toBeCloseTo(0.27, 2);
    expect(wallPass(10, 'panel', 0.4)).toBe(0);
    expect(wallPass(12, 'panel', 0.4)).toBe(0);
  });
  it('caixa tem custo fixo: pistola passa, escopeta não, faca nunca', () => {
    expect(wallPass(10, 'crate', 0.2)).toBeCloseTo(0.6, 2);
    expect(wallPass(3, 'crate', 0.2)).toBe(0);
    expect(wallPass(0, 'crate', 0.2)).toBe(0);
  });
  it('raspão de espessura quase zero quase não custa e nunca dá NaN', () => {
    const m = wallPass(22, 'concrete', 0.0001);
    expect(Number.isNaN(m)).toBe(false);
    expect(m).toBeGreaterThan(0.99);
    expect(m).toBeLessThanOrEqual(1);
  });
});

describe('raySlab', () => {
  const box = { x0: -0.5, x1: 0.5, y0: -0.5, y1: 0.5, z0: -0.5, z1: 0.5 };
  it('devolve entrada, saída e normais', () => {
    const s = raySlab({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, box, 100)!;
    expect(s.t1 - s.t0).toBeCloseTo(1, 5);
    expect(s.n0).toEqual({ x: 0, y: 0, z: 1 });
    expect(s.n1).toEqual({ x: 0, y: 0, z: -1 });
  });
  it('raio que não toca devolve null', () => {
    expect(raySlab({ x: 5, y: 0, z: 5 }, { x: 0, y: 0, z: -1 }, box, 100)).toBeNull();
  });
});

const wall = (z0: number, z1: number, mat: Mat): Box => ({ x0: -3, x1: 3, y0: 0, y1: 3, z0, z1, mat, tint: 0xffffff });
/** Atirador em (0,0,0) olhando para -Z; alvo em (0,0,-10). */
function arena(walls: Box[], cls: ClassId, withWalls = true) {
  const at = (x: number, z: number) => [{ x, y: 0, z }];
  const map: GameMap = { boxes: withWalls ? walls : [], lamps: [], signs: [], cars: [], spawns: [at(0, 0), at(0, -10)], pois: [] };
  const w = new World(TeamDeathmatch, 5, map);
  const a = w.addPlayer('a', 0, false, cls), b = w.addPlayer('b', 1, false, 'assault');
  for (const p of [a, b]) { p.protectT = 0; p.switchT = 0; }
  a.pos = { x: 0, y: 0, z: 0 }; b.pos = { x: 0, y: 0, z: -10 };
  const pitch = Math.atan2(1.1 - 1.66, 10);
  w.step(TICK, new Map([[a.id, { ...idleCommand(0, pitch), fire: true, aim: true }], [b.id, idleCommand(0)]]));
  const hits = w.events.filter((e): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit');
  const shot = w.events.find((e): e is Extract<GameEvent, { type: 'shot' }> => e.type === 'shot')!;
  return { w, a, b, hits, shot, dmg: hits[0]?.damage ?? 0 };
}

describe('perfuração no mundo', () => {
  it('fuzil atravessa painel de 0,4 m com ≈27% do dano', () => {
    const base = arena([], 'assault', false).dmg, r = arena([wall(-5.2, -4.8, 'panel')], 'assault');
    expect(base).toBeCloseTo(34, 0);
    expect(r.dmg / base).toBeCloseTo(0.27, 1);
    expect(r.hits[0].through).toBe(true);
    expect(r.shot.hits.filter((h) => h.exit)).toHaveLength(1);
  });
  it('SMG não atravessa painel de 0,4 m', () => {
    for (const cls of ['smg'] as const) expect(arena([wall(-5.2, -4.8, 'panel')], cls).b.hp).toBe(100);
  });
  it('sniper atravessa duas caixas com os dois descontos e a terceira bloqueia', () => {
    const base = arena([], 'sniper', false).dmg;
    const two = arena([wall(-3.5, -3, 'crate'), wall(-4.5, -4, 'crate')], 'sniper');
    expect(two.dmg / base).toBeCloseTo(0.81, 1);
    const three = arena([wall(-3.5, -3, 'crate'), wall(-4.5, -4, 'crate'), wall(-5.5, -5, 'crate')], 'sniper');
    expect(three.b.hp).toBe(100);
  });
  it('fachada bloqueia até a sniper', () => {
    expect(arena([wall(-5.2, -4.8, 'facade')], 'sniper').b.hp).toBe(100);
  });
  it('escopeta não atravessa caixa', () => {
    expect(arena([wall(-3.5, -3, 'crate')], 'shotgun').b.hp).toBe(100);
  });
  it('cobertura atrás do atirador não bloqueia nem conta como parede', () => {
    const r = arena([wall(0.4, 0.8, 'concrete')], 'assault');
    expect(r.dmg).toBeCloseTo(34, 0);
    expect(r.hits[0].through).toBe(false);
  });
});
