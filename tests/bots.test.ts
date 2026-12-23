import { describe, expect, it } from 'vitest';
import { Bot, BOT_SKILLS, type Difficulty } from '../src/sim/bots';
import { Match, TICK } from '../src/sim/match';
import { angDiff, makeRng } from '../src/sim/math';
import { TeamDeathmatch } from '../src/sim/mode';
import { CALL_DELAY, CALL_MOVERS, Radio } from '../src/sim/radio';
import { rollTemper } from '../src/sim/temper';
import type { ClassId } from '../src/sim/weapons';
import { clearLine } from '../src/sim/physics';
import type { Box } from '../src/sim/map';
import { eyeOf, idleCommand, World } from '../src/sim/world';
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
  // Compara bots com o mesmo tempo de vida: quem avança morre antes e volta à base, o que esconderia a diferença
  it('na partida, sniper fica bem mais atrás e para mais para vigiar que a escopeta', () => {
    const sum = { sniper: [0, 0, 0], shotgun: [0, 0, 0] };
    for (const seed of [1, 2, 3, 4]) {
      const m = new Match('assault', seed, true), w = m.world, born = w.players.map(() => 0); let n = 0;
      while (!w.over) {
        for (const e of m.tick(null)) if (e.type === 'spawn') born[e.id] = w.time;
        if (n++ % 15 === 0) for (const p of w.players) { const age = w.time - born[p.id]; if (p.alive && age > 10 && age < 20 && (p.cls === 'sniper' || p.cls === 'shotgun')) { const s = sum[p.cls]; s[0]++; s[1] += p.pos.x * (p.team === 0 ? 1 : -1); s[2] += +m.bots[p.id].holding; } }
      }
    }
    const [sniper, shotgun] = [sum.sniper, sum.shotgun].map(([n, x, h]) => ({ x: x / n, held: h / n }));
    expect(shotgun.x - sniper.x).toBeGreaterThan(6); expect(sniper.held).toBeGreaterThan(shotgun.held * 1.5);
  }, 60000);
});

describe('aviso entre aliados', () => {
  /** Bot `a` com o inimigo `b` a 10 m; `far` é um segundo inimigo do outro lado do mapa. */
  const scene = () => {
    const { w, a, b } = duel(), far = w.addPlayer('far', 1, false, 'assault'); far.pos = { x: 30, y: 0, z: 20 }; a.hp = b.hp = 1e6; a.yaw = 0;
    const bot = new Bot(w, a), step = (secs: number) => { let shots = 0; for (let i = 0; i < secs * 60; i++) { a.mag[0] = 30; w.step(TICK, new Map([[a.id, bot.think(TICK)]])); for (const e of w.events) if (e.type === 'shot' && e.id === a.id) shots++; bot.hear(w.events); w.events = []; } return shots; };
    const facing = (p: { x: number; z: number }) => Math.abs(angDiff(Math.atan2(-(p.x - a.pos.x), -(p.z - a.pos.z)), a.yaw));
    return { w, a, b, far, bot, step, facing };
  };
  /** Fora do alcance da visão e atrás de prédios. */
  const wall = { x: 36, y: 0, z: -25 };

  it('no meio do tiroteio o aviso é ignorado: segue no mesmo alvo e atirando', () => {
    const { far, b, bot, step, facing } = scene(); step(1.5);
    let shots = 0;
    for (let i = 0; i < 6; i++) { expect(bot.told(far.pos, true)).toBe(false); shots += step(0.5); expect(facing(b.pos)).toBeLessThan(0.3); }
    expect(shots).toBeGreaterThan(8);
  });
  it('se o inimigo se esconde por um instante, nem aviso nem tiro distante o distraem', () => {
    const { b, far, bot, step, facing } = scene(); step(1.5);
    const spot = { ...b.pos }; b.pos = { ...wall }; step(0.5);
    expect(bot.told(far.pos, true)).toBe(false);
    far.pos = { x: -30, y: 0, z: 5 };
    for (let i = 0; i < 40; i++) bot.hear([{ type: 'shot', id: far.id, weapon: 'rifle', from: far.pos, hits: [] }]);
    step(0.8); expect(facing(spot)).toBeLessThan(0.5);
  });
  it('quem está livre aceita, e olha para o lado avisado', () => {
    const { b, far, bot, step, facing } = scene(); b.pos = { ...wall }; step(0.5);
    expect(bot.told(far.pos, false)).toBe(true); step(0.9); expect(facing(far.pos)).toBeLessThan(0.4);
  });
  it('depois de matar o alvo volta a ouvir avisos', () => {
    const { b, far, bot, step } = scene(); step(1.5); b.alive = false; b.respawnT = 99; step(0.3);
    expect(bot.told(far.pos, true)).toBe(true);
  });

  const team = (n: number) => {
    const w = new World(TeamDeathmatch, 5), foe = w.addPlayer('foe', 1, false, 'assault');
    const bots = Array.from({ length: n }, (_, i) => { const p = w.addPlayer('b' + i, 0, true, 'assault'); p.pos = { x: -36, y: 0, z: -20 + i * 2 }; const b = new Bot(w, p); b.think(0); return b; });
    foe.pos = { x: -30, y: 0, z: -20 }; bots.forEach((b) => (b.spotted = null));
    const told: [number, boolean][] = []; for (const b of bots) b.told = (_p, go) => { told.push([b.me.id, go]); return true; };
    return { w, foe, bots, told, radio: new Radio() };
  };
  it('chega com atraso, só para o próprio time e por perto, e no máximo dois vão até lá', () => {
    const { foe, bots, told, radio } = team(6); bots[5].me.pos = { x: 30, y: 0, z: 0 };
    bots[0].spotted = foe; radio.tick(bots, 0); radio.tick(bots, CALL_DELAY - 0.1); expect(told).toEqual([]);
    radio.tick(bots, CALL_DELAY + 0.01);
    expect(told.map((t) => t[0]).sort()).toEqual(bots.slice(1, 5).map((b) => b.me.id)); expect(told.filter((t) => t[1])).toHaveLength(CALL_MOVERS);
  });
  it('quem morre antes de falar, ou fala de quem já morreu, não avisa ninguém', () => {
    for (const who of ['caller', 'foe']) {
      const { foe, bots, told, radio } = team(3); bots[0].spotted = foe; radio.tick(bots, 0);
      (who === 'foe' ? foe : bots[0].me).alive = false; radio.tick(bots, 1); expect(told).toEqual([]);
    }
  });
  it('ver um inimigo gera aviso; receber aviso não é repassado', () => {
    const { b, far, bot, step } = scene(); step(0.3); expect(bot.spotted).toBe(b);
    bot.spotted = null; b.pos = { ...wall }; step(3); bot.told(far.pos, true); step(0.5); expect(bot.spotted).toBeNull();
  });
});

describe('passos', () => {
  /** `b` corre (ou anda) em volta de um ponto a `d` metros de `a`, que está de costas e parado. */
  const heard = (o: { d?: number; walk?: boolean; crouch?: boolean; level?: Difficulty; team?: 0 | 1 }) => {
    let n = 0;
    for (let s = 0; s < 10; s++) {
      const { w, a, b } = duel(); for (let i = 0; i < s; i++) w.rng();
      const bot = new Bot(w, a, BOT_SKILLS[o.level ?? 'normal']); a.yaw = Math.PI; b.team = o.team ?? 1; b.pos.z = a.pos.z - (o.d ?? 7); b.pos.x -= 1; bot.think(0);
      let ok = false;
      for (let i = 0; i < 180 && !ok; i++) {
        w.step(TICK, new Map([[b.id, { ...idleCommand(-Math.PI / 2), forward: i % 40 < 20 ? 1 : -1, walk: !!o.walk, crouch: !!o.crouch }]]));
        bot.hear(w.events); w.events = []; ok = !!bot['lastSeen'];
      }
      if (ok) n++;
    }
    return n / 10;
  };
  it('ouve quem corre nas suas costas', () => expect(heard({})).toBeGreaterThan(0.6));
  it('não ouve quem anda com Shift ou agachado, nem aliados', () => { expect(heard({ walk: true })).toBe(0); expect(heard({ crouch: true })).toBe(0); expect(heard({ team: 0 })).toBe(0); });
  it('longe não ouve, e o difícil ouve de mais longe que o fácil', () => { expect(heard({ d: 22, level: 'hard' })).toBe(0); expect(heard({ d: 13, level: 'hard' })).toBeGreaterThan(heard({ d: 13, level: 'easy' })); });
  it('em tiroteio, passos de outro inimigo não distraem', () => {
    const { w, a } = duel(), far = w.addPlayer('far', 1, false, 'assault'), bot = new Bot(w, a); a.yaw = 0; a.hp = 1e6;
    for (let i = 0; i < 60; i++) { w.step(TICK, new Map([[a.id, bot.think(TICK)]])); w.players[1].hp = 100; } w.events = [];
    far.pos = { x: a.pos.x, y: 0, z: a.pos.z + 5 }; const seen = { ...bot['lastSeen']! };
    for (let i = 0; i < 40; i++) bot.hear([{ type: 'step', id: far.id, mat: 'ground' }]);
    expect(bot['lastSeen']).toEqual(seen);
  });
});

describe('combate com proteção', () => {
  const box = (x0: number, z0: number, x1: number, z1: number): Box => ({ x0, y0: 0, z0, x1, y1: 3, z1, mat: 'concrete', tint: 0 });
  /** Arena aberta com as paredes dadas. Bot em (0,0), inimigo parado e imortal em (0,-dist). */
  const arena = (boxes: Box[], o: { cls?: ClassId; dist?: number; temper: number; seed?: number }) => {
    const at = (x: number, z: number) => ({ x, y: 0, z }), pois = [at(0, 8), at(6, 8), at(-6, 8), at(0, -8)];
    const w = new World(TeamDeathmatch, o.seed ?? 1, { boxes, lamps: [], signs: [], cars: [], spawns: [[at(0, 0)], [at(0, -(o.dist ?? 18))]], pois });
    const me = w.addPlayer('bot', 0, true, o.cls ?? 'assault'), foe = w.addPlayer('foe', 1, false, 'assault'), bot = new Bot(w, me);
    me.pos = at(0, 0); foe.pos = at(0, -(o.dist ?? 18)); me.yaw = 0; me.protectT = foe.protectT = 0; bot.think(0); bot.temper = o.temper;
    const sees = () => clearLine(boxes, eyeOf(me), eyeOf(foe));
    const step = (secs: number, each?: () => void) => { for (let i = 0; i < secs * 60; i++) { foe.hp = 1e6; w.step(TICK, new Map([[me.id, bot.think(TICK)]])); bot.hear(w.events); w.events = []; each?.(); } };
    return { w, me, foe, bot, sees, step };
  };
  const WALL = [box(0.8, -2.5, 4.5, -2)];
  /** Quantas vezes, em 15 s, o bot saiu da vista do inimigo e voltou. */
  const peeks = (temper: number, cls: ClassId) => {
    let n = 0;
    for (let seed = 1; seed <= 4; seed++) { const a = arena(WALL, { temper, cls, seed }); let hid = false; a.step(15, () => { if (!a.sees()) hid = true; else if (hid) { hid = false; n++; } }); }
    return n / 4;
  };

  it('cauteloso se esconde e volta a espiar; agressivo quase nunca', () => {
    const shy = peeks(0.15, 'assault'), bold = peeks(1, 'assault');
    expect(shy).toBeGreaterThanOrEqual(1); expect(bold).toBeLessThan(shy * 0.5);
  });
  it('sniper costuma sair da vista logo depois do tiro', () => {
    let hid = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const a = arena(WALL, { temper: 0.2, cls: 'sniper', dist: 24, seed }); for (let i = 0; i < 40 && a.me.mag[0] === 5; i++) a.step(0.1);
      let h = 0; a.step(2, () => { if (!a.sees()) h++; }); if (h > 30) hid++;
    }
    expect(hid).toBeGreaterThanOrEqual(7);
  });
  it('recarrega atrás da proteção, sem trocar para a pistola, e volta', () => {
    const a = arena(WALL, { temper: 0.1, dist: 12 }); a.step(0.6); a.me.mag[0] = 0;
    let hidden = 0, slots = new Set<number>(); a.step(3.2, () => { if (!a.sees()) hidden++; slots.add(a.me.slot); });
    expect([...slots]).toEqual([0]); expect(hidden).toBeGreaterThan(60); expect(a.me.mag[0]).toBeGreaterThan(20);
    let back = false; a.step(3, () => { back ||= a.sees(); }); expect(back).toBe(true);
  });
  it('em campo aberto, sem onde se esconder, puxa a pistola', () => {
    const a = arena([], { temper: 0.1, dist: 10 }); a.step(0.6); a.me.mag[0] = 0; a.step(0.7); expect(a.me.slot).toBe(1);
  });
  it('escondido no meio do tiroteio, continua ignorando avisos', () => {
    const a = arena(WALL, { temper: 0.1, dist: 12 }); a.step(0.6); a.me.mag[0] = 0; let asked = 0;
    a.step(2.5, () => { if (!a.sees()) { asked++; expect(a.bot.told({ x: 20, y: 0, z: 20 }, true)).toBe(false); } }); expect(asked).toBeGreaterThan(30);
  });
  it('escopeta com inimigo longe espera fora da vista, perto de onde ele vai passar', () => {
    const wall = [box(-12, -4.5, -1, -4), box(1, -4.5, 12, -4)]; let good = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const a = arena(wall, { cls: 'shotgun', temper: 0.2, dist: 26, seed }); a.me.pos = { x: 3, y: 0, z: 2 }; a.bot.told({ ...a.foe.pos }, true); a.step(3);
      if (a.bot.holding && !a.sees() && Math.hypot(a.me.pos.x, a.me.pos.z + 4) < 9) good++;
    }
    expect(good).toBeGreaterThanOrEqual(6);
  });
  it('com escopeta, só puxa o gatilho com a mira no alvo: o primeiro tiro de perto conta', () => {
    let dmg = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const a = arena([], { cls: 'shotgun', temper: 0.6, dist: 5, seed }); let shot = false, d = 0;
      for (let i = 0; i < 180 && !shot; i++) { a.foe.hp = 1e6; a.w.step(TICK, new Map([[a.me.id, a.bot.think(TICK)]])); for (const e of a.w.events) { if (e.type === 'shot') shot = true; if (e.type === 'hit') d += e.damage; } a.w.events = []; }
      dmg += d;
    }
    expect(dmg / 24).toBeGreaterThan(80);
  });
});
