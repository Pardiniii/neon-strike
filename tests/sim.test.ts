import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Match, TICK } from '../src/sim/match';
import { TeamDeathmatch } from '../src/sim/mode';
import { clearLine } from '../src/sim/physics';
import { damageAt, RUN_SPEED, spreadOf, WEAPONS } from '../src/sim/weapons';
import { eyeOf, idleCommand, World } from '../src/sim/world';
import { duel, run } from './helpers';
import { FLOOR2 } from '../src/sim/map';

describe('armas', () => {
  it('cabeça > tronco > pernas, e a queda por distância reduz o dano', () => {
    for (const w of Object.values(WEAPONS)) if (w.id !== 'knife') {
      expect(damageAt(w, 'head', 5)).toBeGreaterThan(damageAt(w, 'torso', 5));
      expect(damageAt(w, 'torso', 5)).toBeGreaterThan(damageAt(w, 'legs', 5));
    }
    expect(damageAt(WEAPONS.rifle, 'head', 10)).toBeGreaterThan(100);
    expect(damageAt(WEAPONS.rifle, 'torso', 60)).toBeLessThan(damageAt(WEAPONS.rifle, 'torso', 10));
  });
  it('correr e pular tiram a precisão', () => {
    const s = { speed: 0, airborne: false, crouch: 0, aiming: false, bloom: 0 };
    const still = spreadOf(WEAPONS.rifle, s), runS = spreadOf(WEAPONS.rifle, { ...s, speed: RUN_SPEED }), air = spreadOf(WEAPONS.rifle, { ...s, airborne: true });
    expect(runS).toBeGreaterThan(still * 10); expect(air).toBeGreaterThan(runS);
    expect(spreadOf(WEAPONS.rifle, { ...s, crouch: 1 })).toBeLessThan(still);
  });
});

describe('partida', () => {
  it('tiro na cabeça mata, conta ponto e renasce em 3 s com a classe escolhida', () => {
    const { w, a, b } = duel();
    b.yaw = Math.PI;
    const pitch = Math.atan2(b.pos.y + 1.64 - eyeOf(a).y, 10);
    w.step(TICK, new Map([[a.id, { ...idleCommand(0, pitch), fire: true }], [b.id, idleCommand(Math.PI)]]));
    expect(b.alive).toBe(false); expect(w.score).toEqual([1, 0]);
    b.nextCls = 'sniper';
    run(w, a.id, {}, 2.9); expect(b.alive).toBe(false);
    run(w, a.id, {}, 0.2); expect(b.alive).toBe(true);
    expect(w.weaponId(b)).toBe('sniper'); expect(b.hp).toBe(100);
  });
  it('não atinge aliados nem atravessa paredes', () => {
    const { w, a, b } = duel();
    b.team = 0; run(w, a.id, { fire: true }, 0.5); expect(b.hp).toBe(100);
    b.team = 1; a.pos = { x: -22, y: 0, z: -7 }; b.pos = { x: -22, y: 0, z: -18 };
    run(w, a.id, { fire: true }, 0.5); expect(b.hp).toBe(100);
  });
  it('recarrega usando a reserva', () => {
    const { w, a, b } = duel();
    b.pos.x = 30; run(w, a.id, { fire: true }, 1); const left = a.mag[0]; expect(left).toBeLessThan(30);
    run(w, a.id, { reload: true }, 2.5); expect(a.mag[0]).toBe(30); expect(a.reserve[0]).toBe(90 - (30 - left));
  });
});

describe('mapa', () => {
  const w = new World(TeamDeathmatch, 1);
  it('spawns livres e todos os pontos alcançáveis dos dois lados', () => {
    for (const side of w.map.spawns) for (const s of side) for (const q of w.map.pois) {
      const p = w.nav.path(s, q);
      expect(p, JSON.stringify([s, q])).not.toBeNull();
      expect(Math.abs(p![p!.length - 1].y - q.y)).toBeLessThan(0.3);
    }
  });
  it('as bases não se enxergam', () => {
    for (const a of w.map.spawns[0]) for (const b of w.map.spawns[1])
      expect(clearLine(w.map.boxes, { ...a, y: 1.6 }, { ...b, y: 1.6 }), JSON.stringify([a, b])).toBe(false);
  });
  it('sobe a escada até o segundo andar andando', () => {
    const g = new World(TeamDeathmatch, 1), p = g.addPlayer('a', 0, false, 'assault');
    p.pos = { x: -18.5, y: 0, z: 28.6 };
    run(g, p.id, { forward: 1, yaw: -Math.PI / 2 }, 2.2);
    expect(p.pos.y).toBeCloseTo(FLOOR2, 1);
  });
});

it('partida completa só com bots: dura 5 min, equilibrada, sem bots presos', () => {
  const rows: unknown[] = []; const totals = [0, 0];
  for (const seed of [1, 2, 3]) {
    const m = new Match('assault', seed, true), w = m.world, guns: Record<string, number> = {};
    let stuck = 0, up = 0, n = 0;
    const last = w.players.map((p) => ({ ...p.pos, t: 0 }));
    while (!w.over) {
      for (const e of m.tick(null)) if (e.type === 'kill') guns[e.weapon + (e.head ? '*' : '')] = (guns[e.weapon + (e.head ? '*' : '')] ?? 0) + 1;
      w.players.forEach((p, i) => {
        const l = last[i]; n++; if (p.pos.y > 3) up++;
        expect(Number.isFinite(p.pos.x) && Math.abs(p.pos.x) < 40 && Math.abs(p.pos.z) < 30).toBe(true);
        if (!p.alive || m.bots[i].holding || m.bots[i]['visible'] || Math.hypot(p.pos.x - l.x, p.pos.z - l.z) > 1) last[i] = { ...p.pos, t: w.time };
        else if (w.time - l.t > 5) { stuck++; last[i].t = w.time; }
      });
    }
    expect(w.time).toBeCloseTo(300, 0);
    totals[0] += w.score[0]; totals[1] += w.score[1];
    rows.push({ seed, score: w.score.join('x'), stuck, upstairs: (up / n).toFixed(2), kd: w.players.map((p) => `${p.kills}/${p.deaths}`).join(' '), guns });
    expect(stuck).toBeLessThan(3);
  }
  writeFileSync('node_modules/.match-report.json', JSON.stringify(rows, null, 1));
  expect(totals[0] + totals[1]).toBeGreaterThan(90);
  expect(Math.abs(totals[0] - totals[1]) / (totals[0] + totals[1])).toBeLessThan(0.3);
}, 120000);
