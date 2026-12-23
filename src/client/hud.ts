import { BHOP_MAX } from '../sim/bhop';
import { CLASSES, RUN_SPEED, WEAPONS, type ClassId, type WeaponId } from '../sim/weapons';
import type { Player, World } from '../sim/world';
import { angDiff } from '../sim/math';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function cards(host: HTMLElement, imgs: Record<string, string>, pick: (id: ClassId) => void) {
  host.innerHTML = CLASSES.map((c, i) => `<button class="card" data-c="${c.id}" type="button"><kbd>${i + 1}</kbd><b>${c.name}</b><img alt="" src="${imgs[c.primary]}"><span>${WEAPONS[c.primary].name}</span><p>${c.desc}</p></button>`).join('');
  host.querySelectorAll<HTMLElement>('.card').forEach((b) => b.addEventListener('click', () => pick(b.dataset.c as ClassId)));
}
export const markCard = (host: HTMLElement, id: ClassId) => host.querySelectorAll<HTMLElement>('.card').forEach((b) => { b.classList.toggle('on', b.dataset.c === id); b.setAttribute('aria-pressed', String(b.dataset.c === id)); });

export function boardHTML(w: World, teams = [0, 1]) {
  const team = (t: number) => `<tr class="t ${t ? 'b' : 'a'}"><td>${t ? 'INIMIGOS' : 'SEU TIME'}</td><td>${w.score[t]}</td><td></td><td></td></tr>` +
    w.players.filter((p) => p.team === t).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((p) => `<tr class="${p.id ? '' : 'me'}"><td>${esc(p.name)}</td><td>${p.kills}</td><td>${p.deaths}</td><td>${p.assists}</td></tr>`).join('');
  return `<tbody><tr><th></th><th>Abates</th><th>Mortes</th><th>Assist.</th></tr>${teams.map(team).join('')}</tbody>`;
}

export class Hud {
  private text = new Map<string, string>(); private radar = $<HTMLCanvasElement>('radar').getContext('2d')!; private bg: HTMLCanvasElement;
  private spotted = new Map<number, number>(); private noteT = 0; private markT = 0; private hurt = 0; private dirs: { el: HTMLElement; x: number; z: number; t: number }[] = [];
  private names = new Map<number, HTMLElement>(); private boardT = 0;
  constructor(private w: World) {
    for (const id of ['feed', 'dirs', 'names']) $(id).innerHTML = '';
    this.bg = document.createElement('canvas'); this.bg.width = 216; this.bg.height = 162; const c = this.bg.getContext('2d')!;
    for (const b of w.map.boxes) { if (b.y0 > 1.5 || Math.abs(b.x0) > 40.2) continue; c.fillStyle = b.y1 > 3 ? '#8f9bc490' : '#8f9bc448'; c.fillRect(this.rx(b.x0), this.rz(b.z0), Math.max(1, (b.x1 - b.x0) * 2.6), Math.max(1, (b.z1 - b.z0) * 2.6)); }
  }
  private rx = (x: number) => 108 + x * 2.6; private rz = (z: number) => 81 + z * 2.6;
  set(id: string, v: string) { if (this.text.get(id) !== v) { this.text.set(id, v); $(id).textContent = v; } }
  spot(id: number) { this.spotted.set(id, this.w.time); }
  note(s: string, color = '#fff') { const n = $('note'); n.textContent = s; n.style.color = color; this.noteT = 1.7; }
  mark(kill: boolean, head: boolean, through = false) { const m = $('marker'); m.style.color = kill ? '#ff3d5e' : head ? '#ffb35a' : through ? '#c98a3a' : '#fff'; this.markT = kill ? 0.4 : 0.2; }
  damage(x: number, z: number, amount: number) { this.hurt = Math.min(1, this.hurt + amount / 60); const el = document.createElement('i'); $('dirs').append(el); this.dirs.push({ el, x, z, t: 1 }); }
  kill(by: Player, to: Player, weapon: WeaponId, head: boolean) {
    const d = document.createElement('div'); d.className = by.id === 0 || to.id === 0 ? 'me' : ''; const cls = (p: Player) => (p.team ? 'b' : 'a');
    d.innerHTML = `<span class="${cls(by)}">${esc(by.name)}</span><em>${WEAPONS[weapon].name}${head ? ' · CABEÇA' : ''}</em><span class="${cls(to)}">${esc(to.name)}</span>`;
    const f = $('feed'); f.append(d); while (f.children.length > 5) f.firstChild!.remove(); setTimeout(() => d.remove(), 5000);
  }
  update(dt: number, yaw: number, o: { gap: number; scoped: boolean; /** Mirando com a arma: só a mira dela aparece. */ aiming: boolean; speedo: boolean; showBoard: boolean; project: (p: Player) => [number, number] | null }) {
    const w = this.w, me = w.players[0], s = Math.ceil(w.timeLeft), def = w.weapon(me);
    this.set('clock', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); this.set('s0', String(w.score[0])); this.set('s1', String(w.score[1]));
    const hp = Math.ceil(me.hp); const h = $('hp'); h.children[1].textContent = String(hp); (h.querySelector('i') as HTMLElement).style.width = `${hp}%`; h.classList.toggle('low', hp <= 30);
    this.set('gun', def.name + (me.reloadT > 0 ? ' · RECARREGANDO' : '')); this.set('mag', me.slot === 2 ? '∞' : String(me.mag[me.slot])); this.set('res', me.slot === 2 ? '' : String(me.reserve[me.slot]));
    $('mag').classList.toggle('low', me.slot < 2 && me.mag[me.slot] <= def.mag * 0.25);
    [...$('slots').children].forEach((l, i) => l.classList.toggle('on', i === me.slot));
    $('cross').hidden = !me.alive || o.scoped || o.aiming || (def.id === 'sniper'); $('cross').style.setProperty('--g', `${o.gap.toFixed(1)}px`); $('scope').hidden = !o.scoped;
    $('speed').hidden = !o.speedo || !me.alive;
    if (o.speedo) { const sp = Math.hypot(me.vel.x, me.vel.z), k = sp / (RUN_SPEED * def.mobility * BHOP_MAX), el = $('speed'); this.set('speedv', sp.toFixed(1)); $('speedb').style.width = `${Math.min(100, k * 100)}%`; el.classList.toggle('max', k > 0.985); }
    this.noteT -= dt; $('note').style.opacity = String(Math.min(1, Math.max(0, this.noteT * 2))); this.markT -= dt; $('marker').style.opacity = this.markT > 0 ? '1' : '0';
    this.hurt = Math.max(0, this.hurt - dt * 1.2); $('vignette').style.opacity = String(Math.max(this.hurt * 0.6, me.alive && hp <= 30 ? 0.22 : 0));
    this.dirs = this.dirs.filter((d) => { d.t -= dt; if (d.t <= 0 || !me.alive) { d.el.remove(); return false; } const a = angDiff(Math.atan2(-(d.x - me.pos.x), -(d.z - me.pos.z)), yaw); d.el.style.transform = `rotate(${-a}rad)`; d.el.style.opacity = String(d.t); return true; });
    for (const p of w.players) if (p.team === 0 && p.id) {
      let el = this.names.get(p.id); if (!el) { el = document.createElement('span'); el.textContent = p.name; $('names').append(el); this.names.set(p.id, el); }
      const q = p.alive ? o.project(p) : null; el.style.display = q ? '' : 'none'; if (q) el.style.transform = `translate(${q[0]}px,${q[1]}px) translate(-50%,-100%)`;
    }
    if ((this.radarT -= dt) < 0) { this.radarT = 0.05; this.drawRadar(yaw); }
    const b = $('board'); if (o.showBoard) { if (b.hidden || (this.boardT -= dt) < 0) { b.innerHTML = boardHTML(w); this.boardT = 0.3; } } b.hidden = !o.showBoard;
  }
  private radarT = 0;
  private drawRadar(yaw: number) {
    const w = this.w;
    const c = this.radar; c.clearRect(0, 0, 216, 162); c.drawImage(this.bg, 0, 0);
    for (const p of w.players) {
      if (!p.alive || (p.team && w.time - (this.spotted.get(p.id) ?? -9) > 1.5)) continue;
      c.save(); c.translate(this.rx(p.pos.x), this.rz(p.pos.z)); c.rotate(-(p.id ? p.yaw : yaw)); c.fillStyle = p.id === 0 ? '#fff' : p.team ? '#ff3d5e' : '#35e4ff'; const k = p.id ? 1 : 1.3; c.beginPath(); c.moveTo(0, -6 * k); c.lineTo(3.6 * k, 4 * k); c.lineTo(-3.6 * k, 4 * k); c.fill(); c.restore();
    }
  }
}
