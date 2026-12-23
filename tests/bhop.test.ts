import { describe, expect, it } from 'vitest';
import { TICK } from '../src/sim/match';
import { TeamDeathmatch } from '../src/sim/mode';
import { RUN_SPEED } from '../src/sim/weapons';
import { idleCommand, World, type Command, type Player } from '../src/sim/world';

/** Mundo sem paredes, com um jogador correndo no chão a favor de -Z. */
const field = (isBot = false) => {
  const w = new World(TeamDeathmatch, 3); w.map = { ...w.map, boxes: [] };
  const p = w.addPlayer('a', 0, isBot, 'assault'); p.pos = { x: 0, y: 0, z: 0 }; p.yaw = 0;
  const run = RUN_SPEED * w.weapon(p).mobility; p.vel = { x: 0, y: 0, z: -run };
  return { w, p, run };
};
const step = (w: World, p: Player, c: Partial<Command>) => w.step(TICK, new Map([[p.id, { ...idleCommand(p.yaw), ...c }]]));
const speed = (p: Player) => Math.hypot(p.vel.x, p.vel.z);
/** Pula `hops` vezes alternando A e D com o mouse no mesmo sentido; `late` = quadros parados no chão. */
const hop = (w: World, p: Player, hops: number, o: { late?: number; rate?: number; keys?: Partial<Command>; wrong?: boolean } = {}) => {
  let side = 1, yaw = 0;
  for (let h = 0; h < hops; h++) {
    if (h) for (let i = 0; i < (o.late ?? 0); i++) step(w, p, { yaw });
    yaw = Math.atan2(-p.vel.x, -p.vel.z);
    let first = true;
    do {
      yaw -= side * (((o.rate ?? 120) * Math.PI) / 180) * TICK * (o.wrong ? -1 : 1);
      step(w, p, { yaw, right: side, ...o.keys, jump: first }); first = false;
    } while (!p.grounded);
    side = -side;
  }
};

describe('bunny hop', () => {
  it('ganha velocidade com A/D e mouse juntos', () => { const { w, p, run } = field(); hop(w, p, 3); expect(speed(p)).toBeGreaterThan(run * 1.3); });
  it('chega ao teto em cerca de 5 pulos perfeitos', () => { const { w, p, run } = field(); hop(w, p, 5); expect(speed(p)).toBeCloseTo(run * 1.6, 1); });
  it('nunca passa de 1,6x a corrida', () => {
    const { w, p, run } = field();
    for (const rate of [90, 200, 400, 900]) { hop(w, p, 15, { rate }); expect(speed(p)).toBeLessThanOrEqual(run * 1.6 + 1e-6); }
  });
  it('só W no ar não acelera', () => { const { w, p, run } = field(); hop(w, p, 6, { rate: 90, keys: { forward: 1, right: 0 } }); expect(speed(p)).toBeLessThan(run * 1.001); });
  it('mouse para o lado contrário da tecla não acelera', () => { const { w, p, run } = field(); hop(w, p, 4, { wrong: true }); expect(speed(p)).toBeLessThan(run * 1.06); });
  it('sem tecla no ar mantém a velocidade', () => { const { w, p, run } = field(); hop(w, p, 1, { keys: { right: 0 } }); expect(speed(p)).toBeCloseTo(run, 3); });
  it('atrasar 1 quadro ainda rende ganho, só que menor', () => { const { w, p, run } = field(); hop(w, p, 5, { late: 1 }); expect(speed(p)).toBeGreaterThan(run * 1.4); expect(speed(p)).toBeLessThan(run * 1.6); });
  it('soltar tudo após o pouso para o boneco rápido', () => { const { w, p } = field(); hop(w, p, 5); for (let i = 0; i < 30; i++) step(w, p, {}); expect(speed(p)).toBeLessThan(0.5); });
  it('cada quadro de atraso custa velocidade', () => {
    const end = [0, 1, 3, 6].map((late) => { const { w, p } = field(); hop(w, p, 5, { late }); return speed(p); });
    expect(end[0]).toBeGreaterThan(end[1] + 0.3); expect(end[1]).toBeGreaterThan(end[2] + 0.3); expect(end[2]).toBeGreaterThan(end[3]);
  });
});

describe('tempo do pulo', () => {
  it('segurar o espaço pula uma vez só', () => { const { w, p } = field(); let n = 0; for (let i = 0; i < 150; i++) step(w, p, { jump: true }); n = w.events.filter((e) => e.type === 'jump').length; expect(n).toBe(1); });
  /** Aperta de novo `early` quadros antes do primeiro quadro no chão e conta os pulos. */
  const early = (k: number, key: 'jump' | 'hop') => {
    const probe = field(); step(probe.w, probe.p, { jump: true }); let air = 1; while (!probe.p.grounded) { step(probe.w, probe.p, {}); air++; }
    const { w, p } = field(); for (let i = 0; i < air + 10; i++) step(w, p, { [key]: i === 0 || i === air - k });
    return w.events.filter((e) => e.type === 'jump').length;
  };
  for (const key of ['jump', 'hop'] as const) it(`aceita até 2 quadros antes e perde o aperto mais cedo (${key})`, () => expect([0, 1, 2, 3, 6].map((k) => early(k, key))).toEqual([2, 2, 2, 1, 1]));
  it('dois giros seguidos da roda contam como dois apertos', () => {
    const { w, p } = field(); step(w, p, { hop: true }); let n = 0;
    while (n++ < 100) step(w, p, { hop: true });
    expect(w.events.filter((e) => e.type === 'jump').length).toBeGreaterThan(1);
  });
});

it('sobe em caixa pulando encostado nela', () => {
  const { w, p } = field(); w.map = { ...w.map, boxes: [{ x0: -1, x1: 1, y0: 0, y1: 0.95, z0: -30, z1: -1, mat: 'crate' } as never] };
  for (let i = 0; i < 60; i++) step(w, p, { forward: 1 });
  for (let i = 0; i < 90; i++) step(w, p, { forward: 1, jump: i === 0 });
  expect(p.pos.y).toBeGreaterThan(0.9);
});
it('bots continuam com o movimento de antes', () => { const { w, p, run } = field(true); hop(w, p, 5); expect(speed(p)).toBeLessThan(run * 1.02); });
