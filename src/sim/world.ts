import { airAccelerate, BHOP_MAX, capSpeed, JUMP_BUFFER, skid, SKID_TICKS } from './bhop';
import { angDiff, clamp, dirFrom, dist, makeRng, v3, type Rng, type V3 } from './math';
import { buildMap, type GameMap, type Mat } from './map';
import { NavGrid } from './nav';
import { wallPass } from './materials';
import { CROUCH_H, moveBody, rayBox, raycastAll, STAND_H, floorMat } from './physics';
import { classById, damageAt, reloadTime, RUN_SPEED, spreadOf, WEAPONS, type BodyPart, type ClassId, type WeaponDef, type WeaponId } from './weapons';
import type { GameMode, Team } from './mode';

/** Entrada de um jogador em um passo. Humano, bot ou (no futuro) rede enviam a mesma coisa. */
export interface Command {
  forward: number; right: number; jump: boolean; /** Aperto avulso (roda do mouse ou toque rápido): vale um pulo neste quadro. */ hop?: boolean; crouch: boolean; walk: boolean;
  fire: boolean; aim: boolean; reload: boolean; slot: number; yaw: number; pitch: number;
}
export const idleCommand = (yaw = 0, pitch = 0): Command =>
  ({ forward: 0, right: 0, jump: false, crouch: false, walk: false, fire: false, aim: false, reload: false, slot: -1, yaw, pitch });

export interface Player {
  id: number; name: string; team: Team; isBot: boolean;
  pos: V3; vel: V3; grounded: boolean; height: number; crouch: number;
  yaw: number; pitch: number; recoilP: number; recoilY: number; bloom: number;
  hp: number; alive: boolean; respawnT: number; protectT: number;
  cls: ClassId; nextCls: ClassId;
  /** 0 = principal, 1 = pistola, 2 = faca. */
  slot: number; mag: number[]; reserve: number[];
  cooldown: number; reloadT: number;
  /** Duração da recarga em curso e quantas balas ela coloca. */
  reloadDur: number; reloadN: number; switchT: number; aiming: boolean; fireHeld: boolean; sinceShot: number;
  /** Espaço já estava apertado; aperto guardado (quadros); quadros no chão desde o pouso. */
  jumpHeld: boolean; jumpBuf: number; groundN: number;
  stepDist: number; kills: number; deaths: number; assists: number; dealt: Map<number, number>; lastAttacker: number;
}

export type GameEvent =
  | { type: 'shot'; id: number; weapon: WeaponId; from: V3; hits: { to: V3; n: V3 | null; body: boolean; exit?: boolean }[] }
  | { type: 'hit'; by: number; to: number; part: BodyPart; damage: number; pos: V3; through: boolean }
  | { type: 'kill'; by: number; to: number; weapon: WeaponId; head: boolean }
  | { type: 'spawn' | 'reload' | 'jump' | 'land' | 'switch' | 'dry'; id: number }
  | { type: 'step'; id: number; mat: Mat | 'ground' }
  | { type: 'end' };

export const MAX_HP = 100;
const GRAVITY = 18, JUMP = 6.2;
export const eyeOf = (p: Player): V3 => ({ x: p.pos.x, y: p.pos.y + p.height - 0.14, z: p.pos.z });

export class World {
  map: GameMap; nav: NavGrid; rng: Rng;
  players: Player[] = [];
  events: GameEvent[] = [];
  score: [number, number] = [0, 0];
  time = 0; timeLeft: number; over = false;

  constructor(public mode: GameMode, seed = 1, map = buildMap()) {
    this.map = map; this.nav = new NavGrid(map.boxes); this.rng = makeRng(seed); this.timeLeft = mode.duration;
  }

  addPlayer(name: string, team: Team, isBot: boolean, cls: ClassId): Player {
    const p: Player = {
      id: this.players.length, name, team, isBot, pos: v3(), vel: v3(), grounded: true, height: STAND_H, crouch: 0,
      yaw: 0, pitch: 0, recoilP: 0, recoilY: 0, bloom: 0, hp: 0, alive: false, respawnT: 0, protectT: 0, cls, nextCls: cls,
      slot: 0, mag: [0, 0, 0], reserve: [0, 0, 0], cooldown: 0, reloadT: 0, reloadDur: 0, reloadN: 0, switchT: 0, aiming: false, fireHeld: false, sinceShot: 9,
      jumpHeld: false, jumpBuf: 0, groundN: 99, stepDist: 0, kills: 0, deaths: 0, assists: 0, dealt: new Map(), lastAttacker: -1,
    };
    this.players.push(p);
    this.spawn(p);
    return p;
  }

  weaponId = (p: Player, slot = p.slot): WeaponId => (slot === 0 ? classById(p.cls).primary : slot === 1 ? 'pistol' : 'knife');
  weapon = (p: Player, slot = p.slot): WeaponDef => WEAPONS[this.weaponId(p, slot)];
  /** 0 logo após o tiro, 1 com a arma pronta. Só a sniper tem ciclo visível. */
  cycleProgress(p: Player): number {
    const w = this.weapon(p);
    return w.id === 'sniper' ? clamp(1 - p.cooldown / (60 / w.rpm), 0, 1) : 1;
  }
  currentSpread(p: Player): number {
    return spreadOf(this.weapon(p), { speed: Math.hypot(p.vel.x, p.vel.z), airborne: !p.grounded, crouch: p.crouch, aiming: p.aiming, bloom: p.bloom });
  }

  private spawn(p: Player) {
    let best = this.map.spawns[p.team][0], bs = -Infinity;
    for (const s of this.map.spawns[p.team]) {
      let near = 40;
      let crowd = 0;
      for (const o of this.players) if (o !== p && o.alive) { const d = dist(o.pos, s); if (o.team !== p.team) near = Math.min(near, d); else if (d < 2) crowd = 50; }
      const v = near - crowd + this.rng() * 8;
      if (v > bs) { bs = v; best = s; }
    }
    p.cls = p.nextCls;
    p.pos = { ...best }; p.vel = v3(); p.grounded = true; p.height = STAND_H; p.crouch = 0;
    p.yaw = p.team === 0 ? -Math.PI / 2 : Math.PI / 2; p.pitch = 0;
    p.recoilP = p.recoilY = p.bloom = 0; p.hp = MAX_HP; p.alive = true; p.protectT = 1.5; p.slot = 0;
    p.mag = [0, 1, 2].map((s) => this.weapon(p, s).mag); p.reserve = [0, 1, 2].map((s) => this.weapon(p, s).reserve);
    p.jumpBuf = 0; p.groundN = 99; p.cooldown = p.reloadT = 0; p.switchT = 0.3; p.aiming = false; p.dealt.clear(); p.lastAttacker = -1;
    this.events.push({ type: 'spawn', id: p.id });
  }

  step(dt: number, cmds: Map<number, Command>) {
    if (this.over) return;
    this.time += dt; this.timeLeft = Math.max(0, this.timeLeft - dt);
    for (const p of this.players) {
      if (!p.alive) { p.respawnT -= dt; if (p.respawnT <= 1e-6) this.spawn(p); continue; }
      this.stepPlayer(p, cmds.get(p.id) ?? idleCommand(p.yaw, p.pitch), dt);
    }
    if (this.timeLeft <= 0) { this.over = true; this.events.push({ type: 'end' }); }
  }

  private stepPlayer(p: Player, c: Command, dt: number) {
    p.yaw = c.yaw; p.pitch = clamp(c.pitch, -1.5, 1.5);
    p.protectT = Math.max(0, p.protectT - dt);

    // Agachar: só levanta se houver espaço
    let want = c.crouch ? CROUCH_H : STAND_H;
    if (want > p.height) for (const b of this.map.boxes)
      if (b.y0 >= p.pos.y + p.height - 0.01 && b.y0 < p.pos.y + STAND_H && p.pos.x + 0.34 > b.x0 && p.pos.x - 0.34 < b.x1 && p.pos.z + 0.34 > b.z0 && p.pos.z - 0.34 < b.z1) want = p.height;
    p.height += clamp(want - p.height, -4 * dt, 4 * dt);
    p.crouch = (STAND_H - p.height) / (STAND_H - CROUCH_H);

    const w = this.weapon(p);
    // A sniper abre o ferrolho depois de cada tiro: a mira fecha até o ciclo terminar
    p.aiming = c.aim && p.slot !== 2 && p.reloadT <= 0 && p.switchT <= 0 && !(w.id === 'sniper' && p.cooldown > 0);
    let speed = RUN_SPEED * w.mobility * (1 - 0.52 * p.crouch);
    if (c.walk) speed *= 0.5;
    if (p.aiming) speed *= w.zoom > 2 ? 0.45 : 0.7;
    const l = Math.max(1, Math.hypot(c.forward, c.right)), sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
    const tx = ((-sn * c.forward + cs * c.right) / l) * speed, tz = ((-cs * c.forward - sn * c.right) / l) * speed;
    // Um aperto = um pulo. Os bots seguram o botão e mantêm o controle de ar antigo
    const press = !!c.hop || (c.jump && !p.jumpHeld); p.jumpHeld = c.jump;
    const jump = p.grounded && (p.isBot ? c.jump : press || p.jumpBuf > 0);
    p.jumpBuf = jump ? 0 : press && !p.grounded ? JUMP_BUFFER : Math.max(0, p.jumpBuf - 1);
    const top = RUN_SPEED * w.mobility;
    if (p.isBot || (p.grounded && !jump && !(p.groundN < SKID_TICKS && (!c.forward || Math.hypot(p.vel.x, p.vel.z) > speed)))) {
      const k = 1 - Math.exp(-(p.grounded ? 13 : 2.5) * dt);
      p.vel.x += (tx - p.vel.x) * k; p.vel.z += (tz - p.vel.z) * k;
    } else if (p.grounded && !jump) skid(p.vel, speed, dt);
    else { const m = Math.hypot(tx, tz) || 1; airAccelerate(p.vel, tx / m, tz / m, speed, dt); }
    // Aliados e inimigos se afastam suavemente em vez de travar
    for (const o of this.players) if (o !== p && o.alive && Math.abs(o.pos.y - p.pos.y) < 1.5) {
      const dx = p.pos.x - o.pos.x, dz = p.pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.7 && d > 1e-3) { p.vel.x += (dx / d) * 22 * dt; p.vel.z += (dz / d) * 22 * dt; }
    }
    if (!p.isBot) capSpeed(p.vel, top * BHOP_MAX);
    if (jump) { p.vel.y = JUMP; p.grounded = false; this.events.push({ type: 'jump', id: p.id }); }
    else p.vel.y -= GRAVITY * dt;
    const air = !p.grounded, fall = p.vel.y;
    moveBody(this.map.boxes, p, dt);
    p.groundN = p.grounded ? (air ? 0 : p.groundN + 1) : 0;
    if (air && p.grounded && fall < -4) this.events.push({ type: 'land', id: p.id });
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (p.grounded && hs > 3.2) { p.stepDist += hs * dt; if (p.stepDist > 2.3) { p.stepDist = 0; this.events.push({ type: 'step', id: p.id, mat: floorMat(this.map.boxes, p.pos.x, p.pos.z, p.pos.y + 0.1) }); } }

    // Armas
    p.cooldown = Math.max(0, p.cooldown - dt); p.switchT = Math.max(0, p.switchT - dt); p.sinceShot += dt;
    const rec = Math.exp(-(p.sinceShot > 0.14 ? 9 : 1.5) * dt);
    p.recoilP *= rec; p.recoilY *= rec; p.bloom *= Math.exp(-(p.sinceShot > 0.14 ? 10 : 1) * dt);
    if (c.slot >= 0 && c.slot <= 2 && c.slot !== p.slot) {
      p.slot = c.slot; p.reloadT = 0; p.switchT = 0.45; p.cooldown = 0; p.bloom = 0; this.events.push({ type: 'switch', id: p.id });
    }
    const def = this.weapon(p), s = p.slot;
    if (p.reloadT > 0) {
      p.reloadT -= dt;
      if (p.reloadT <= 0) { p.reloadT = 0; const n = Math.min(def.mag - p.mag[s], p.reserve[s]); p.mag[s] += n; p.reserve[s] -= n; }
    }
    const canReload = s < 2 && p.reloadT <= 0 && p.switchT <= 0 && p.mag[s] < def.mag && p.reserve[s] > 0;
    if (canReload && (c.reload || (p.mag[s] === 0 && p.cooldown <= 0))) { p.reloadN = Math.min(def.mag - p.mag[s], p.reserve[s]); p.reloadT = p.reloadDur = reloadTime(def, p.reloadN); this.events.push({ type: 'reload', id: p.id }); }
    if (c.fire && p.cooldown <= 0 && p.switchT <= 0 && p.reloadT <= 0 && (def.auto || !p.fireHeld)) {
      if (s === 2 || p.mag[s] > 0) this.shoot(p, def);
      else if (!p.fireHeld) this.events.push({ type: 'dry', id: p.id });
    }
    p.fireHeld = c.fire;
  }

  private shoot(p: Player, w: WeaponDef) {
    const from = eyeOf(p), spread = this.currentSpread(p);
    p.protectT = 0; p.cooldown = 60 / w.rpm; p.sinceShot = 0;
    if (p.slot < 2) p.mag[p.slot]--;
    const hits: { to: V3; n: V3 | null; body: boolean; exit?: boolean }[] = [];
    const total = new Map<Player, { dmg: number; part: BodyPart; pos: V3; through: boolean }>();
    const at = (d: V3, t: number): V3 => ({ x: from.x + d.x * t, y: from.y + d.y * t, z: from.z + d.z * t });
    const MAX_WALLS = 2;
    for (let i = 0; i < w.pellets; i++) {
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * spread;
      const d = dirFrom(p.yaw + p.recoilY + Math.cos(a) * r, p.pitch + p.recoilP + Math.sin(a) * r);
      const slabs = raycastAll(this.map.boxes, from, d, w.range);
      // O chão nunca é atravessado
      const floorT = d.y < 0 ? -from.y / d.y : Infinity;
      let mult = 1, walls = 0, cursor = 0;
      for (let k = 0; k <= slabs.length; k++) {
        const slab = slabs[k];
        const limit = Math.min(slab ? Math.max(slab.t0, cursor) : w.range, floorT, w.range);
        // Alguém antes da próxima parede?
        let t = limit, victim: Player | null = null, part: BodyPart = 'torso';
        for (const o of this.players) {
          if (!o.alive || o.team === p.team) continue;
          const h = hitBody(o, from, d, t);
          if (h && h.t >= cursor) { t = h.t; victim = o; part = h.part; }
        }
        if (victim) {
          const to = at(d, t);
          hits.push({ to, n: null, body: true });
          if (victim.protectT <= 0) {
            let dmg = damageAt(w, part, t) * mult;
            // Facada nas costas mata
            if (w.id === 'knife' && Math.abs(angDiff(p.yaw, victim.yaw)) < 1) dmg = 100;
            const e = total.get(victim) ?? { dmg: 0, part, pos: to, through: false };
            e.dmg += dmg; e.through = e.through || mult < 1; if (part === 'head') e.part = 'head';
            total.set(victim, e);
          }
          break;
        }
        if (floorT <= limit) { hits.push({ to: at(d, floorT), n: { x: 0, y: 1, z: 0 }, body: false }); break; }
        if (!slab) break;
        const thick = slab.t1 - Math.max(slab.t0, cursor);
        const pass = walls < MAX_WALLS ? wallPass(w.pen, slab.box.mat, thick) : 0;
        hits.push({ to: at(d, limit), n: slab.n0, body: false });
        if (pass <= 0) break;
        mult *= pass; walls++; cursor = slab.t1 + 0.001;
        hits.push({ to: at(d, slab.t1), n: slab.n1, body: false, exit: true });
      }
    }
    this.events.push({ type: 'shot', id: p.id, weapon: w.id, from, hits });
    for (const [v, e] of total) this.damage(p, v, e.dmg, e.part, w.id, e.pos, e.through);
    const crouch = 1 - 0.25 * p.crouch;
    p.recoilP = Math.min(p.recoilP + w.recoil * crouch, 0.11);
    p.recoilY = clamp(p.recoilY + (this.rng() - 0.5) * 2 * w.recoilSide * crouch, -0.04, 0.04);
    p.bloom = Math.min(p.bloom + w.bloom, w.bloomMax);
  }

  damage(by: Player, to: Player, amount: number, part: BodyPart, weapon: WeaponId, pos: V3, through = false) {
    if (!to.alive) return;
    const dmg = Math.min(to.hp, amount);
    to.hp -= dmg; to.lastAttacker = by.id;
    to.dealt.set(by.id, (to.dealt.get(by.id) ?? 0) + dmg);
    this.events.push({ type: 'hit', by: by.id, to: to.id, part, damage: amount, pos, through });
    if (to.hp > 0.01) return;
    to.hp = 0; to.alive = false; to.respawnT = this.mode.respawnDelay; to.deaths++; to.vel = v3();
    by.kills++; this.mode.onKill(this.score, by.team);
    for (const [id, d] of to.dealt) if (id !== by.id && d >= 40) this.players[id].assists++;
    by.reserve[0] += this.weapon(by, 0).mag;
    this.events.push({ type: 'kill', by: by.id, to: to.id, weapon, head: part === 'head' });
  }
}

const HEAD = { x0: -0.14, x1: 0.14, y0: 0, y1: 0, z0: -0.17, z1: 0.13 };
/** Cabeça, tronco (com braços) e pernas, no referencial do corpo. */
export function hitBody(p: Player, o: V3, d: V3, max: number): { t: number; part: BodyPart } | null {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), rx = o.x - p.pos.x, rz = o.z - p.pos.z;
  const lo = { x: c * rx - s * rz, y: o.y - p.pos.y, z: s * rx + c * rz };
  const ld = { x: c * d.x - s * d.z, y: d.y, z: s * d.x + c * d.z };
  const h = p.height, hip = h - 0.92;
  let best: { t: number; part: BodyPart } | null = null;
  const test = (part: BodyPart, b: typeof HEAD) => {
    const t = rayBox(lo, ld, b, best ? best.t : max);
    if (t >= 0 && (!best || t < best.t)) best = { t, part };
  };
  test('head', { ...HEAD, y0: h - 0.3, y1: h + 0.02 });
  test('torso', { x0: -0.31, x1: 0.31, y0: hip, y1: h - 0.3, z0: -0.19, z1: 0.17 });
  test('legs', { x0: -0.22, x1: 0.22, y0: 0, y1: hip, z0: -0.17, z1: 0.17 });
  return best;
}
