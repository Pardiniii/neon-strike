import { describe, expect, it } from 'vitest';
import { Bot, BOT_SKILLS, type Difficulty } from '../src/sim/bots';
import { Match, TICK } from '../src/sim/match';
import { makeRng } from '../src/sim/math';
import { rollTemper } from '../src/sim/temper';
import type { ClassId } from '../src/sim/weapons';
import { duel } from './helpers';

const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];

describe('dificuldade', () => {
  it('cada nível reage mais rápido, mira melhor e ouve mais que o anterior', () => {
    for (const [a, b] of [[0, 1], [1, 2]].map((p) => p.map((i) => BOT_SKILLS[LEVELS[i]]))) {
      expect(b.reaction).toBeLessThan(a.reaction); expect(b.aimStart).toBeLessThan(a.aimStart); expect(b.aimBest).toBeLessThan(a.aimBest);
      expect(b.headshot).toBeGreaterThan(a.headshot); expect(b.hearing).toBeGreaterThan(a.hearing);
    }
  });
  it('vale só para os inimigos: aliados ficam sempre no médio', () => {
    for (const level of LEVELS) for (const b of new Match('assault', 1, false, level).bots)
      expect(b.skill).toBe(b.me.team === 0 ? BOT_SKILLS.normal : BOT_SKILLS[level]);
  });
  it('sem escolha, a partida é no médio', () => {
    for (const b of new Match('assault', 1).bots) expect(b.skill).toBe(BOT_SKILLS.normal);
  });
  it('num duelo parado, o difícil mata bem antes do fácil', () => {
    const killTime = (level: Difficulty) => {
      let sum = 0;
      for (let s = 0; s < 12; s++) {
        const { w, a, b } = duel(); for (let i = 0; i < s; i++) w.rng();
        const bot = new Bot(w, a, BOT_SKILLS[level]); a.yaw = 0;
        while (b.alive && w.time < 20) w.step(TICK, new Map([[a.id, bot.think(TICK)]]));
        sum += w.time;
      }
      return sum / 12;
    };
    expect(killTime('hard')).toBeLessThan(killTime('easy') * 0.7);
  });
});

describe('temperamento', () => {
  const rolls = (cls: ClassId) => { const rng = makeRng(7); return Array.from({ length: 400 }, () => rollTemper(cls, rng)); };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  it('a arma puxa a tendência: escopeta avança mais, sniper menos', () => {
    const [shotgun, smg, assault, sniper] = (['shotgun', 'smg', 'assault', 'sniper'] as const).map((c) => mean(rolls(c)));
    expect(shotgun).toBeGreaterThan(smg); expect(smg).toBeGreaterThan(assault); expect(assault).toBeGreaterThan(sniper + 0.1);
  });
  it('mas não é regra: há sniper ousada e escopeta cautelosa, sempre entre 0 e 1', () => {
    const bold = rolls('sniper').filter((t) => t > 0.5).length / 400, shy = rolls('shotgun').filter((t) => t < 0.5).length / 400;
    for (const x of [bold, shy]) { expect(x).toBeGreaterThan(0.04); expect(x).toBeLessThan(0.3); }
    for (const c of ['shotgun', 'smg', 'assault', 'sniper'] as const) for (const t of rolls(c)) { expect(t).toBeGreaterThanOrEqual(0); expect(t).toBeLessThanOrEqual(1); }
  });
  it('é sorteado de novo a cada vida', () => {
    const { w, a, b } = duel(), bot = new Bot(w, a), seen = new Set<number>(); b.pos = { x: 36, y: 0, z: 25 };
    for (let i = 0; i < 6; i++) { a.alive = false; bot.think(TICK); a.alive = true; bot.think(TICK); seen.add(bot.temper); }
    expect(seen.size).toBeGreaterThan(3);
  });
  it('na partida, sniper fica mais atrás e se move menos que a escopeta', () => {
    const sum = { sniper: [0, 0, 0], shotgun: [0, 0, 0] };
    for (const seed of [1, 2]) {
      const m = new Match('assault', seed, true); let n = 0;
      while (!m.world.over) { m.tick(null); if (n++ % 30 === 0) for (const p of m.world.players) if (p.alive && (p.cls === 'sniper' || p.cls === 'shotgun')) { const s = sum[p.cls]; s[0]++; s[1] += p.pos.x * (p.team === 0 ? 1 : -1); s[2] += Math.hypot(p.vel.x, p.vel.z); } }
    }
    const [a, b] = [sum.sniper, sum.shotgun].map(([n, x, v]) => [x / n, v / n]);
    expect(b[0] - a[0]).toBeGreaterThan(6); expect(a[1]).toBeLessThan(b[1] * 0.7);
  }, 60000);
});
