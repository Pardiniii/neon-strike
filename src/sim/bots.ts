import { angDiff, clamp, dist, dist2D, lerp, type V3 } from './math';
import { INDOOR } from './map';
import { clearLine } from './physics';
import { rollTemper } from './temper';
import { CLASSES } from './weapons';
import { eyeOf, idleCommand, type Command, type GameEvent, type Player, type World } from './world';

/** O que um nível de dificuldade muda. Dano, vida e visão são iguais para todos. */
export interface BotSkill {
  reaction: number; reactionVar: number; fov: number; sight: number;
  /** Alcance (m) em que ouve tiros e chance de dar atenção a cada um. */
  hearing: number; notice: number;
  /** Alcance (m) em que ouve passos de corrida; com parede no caminho cai para 60%. */
  steps: number;
  /** Erro de mira (rad) ao ver o alvo, erro mínimo e tempo para afinar. */
  aimStart: number; aimBest: number; aimSettle: number; moveError: number;
  headshot: number; turnSpeed: number; burst: readonly [number, number]; burstPause: readonly [number, number];
  retreatHp: number; retreatChance: number;
}
export type Difficulty = 'easy' | 'normal' | 'hard';
const NORMAL: BotSkill = {
  reaction: 0.36, reactionVar: 0.16, fov: 1.05, sight: 70, hearing: 30, notice: 0.12, steps: 13,
  aimStart: 0.06, aimBest: 0.017, aimSettle: 1.3, moveError: 0.004,
  headshot: 0.15, turnSpeed: 6.5, burst: [3, 6], burstPause: [0.22, 0.5],
  retreatHp: 35, retreatChance: 0.6,
};
export const BOT_SKILLS: Record<Difficulty, BotSkill> = {
  easy: { ...NORMAL, reaction: 0.58, reactionVar: 0.22, hearing: 20, notice: 0.07, steps: 9, aimStart: 0.085, aimBest: 0.028, aimSettle: 1.9, moveError: 0.007, headshot: 0.05, turnSpeed: 5, burst: [2, 5], burstPause: [0.4, 0.85], retreatChance: 0.35 },
  normal: NORMAL,
  hard: { ...NORMAL, reaction: 0.25, reactionVar: 0.08, hearing: 38, notice: 0.18, steps: 17, aimStart: 0.042, aimBest: 0.011, aimSettle: 0.85, moveError: 0.0025, headshot: 0.27, turnSpeed: 8, burstPause: [0.16, 0.36], retreatChance: 0.75 },
};

/** Por quanto tempo, depois de perder o alvo de vista, o bot ainda se considera em tiroteio com ele. */
const FIGHT_MEMORY = 2.5;
/** Escopeta tem um tiro a cada 0,8 s: o bot centra a mira antes de atirar. Fração do erro de mira que sobra. */
const SHOTGUN_CARE = 0.5;

export class Bot {
  /** Inimigo que acabou de ver e ainda não avisou ao time (lido por Radio). */
  spotted: Player | null = null;
  private foe: Player | null = null; private fightT = -99; private glanceYaw = 0; private glanceUntil = -1; private stepT = 0;
  /** Ponto de onde lutava antes de se proteger; próxima vez que pode se proteger; já decidiu o que fazer com o pente vazio. */
  private peek: V3 | null = null; private duckT = 0; private emptyAsked = false;
  /** Ponto por onde o inimigo deve passar, vigiado da emboscada. */
  private trap: V3 | null = null;
  private yaw = 0; private pitch = 0;
  private path: V3[] = []; private pathI = 0; private goal: V3 | null = null; private urgent = false;
  private target: Player | null = null; private visible = false;
  private senseT: number; private seenAt = 0; private readyAt = 0; private lastSeen: V3 | null = null; private lastSeenT = -99;
  private errX = 0; private errY = 0; private errT = 0; private aimHead = false;
  private burst = 0; private pauseT = 0; private strafe = 0; private strafeT = 0; private retreatUntil = -1; private lookT = 0; private lookOff = 0;
  /** 0 = cauteloso, 1 = agressivo. Sorteado a cada vida conforme a arma (temper.ts). */
  temper = 0.5;
  private holdUntil = -1; private holdYaw = 0; private slow = false; private chaseFor: V3 | null = null; private chaseT = 0;
  private stuckT = 0; private stuckPos: V3 = { x: 0, y: 0, z: 0 }; private jumpT = 0; private cutT = 0; private wasAlive = false; private semiUp = false; private lastHp = 100;

  constructor(private w: World, readonly me: Player, readonly skill: BotSkill = BOT_SKILLS.normal) { this.senseT = w.rng() * 0.12; }

  /** Parado de propósito, vigiando um ângulo. */
  get holding() { return this.w.time < this.holdUntil; }

  private rnd = (a: number, b: number) => a + (b - a) * this.w.rng();

  /** Vendo o alvo, ou perdeu ele de vista há pouco e ele segue vivo: nada de longe tira o bot daqui. */
  get engaged() { return this.visible || (!!this.foe?.alive && (!!this.peek || this.w.time - this.fightT < FIGHT_MEMORY)); }

  /** Aviso de um aliado. `go`: pode ir até lá; senão só olha. Devolve se deu atenção. */
  told(pos: V3, go: boolean): boolean {
    if (!this.me.alive || this.engaged || this.w.time < this.retreatUntil) return false;
    if (go) this.alert(pos, 2);
    else { this.glanceYaw = Math.atan2(-(pos.x - this.me.pos.x), -(pos.z - this.me.pos.z)); this.glanceUntil = this.w.time + 1.5; }
    return true;
  }

  /** Sons e danos percebidos, a partir dos eventos do passo anterior. */
  hear(events: GameEvent[]) {
    const me = this.me;
    if (!me.alive) return;
    for (const e of events) {
      if (e.type === 'hit' && e.to === me.id && !this.visible) this.alert(this.w.players[e.by].pos, 2);
      else if (e.type === 'shot' && e.weapon !== 'knife') {
        const p = this.w.players[e.id];
        if (p.team !== me.team && !this.engaged && dist(p.pos, me.pos) < this.skill.hearing && this.w.rng() < this.skill.notice) this.alert(p.pos, 5);
      } else if (e.type === 'step' || e.type === 'land') this.hearStep(this.w.players[e.id]);
    }
  }
  /** Passos e quedas: a direção é boa, a distância é um palpite. Andar devagar ou agachado não gera o evento. */
  private hearStep(p: Player) {
    const { w, me } = this, d = dist(p.pos, me.pos);
    if (p.team === me.team || this.engaged || d > this.skill.steps || w.time < this.stepT || w.time < this.retreatUntil) return;
    if (d > this.skill.steps * 0.6 && !clearLine(w.map.boxes, eyeOf(me), eyeOf(p))) return;
    if (w.rng() > 0.35) return;
    this.stepT = w.time + 1.2; this.alert(p.pos, 0.5 + d * 0.15);
  }
  private alert(pos: V3, blur: number) {
    this.lastSeen = { x: pos.x + this.rnd(-blur, blur), y: pos.y, z: pos.z + this.rnd(-blur, blur) };
    this.lastSeenT = this.w.time; this.goal = this.trap = null;
    if (this.peek) { this.peek = null; this.retreatUntil = -1; }
  }

  private sees(o: Player): boolean {
    const me = this.me, eye = eyeOf(me), d = dist(o.pos, me.pos);
    if (d > this.skill.sight) return false;
    if (d > 3 && o !== this.target && Math.abs(angDiff(Math.atan2(-(o.pos.x - eye.x), -(o.pos.z - eye.z)), this.yaw)) > this.skill.fov) return false;
    const b = this.w.map.boxes;
    return clearLine(b, eye, { x: o.pos.x, y: o.pos.y + o.height - 0.16, z: o.pos.z }) || clearLine(b, eye, { x: o.pos.x, y: o.pos.y + o.height * 0.6, z: o.pos.z });
  }

  private sense() {
    const w = this.w, me = this.me;
    let best: Player | null = null, bs = Infinity;
    for (const o of w.players) {
      if (o.team === me.team || !o.alive || !this.sees(o)) continue;
      const s = dist(o.pos, me.pos) * (o === this.target ? 0.6 : 1);
      if (s < bs) { bs = s; best = o; }
    }
    if (best) {
      if (best !== this.target || (!this.visible && w.time - this.lastSeenT > 1)) {
        this.seenAt = w.time;
        this.readyAt = w.time + this.skill.reaction + this.rnd(-1, 1) * this.skill.reactionVar + bs * 0.003;
        this.aimHead = w.rng() < this.skill.headshot; this.errT = 0; this.burst = 0; this.spotted = best;
      }
      this.target = this.foe = best; this.fightT = w.time; this.visible = true; this.lastSeen = { ...best.pos }; this.lastSeenT = w.time;
    } else {
      this.visible = false;
      if (this.target && (!this.target.alive || w.time - this.lastSeenT > 1)) { if (!this.target.alive) this.lastSeen = null; this.target = null; }
    }
  }

  private setGoal(g: V3, urgent = false): boolean {
    const p = this.w.nav.path(this.me.pos, g);
    if (!p) return false;
    this.path = p; this.pathI = 0; this.goal = g; this.urgent = urgent;
    return true;
  }

  private roam() {
    const { w, me } = this, dirX = me.team === 0 ? 1 : -1;
    // Agressivos escolhem destinos no lado inimigo; cautelosos ficam no próprio lado
    const push = lerp(-0.6, 0.9, this.temper);
    let best: V3 | null = null, bs = -Infinity;
    for (const q of w.map.pois) {
      const d = dist2D(q, me.pos);
      if (d < 9) continue;
      let v = this.rnd(0, 26) - d * 0.35 + q.x * dirX * push + (q.y > 1 ? 6 : 0);
      if (me.cls === 'shotgun' && q.x * dirX > -6 && q.x > INDOOR.x0 && q.x < INDOOR.x1 && q.z > INDOOR.z0) v += 8;
      // Andar em grupo: prefere destinos perto de aliados
      for (const o of w.players) if (o !== me && o.alive && o.team === me.team && dist2D(o.pos, q) < 12) v += 3;
      if (v > bs) { bs = v; best = q; }
    }
    if (best) this.setGoal(best);
    this.slow = w.rng() < 0.7 - this.temper * 1.2;
  }

  /** Para por um tempo olhando para `at` ou, sem alvo, para o ponto visível mais longe do lado inimigo. */
  private hold(secs: number, at: V3 | null = null) {
    const { w, me } = this, dirX = me.team === 0 ? 1 : -1, eye = eyeOf(me);
    if (!at) {
      let bs = -Infinity;
      for (const q of w.map.pois) {
        const d = dist2D(q, me.pos), s = d + (q.x - me.pos.x) * dirX + this.rnd(0, 12);
        if (d > 5 && s > bs && clearLine(w.map.boxes, eye, { x: q.x, y: q.y + 1.4, z: q.z })) { bs = s; at = q; }
      }
    }
    if (!at) return;
    this.holdYaw = Math.atan2(-(at.x - me.pos.x), -(at.z - me.pos.z)); this.holdUntil = w.time + secs; this.goal = null;
  }

  /** Protege-se por perto por `secs` segundos e depois volta a espiar do mesmo ponto. */
  private duck(from: V3, secs: number): boolean {
    const now = this.w.time;
    this.duckT = now + 2;
    if (!this.findCover(from, 5)) return false;
    this.peek = { ...this.me.pos }; this.retreatUntil = now + secs; this.duckT = now + secs + this.rnd(2, 5); this.burst = 0;
    return true;
  }

  /** Escopeta: espera fora da vista de `foe`, a poucos metros do caminho que ele faria até aqui. */
  private ambush(foe: V3): boolean {
    const { w, me } = this, way = w.nav.path(foe, me.pos), eye = { x: foe.x, y: foe.y + 1.6, z: foe.z };
    if (!way) return false;
    let best: V3 | null = null, bs = Infinity, trap: V3 | null = null;
    for (let i = 0; i < 16; i++) {
      const id = w.nav.nearest({ x: me.pos.x + this.rnd(-7, 7), y: me.pos.y, z: me.pos.z + this.rnd(-7, 7) });
      if (id < 0) continue;
      const n = w.nav.nodes[id], from = { x: n.x, y: n.y + 1.6, z: n.z };
      if (Math.abs(n.y - me.pos.y) > 1 || clearLine(w.map.boxes, eye, from)) continue;
      // Primeiro ponto do caminho que dá para ver daqui: é onde o inimigo vai aparecer
      const p = way.find((q) => dist(q, n) < 16 && clearLine(w.map.boxes, from, { x: q.x, y: q.y + 1.3, z: q.z }));
      if (!p) continue;
      const d = dist(p, n), s = Math.abs(d - 4) + dist(n, me.pos) * 0.4;
      if (d > 1.5 && d < 8 && s < bs) { bs = s; best = { x: n.x, y: n.y, z: n.z }; trap = p; }
    }
    if (!best || !this.setGoal(best, true)) return false;
    this.trap = trap; return true;
  }

  private findCover(from: V3, reach = 9): boolean {
    const { w, me } = this, eye = { x: from.x, y: from.y + 1.6, z: from.z };
    let best: V3 | null = null, bd = Infinity;
    for (let i = 0; i < 24; i++) {
      const id = w.nav.nearest({ x: me.pos.x + this.rnd(-reach, reach), y: me.pos.y, z: me.pos.z + this.rnd(-reach, reach) });
      if (id < 0) continue;
      const n = w.nav.nodes[id], d = dist(n, me.pos);
      if (Math.abs(n.y - me.pos.y) > 1 || d >= bd || clearLine(w.map.boxes, eye, { x: n.x, y: n.y + 1.2, z: n.z })) continue;
      best = { x: n.x, y: n.y, z: n.z }; bd = d;
    }
    if (!best || !this.setGoal(best, true)) return false;
    // Proteção "perto" que exige dar a volta não serve
    if (reach <= 5 && this.path.length > 7) { this.goal = null; this.urgent = false; return false; }
    return true;
  }

  think(dt: number): Command {
    const { w, me, skill } = this, c = idleCommand(this.yaw, this.pitch);
    if (!me.alive) {
      if (this.wasAlive) { this.wasAlive = false; me.nextCls = CLASSES[[0, 0, 0, 1, 1, 2, 3][Math.floor(w.rng() * 7)]].id; }
      return c;
    }
    if (!this.wasAlive) {
      this.wasAlive = true; this.yaw = me.yaw; this.pitch = 0; this.target = null; this.visible = false; this.lastSeen = null; this.goal = null; this.retreatUntil = -1; this.stuckT = 0; this.holdUntil = this.glanceUntil = -1; this.foe = this.spotted = this.peek = this.trap = null; this.duckT = this.chaseT = 0; this.slow = false; this.temper = rollTemper(me.cls, w.rng);
      this.lastHp = me.hp;
    }
    if ((this.senseT -= dt) <= 0) { this.senseT = 0.1; this.sense(); }

    const t = this.target, def = w.weapon(me), primary = w.weaponId(me, 0), now = w.time;
    // Recuar ferido, uma decisão por dano recebido
    if (me.hp < this.lastHp && me.hp < skill.retreatHp + (0.5 - this.temper) * 40 && this.lastSeen && now > this.retreatUntil && w.rng() < skill.retreatChance)
      if (this.findCover(this.lastSeen)) { this.retreatUntil = now + 3; this.holdUntil = -1; }
    // Levar tiro sem ver de onde: parar ali é morrer
    if (me.hp < this.lastHp && !this.visible) this.holdUntil = -1;
    this.lastHp = me.hp;
    if (this.peek && !this.foe?.alive) { this.peek = null; this.retreatUntil = -1; }
    // Pente vazio na troca de tiros: recarregar protegido, se houver onde (uma decisão por pente)
    if (me.mag[0] > 0) this.emptyAsked = false;
    else if (t && this.visible && me.slot === 0 && !this.emptyAsked && now > this.retreatUntil) {
      this.emptyAsked = true;
      if (dist(t.pos, me.pos) > 5 && w.rng() < 1.05 - this.temper * 0.6) this.duck(t.pos, def.reload + 0.3);
    }
    const retreating = now < this.retreatUntil;

    let wantYaw = this.yaw, wantPitch = 0, moveX = 0, moveZ = 0, turn = skill.turnSpeed;
    const fighting = !!t && this.visible;

    if (fighting && t) {
      const eye = eyeOf(me), d = dist(t.pos, me.pos);
      if ((this.errT -= dt) <= 0) {
        this.errT = this.rnd(0.18, 0.4);
        const settle = clamp((now - this.seenAt) / skill.aimSettle, 0, 1);
        const e = skill.aimStart + (skill.aimBest - skill.aimStart) * settle + Math.hypot(t.vel.x, t.vel.z) * skill.moveError;
        const a = this.rnd(0, Math.PI * 2), r = Math.sqrt(w.rng()) * e * (def.id === 'shotgun' ? SHOTGUN_CARE : 1);
        this.errX = Math.cos(a) * r; this.errY = Math.sin(a) * r * 0.7;
      }
      const ay = t.pos.y + (this.aimHead ? t.height - 0.16 : t.height * 0.58);
      const dx = t.pos.x - eye.x, dy = ay - eye.y, dz = t.pos.z - eye.z;
      wantYaw = Math.atan2(-dx, -dz) + this.errX - me.recoilY * 0.7;
      wantPitch = Math.atan2(dy, Math.hypot(dx, dz)) + this.errY - me.recoilP * 0.7;

      // Movimento de combate conforme a arma
      if ((this.strafeT -= dt) <= 0) { this.strafeT = this.rnd(0.35, 0.95); this.strafe = [-1, 0, 1][Math.floor(w.rng() * 3)]; }
      const ideal = (primary === 'shotgun' ? 5 : primary === 'smg' ? 9 : primary === 'sniper' ? 30 : 17) * lerp(1.3, 0.7, this.temper);
      if (!retreating) {
        const f = d > ideal * 1.4 && primary !== 'sniper' ? 1 : d < ideal * 0.3 && primary !== 'shotgun' ? -0.6 : 0;
        c.forward = f; c.right = this.strafe;
        const close = primary === 'smg' || primary === 'shotgun' || d < 8;
        if (!close && this.burst > 0) { c.forward = 0; c.right = 0; c.crouch = d > 18 && this.aimHead; }
      }
      // Escopeta com o inimigo longe: em vez de atravessar campo aberto, sair da vista e esperar
      if (primary === 'shotgun' && !retreating && d > 14 && now > this.duckT) {
        this.duckT = now + 5;
        if (w.rng() < 0.9 - this.temper * 1.6 && this.ambush(t.pos)) this.retreatUntil = now + 2.5;
      }
      // Trocar para a pistola em vez de recarregar de perto; faca quando encostado
      if (me.slot === 0 && me.mag[0] === 0 && !(retreating && this.peek) && d < 14 && me.mag[1] > 0) c.slot = 1;
      if (me.slot !== 2 && d < 1.8 && me.mag[me.slot] === 0) c.slot = 2;
      if (me.slot === 2 && d > 3) c.slot = me.mag[0] > 0 ? 0 : 1;

      if (!retreating) this.peek = null;
      c.aim = (primary === 'sniper' && me.slot === 0 && d > 7) || (d > 22 && me.slot === 0);
      const off = Math.hypot(angDiff(wantYaw, this.yaw), wantPitch - this.pitch);
      const steady = primary !== 'sniper' || me.slot !== 0 || Math.hypot(me.vel.x, me.vel.z) < 0.8;
      if (now > this.readyAt && off < (def.id === 'shotgun' ? Math.atan(0.1 / d) + 0.01 : Math.atan(0.4 / d) + 0.02) && d < def.range && (def.id !== 'shotgun' || d < 18)) {
        if (this.pauseT > 0) this.pauseT -= dt;
        else {
          if (this.burst <= 0) this.burst = def.auto && d > 7 ? Math.round(this.rnd(skill.burst[0], skill.burst[1])) : 9;
          if (def.auto) c.fire = true;
          else { this.semiUp = !this.semiUp; c.fire = this.semiUp && steady; }
          if (me.sinceShot < dt * 0.5 + 1e-6 && --this.burst <= 0) { this.pauseT = this.rnd(skill.burstPause[0], skill.burstPause[1]); this.aimHead = w.rng() < skill.headshot; }
        }
      }
      // Depois do tiro da sniper ou de uma rajada, às vezes sair da vista e voltar
      if (!retreating && now > this.duckT && me.slot === 0 && me.sinceShot < dt * 0.5 + 1e-6 && d > 8 && (primary === 'sniper' || (this.burst <= 0 && primary !== 'shotgun'))
        && w.rng() < (primary === 'sniper' ? 0.9 - this.temper * 0.7 : 0.6 - this.temper * 0.6)) this.duck(t.pos, this.rnd(1.1, 2));
    } else {
      if (me.slot !== 0 && me.switchT <= 0) c.slot = 0;
      if (me.slot === 0 && me.mag[0] < def.mag * 0.55 && (this.peek || now - this.lastSeenT > 1.2)) c.reload = true;
      if (this.peek && retreating && !this.goal) c.crouch = true;
      if (this.peek && !retreating && !this.goal && !this.setGoal(this.peek, true)) this.peek = null;
      if (!retreating && this.lastSeen && now - this.lastSeenT < 6 && !this.urgent && (!this.goal || dist2D(this.goal, this.lastSeen) > 4)) {
        // Perdeu o inimigo de vista: agressivos perseguem, cautelosos esperam ele reaparecer
        if (this.chaseFor !== this.lastSeen) {
          this.chaseFor = this.lastSeen;
          if (this.holding) this.holdYaw = Math.atan2(-(this.lastSeen.x - me.pos.x), -(this.lastSeen.z - me.pos.z));
          else if (now < this.chaseT) { /* já decidiu perseguir: novos sons não mudam a decisão */ }
          else if (primary === 'shotgun' && dist2D(this.lastSeen, me.pos) > 7 && w.rng() < 0.9 - this.temper * 1.6 && this.ambush(this.lastSeen)) { /* a caminho da emboscada */ }
          else if (w.rng() > 0.25 + this.temper * 1.1) this.hold(this.rnd(2, 5), this.lastSeen);
          else this.chaseT = now + 5;
        }
        if (!this.holding && !this.trap && !this.setGoal(this.lastSeen)) this.lastSeen = null;
      }
      if (this.holding) {
        if ((this.lookT -= dt) <= 0) { this.lookT = this.rnd(0.9, 2.2); this.lookOff = this.rnd(-0.35, 0.35); }
        wantYaw = this.holdYaw + this.lookOff; turn = 2.5;
        c.aim = primary === 'sniper' && me.slot === 0; c.crouch = this.temper < 0.3;
      } else if (!this.goal && !retreating) this.roam();
    }

    // Seguir o caminho
    if (this.goal && (!fighting || retreating)) {
      while (this.pathI < this.path.length && dist2D(this.path[this.pathI], me.pos) < 0.6) this.pathI++;
      if (this.pathI >= this.path.length) {
        const calm = !this.urgent && !retreating;
        if (!retreating) this.peek = null;
        if (this.trap) { this.hold(this.rnd(2.5, 5), this.trap); this.trap = null; }
        this.goal = null; this.urgent = false;
        if (calm && w.rng() < 1.05 - this.temper) this.hold(this.rnd(1.5, 3) + (1 - this.temper) * this.rnd(1, 6));
        if (this.lastSeen && dist2D(this.lastSeen, me.pos) < 4) this.lastSeen = null;
      } else {
        // Cortar caminho em linha reta, checado poucas vezes por segundo
        if ((this.cutT -= dt) <= 0) {
          this.cutT = 0.15;
          for (let i = Math.min(this.path.length - 1, this.pathI + 7); i > this.pathI; i--)
            if (Math.abs(this.path[i].y - me.pos.y) < 0.4 && this.w.nav.walkable(me.pos, this.path[i])) { this.pathI = i; break; }
        }
        const n = this.path[this.pathI];
        const dx = n.x - me.pos.x, dz = n.z - me.pos.z, l = Math.hypot(dx, dz) || 1;
        moveX = dx / l; moveZ = dz / l;
        if (!fighting) {
          if ((this.lookT -= dt) <= 0) { this.lookT = this.rnd(0.8, 2); this.lookOff = w.rng() < 0.45 ? this.rnd(-0.9, 0.9) : 0; }
          const far = this.path[Math.min(this.path.length - 1, this.pathI + 4)];
          const alerted = this.lastSeen && (this.peek || now - this.lastSeenT < 3) ? this.lastSeen : null;
          wantYaw = alerted ? Math.atan2(-(alerted.x - me.pos.x), -(alerted.z - me.pos.z)) : Math.atan2(-(far.x - me.pos.x), -(far.z - me.pos.z)) + this.lookOff;
          wantPitch = clamp((far.y - me.pos.y) * 0.08, -0.3, 0.3);
          turn = alerted ? 5.5 : 3.5;
          c.walk = this.slow && !this.urgent;
        }
        // Destravar
        if ((this.stuckT += dt) > 0.8) {
          if (dist2D(this.stuckPos, me.pos) < 0.5) { this.jumpT = 0.1; if (w.rng() < 0.5) { this.goal = null; this.urgent = false; } }
          this.stuckT = 0; this.stuckPos = { ...me.pos };
        }
      }
    }

    if (!fighting && now < this.glanceUntil) { wantYaw = this.glanceYaw; turn = 5.5; }
    const dy = angDiff(wantYaw, this.yaw), dp = wantPitch - this.pitch, k = 1 - Math.exp(-14 * dt);
    this.yaw = angDiff(this.yaw + clamp(dy * k, -turn * dt, turn * dt), 0);
    this.pitch = clamp(this.pitch + clamp(dp * k, -turn * dt, turn * dt), -1.4, 1.4);
    c.yaw = this.yaw; c.pitch = this.pitch;
    if (moveX || moveZ) {
      const s = Math.sin(this.yaw), q = Math.cos(this.yaw);
      c.forward = -s * moveX - q * moveZ; c.right = q * moveX - s * moveZ;
    }
    if (this.jumpT > 0) { this.jumpT -= dt; c.jump = true; }
    return c;
  }
}
