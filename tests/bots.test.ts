import { describe, expect, it } from 'vitest';
import { Bot, BOT_SKILLS, type Difficulty } from '../src/sim/bots';
import { Match, TICK } from '../src/sim/match';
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
