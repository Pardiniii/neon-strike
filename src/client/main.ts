import { AimInput } from './aim';
import { loadManifest } from './samples';
import { photoTextures } from './textures';
import { KNIFE_SWING_SECONDS } from './anim';
import * as THREE from 'three';
import { clamp, dirFrom, lerp, type V3 } from '../sim/math';
import type { Difficulty } from '../sim/bots';
import { Match, TICK } from '../sim/match';
import { buildMap } from '../sim/map';
import { clearLine, floorBelow, raycastAll } from '../sim/physics';
import { CLASSES, WEAPONS, type ClassId } from '../sim/weapons';
import { eyeOf, idleCommand, type Command, type GameEvent, type Player } from '../sim/world';
import { Sound } from './audio';
import { Effects } from './effects';
import { $, boardHTML, cards, Hud, markCard } from './hud';
import { buildLevel, FOG, type Level } from './level';
import { viewGun } from './guns';
import { CharacterModel, type Mats } from './models';
import { detailMaterial, ViewModel } from './viewmodel';

const params = new URLSearchParams(location.search);
/** ?auto: um bot joga no seu lugar (para testes e demonstração). */
const AUTO = params.has('auto');
const store = { get: (k: string, d: string) => { try { return localStorage.getItem('ns.' + k) ?? d; } catch { return d; } }, set: (k: string, v: string) => { try { localStorage.setItem('ns.' + k, v); } catch { /* armazenamento bloqueado */ } } };
const DIFF_NOTE: Record<Difficulty, string> = { easy: 'Inimigos demoram a reagir e erram mais.', normal: 'Inimigos no mesmo nível dos seus aliados.', hard: 'Inimigos reagem rápido e miram melhor.' };
const opt = { sens: +store.get('sens', '1'), vol: +store.get('vol', '0.6'), gfx: +store.get('gfx', '1'), cls: store.get('cls', 'assault') as ClassId, diff: store.get('diff', 'normal') as Difficulty, wheelJump: store.get('wheeljump', '0') === '1', speedo: store.get('speedo', '0') === '1' };
if (!CLASSES.some((c) => c.id === opt.cls)) opt.cls = 'assault';
if (!Object.hasOwn(DIFF_NOTE, opt.diff)) opt.diff = 'normal';

const canvas = $<HTMLCanvasElement>('view');
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: opt.gfx > 0, powerPreference: 'high-performance' }); }
catch (e) { $('play').textContent = 'SEM SUPORTE A WEBGL 2'; $('sub').textContent = 'Ative a aceleração de hardware nas configurações do navegador e recarregue a página.'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.45; renderer.autoClear = false; renderer.info.autoReset = false;
const FOV = 70, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 420); cam.rotation.order = 'YXZ';
scene.background = new THREE.Color(0x07060f); scene.fog = new THREE.FogExp2(FOG, 0.0135);
scene.add(new THREE.HemisphereLight(0xb4c0e4, 0x584452, 2.7)); const moon = new THREE.DirectionalLight(0xc4d4f0, 1.6); moon.position.set(-4, 8, -4); scene.add(moon);

// Ambiente de neon para os reflexos metálicos
const envScene = new THREE.Scene(); envScene.background = new THREE.Color(0x0c0b18);
for (const [x, y, z, w, h, c, k] of [[-6, 2, 0, 5, 1.2, 0x60d8ff, 6], [6, 2, 1, 5, 1.2, 0xff4a9a, 5], [0, 7, 0, 5, 5, 0x9fb4ff, 3], [0, 1.5, -7, 7, 0.8, 0xffd0a0, 3], [1, 3, 7, 4, 2, 0x9a4dff, 5]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); }
const pm = new THREE.PMREMGenerator(renderer), envMap = pm.fromScene(envScene, 0.03).texture;
const mats: Mats = { solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2, envMap, envMapIntensity: 0.9 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, envMap, envMapIntensity: 1 }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }) };

const v = { land: 0, eye: 1.66, roll: 0 };

const sound = new Sound(); sound.volume = opt.vol;
const fx = new Effects(); scene.add(fx.root); const flashMap = (fx.root.children[1] as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>).material.map;
// Arma e braços em primeira pessoa, em cena separada para nunca atravessar paredes
const vm = new ViewModel(envMap, mats.glow, flashMap);
const blobMat = new THREE.MeshBasicMaterial({ map: flashMap, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });

let level: Level, match: Match | null = null, hud: Hud | null = null, models: CharacterModel[] = [];
let state: 'menu' | 'play' | 'pause' | 'end' = 'menu';
let yaw = 0, pitch = 0, slotReq = -1, lastSlot = 1, acc = 0, killerId = -1, prev: V3[] = [], lastCount = 0;
/** Apertos de pulo ainda não entregues à simulação: um toque mais curto que um quadro não se perde. */
let hops = 0;
const keys = new Set<string>(), mouse = { l: false }, aimInput = new AimInput(store.get('aim', 'hold') === 'toggle' ? 'toggle' : 'hold');

// ---------- Qualidade ----------
let scale = 1;
const quality = () => { scale = 1; before = warm = 0; settled = false; resize(); };
function resize() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, [0.8, 1, 1.5][opt.gfx]) * scale); renderer.setSize(w, h, false);
  for (const c of [cam, vm.cam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
}
addEventListener('resize', resize);
let fT = 0, fN = 0, warm = 0, before = 0, settled = false;
/** Reduz a resolução interna se a placa de vídeo não acompanhar; desfaz se isso não ajudar. */
function adapt(dt: number) {
  if (settled || dt > 0.2 || (warm += dt) < 2) return;
  fT += dt; if (++fN < 60) return;
  const avg = fT / fN; fT = fN = 0;
  if (before && avg > before * 0.93) { scale = Math.min(1, scale / 0.8); settled = true; resize(); return; }
  before = 0;
  if (avg > 1 / 50 && scale > 0.55) { before = avg; scale *= 0.8; warm = 1.5; resize(); }
}

// ---------- Eventos da simulação ----------
const pv = new THREE.Vector3();
function muzzleOf(p: Player): V3 {
  const f = dirFrom(p.yaw, p.pitch), e = eyeOf(p), r = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
  if (p.id === 0 && !AUTO) return { x: e.x + f.x * 0.9 + r.x * 0.13, y: e.y + f.y * 0.9 - 0.1, z: e.z + f.z * 0.9 + r.z * 0.13 };
  return { x: e.x + f.x * 0.95 + r.x * 0.1, y: e.y + f.y * 0.95 - 0.16, z: e.z + f.z * 0.95 + r.z * 0.1 };
}
/** Quantas paredes (0 a 2) separam o ouvinte de quem atirou. */
function wallsBetween(listener: Player, shooter: Player): number {
  const a = listener.alive ? eyeOf(listener) : cam.position, b = eyeOf(shooter), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz) || 1e-6;
  return Math.min(2, raycastAll(match!.world.map.boxes, a, { x: dx / len, y: dy / len, z: dz / len }, len).length);
}
const timers: { t: number; f: () => void }[] = [];
const later = (t: number, f: () => void) => timers.push({ t, f });
/** Joga uma cápsula para a direita do atirador. */
function eject(p: Player) {
  const e = eyeOf(p), f = dirFrom(p.yaw, 0), r = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) }, j = () => Math.random() - 0.5;
  fx.shell({ x: e.x + f.x * 0.55 + r.x * 0.14, y: e.y - 0.13, z: e.z + f.z * 0.55 + r.z * 0.14 }, { x: r.x * 2.2 + j(), y: 1.8 + Math.random(), z: r.z * 2.2 - f.z * 0.3 + j() });
}
function handle(ev: GameEvent[]) {
  const w = match!.world, me = w.players[0];
  for (const e of ev) switch (e.type) {
    case 'shot': {
      const p = w.players[e.id], mine = e.id === 0; const at = mine ? null : p.pos; sound.shot(e.weapon, at, mine ? 0 : wallsBetween(me, p));
      if (e.weapon === 'sniper') { if (!mine) sound.foley('bolt', at, 0.4); sound.foley('shell', at, 0.75); } else if (e.weapon === 'shotgun') sound.foley('pump', at, 0.3);
      if (p.team) hud!.spot(p.id);
      if (mine) vm.shot(e.weapon);
      models[e.id]?.trigger(e.weapon === 'knife' ? 'knife' : 'shot', e.weapon === 'knife' ? KNIFE_SWING_SECONDS : 0.5);
      if (e.weapon === 'knife') { for (const h of e.hits) if (h.n) { fx.sparks(h.to, h.n, 0xffd9a0, 6, 2); } break; }
      if (e.weapon === 'rifle' || e.weapon === 'smg' || e.weapon === 'pistol') eject(p); else if (e.weapon === 'sniper') later(0.45, () => eject(p)); else if (e.weapon === 'shotgun') later(0.35, () => eject(p));
      const m = muzzleOf(p); if (!mine) fx.flash(m, e.weapon === 'sniper' || e.weapon === 'shotgun' ? 0.95 : 0.6);
      // Traçador: até a entrada da parede e, do outro lado, da saída até o fim
      let seg = m;
      e.hits.forEach((h, i) => {
        if (h.exit) { seg = h.to; fx.sparks(h.to, h.n!, 0xffc070, 4); fx.decal(h.to, h.n!); return; }
        if (e.weapon !== 'shotgun' || Math.random() < 0.5) fx.tracer(seg, h.to, p.team ? 0xff7a5a : 0x9fe8ff, e.weapon === 'sniper' ? 2.4 : 1);
        if (!e.hits[i + 1]?.exit) seg = m;
        if (h.body) fx.sparks(h.to, { x: 0, y: 0.4, z: 0 }, 0xff2a3c, e.weapon === 'shotgun' ? 4 : 9, 2.6); else if (h.n) { fx.sparks(h.to, h.n, 0xffc070, e.weapon === 'shotgun' ? 3 : 7); fx.decal(h.to, h.n); }
      });
      break;
    }
    case 'hit':
      if (e.by === 0) { hud!.mark(w.players[e.to].hp <= 0, e.part === 'head', e.through); sound.hit(e.part === 'head'); }
      if (e.to === 0) { hud!.damage(w.players[e.by].pos.x, w.players[e.by].pos.z, e.damage); sound.hurt(); }
      break;
    case 'kill': {
      const a = w.players[e.by], b = w.players[e.to]; hud!.kill(a, b, e.weapon, e.head);
      if (e.by === 0) { hud!.note(`${e.head ? 'TIRO NA CABEÇA' : 'ABATEU'} · ${b.name}`, '#ffb35a'); sound.kill(); }
      if (e.to === 0) {
        killerId = e.by; mouse.l = false; aimInput.release(); aimInput.reset(); lastCount = 9;
        $('killer').innerHTML = `Abatido por <span class="b">${a.name}</span> com ${WEAPONS[e.weapon].name}${e.head ? ', na cabeça' : ''} · ${Math.round(Math.hypot(a.pos.x - me.pos.x, a.pos.z - me.pos.z))} m`;
        markCard($('dcards'), me.nextCls);
      }
      break;
    }
    case 'spawn': prev[e.id] = { ...w.players[e.id].pos }; if (e.id === 0) { aimInput.reset(); yaw = me.yaw; pitch = 0; lastSlot = 1; v.eye = me.height - 0.14; v.roll = 0; sound.beep(true); } break;
    case 'reload': if (!e.id) aimInput.reset(); models[e.id]?.trigger('reload', w.players[e.id].reloadDur); /* os sons da sua recarga saem da animação */ if (e.id) sound.reload(w.players[e.id].pos, w.players[e.id].reloadDur, w.weaponId(w.players[e.id]), w.players[e.id].reloadN); break;
    case 'step': sound.step(e.id ? w.players[e.id].pos : null, e.mat); break;
    case 'land': sound.land(e.id ? w.players[e.id].pos : null); if (!e.id) v.land = vm.land = 1; break;
    case 'switch': case 'dry': if (!e.id) { sound.click(); if (e.type === 'switch') aimInput.reset(); } break;
    case 'end': finish(); break;
  }
}

// ---------- Entrada ----------
const locked = () => document.pointerLockElement === canvas;
async function lock() { try { await (canvas.requestPointerLock as (o?: object) => Promise<void> | void).call(canvas, { unadjustedMovement: true }); } catch { try { await canvas.requestPointerLock(); } catch { if (state === 'play' && !AUTO) hud?.note('Clique na tela para controlar a mira'); } } }
canvas.addEventListener('mousedown', () => { if (state === 'play' && !locked() && !AUTO) void lock(); });
document.addEventListener('pointerlockchange', () => { if (!locked() && state === 'play' && !AUTO) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
addEventListener('blur', () => { keys.clear(); mouse.l = false; aimInput.release(); });
document.addEventListener('mousemove', (e) => {
  if (!locked() || state !== 'play' || !match?.world.players[0].alive || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;
  const me = match.world.players[0], k = 0.0019 * opt.sens / (me.aiming ? match.world.weapon(me).zoom : 1);
  yaw -= e.movementX * k; pitch = clamp(pitch - e.movementY * k, -1.5, 1.5); vm.sway(e.movementX, e.movementY);
});
document.addEventListener('mousedown', (e) => { if (!locked()) return; if (e.button === 0) mouse.l = true; if (e.button === 2) aimInput.press(match!.world.weaponId(match!.world.players[0])); });
document.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) aimInput.release(); });
document.addEventListener('contextmenu', (e) => { if (state === 'play') e.preventDefault(); });
const nextClass = (id: ClassId) => { opt.cls = id; store.set('cls', id); if (match) { const me = match.world.players[0]; if (me.nextCls !== id) sound.click(); me.nextCls = id; } markCard($('mcards'), id); markCard($('dcards'), id); };
const cycle = (d: number) => { const i = CLASSES.findIndex((c) => c.id === opt.cls); nextClass(CLASSES[(i + d + 4) % 4].id); };
addEventListener('wheel', (e) => { if (state !== 'play' || !match || !e.deltaY) return; const me = match.world.players[0], d = Math.sign(e.deltaY); if (!me.alive) cycle(d); else if (opt.wheelJump) hops = Math.min(3, hops + 1); else { lastSlot = me.slot; slotReq = (me.slot + d + 3) % 3; } }, { passive: true });
addEventListener('keydown', (e) => {
  if (state !== 'play' || !match) return;
  if (['Tab', 'Space', 'KeyQ', 'Quote', 'Slash', 'AltLeft'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') { pause(); return; }
  keys.add(e.code); if (e.repeat) return;
  const me = match.world.players[0], n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
  if (n) { if (!me.alive) nextClass(CLASSES[+n[1] - 1].id); else if (+n[1] < 4 && +n[1] - 1 !== me.slot) { lastSlot = me.slot; slotReq = +n[1] - 1; } }
  if (e.code === 'Space') hops = 1;
  if (e.code === 'KeyF' && me.alive) vm.inspect();
  if (e.code === 'KeyQ' && me.alive) { const s = lastSlot; lastSlot = me.slot; slotReq = s; }
});
addEventListener('keyup', (e) => keys.delete(e.code));
function command(): Command {
  const c = idleCommand(yaw, pitch), k = (a: string) => (keys.has(a) ? 1 : 0);
  c.forward = (k('KeyW') | k('ArrowUp')) - (k('KeyS') | k('ArrowDown')); c.right = (k('KeyD') | k('ArrowRight')) - (k('KeyA') | k('ArrowLeft'));
  c.jump = !!k('Space'); c.crouch = !!k('KeyC'); c.walk = !!k('ShiftLeft'); c.reload = !!k('KeyR'); c.fire = mouse.l; c.aim = aimInput.want(match!.world.weaponId(match!.world.players[0])); c.slot = slotReq; slotReq = -1; c.hop = hops > 0; hops = Math.max(0, hops - 1); return c;
}

// ---------- Fluxo ----------
function start() {
  timers.length = 0;
  match = new Match(opt.cls, (Date.now() ^ (Math.random() * 1e9)) >>> 0, AUTO, opt.diff); hud = new Hud(match.world); if (import.meta.env.DEV) Object.assign(window, { __match: match });
  for (const m of models) scene.remove(m.root, m.blob);
  models = match.world.players.map((p) => { const m = new CharacterModel(p.team, mats, blobMat); scene.add(m.root, m.blob); return m; });
  prev = match.world.players.map((p) => ({ ...p.pos })); yaw = match.world.players[0].yaw; pitch = 0; acc = 0; v.eye = 1.66; slotReq = -1; hops = 0; resume();
}
function resume() { state = 'play'; $('menu').hidden = true; $('hud').hidden = false; $('result').hidden = true; sound.start(); keys.clear(); if (!AUTO) void lock(); (document.activeElement as HTMLElement | null)?.blur(); }
function showMenu(label: string, sub: string) { $('menu').hidden = false; $('play').textContent = label; $('sub').textContent = sub; $('quit').hidden = state !== 'pause'; $('keys').hidden = state === 'end'; $<HTMLFieldSetElement>('diff').disabled = state === 'pause'; showDiff(); keys.clear(); mouse.l = false; aimInput.release(); }
function showDiff() { $('diffnote').textContent = state === 'pause' ? 'Só dá para mudar entre partidas.' : DIFF_NOTE[opt.diff]; }
function pause() { state = 'pause'; sound.suspend(); showMenu('CONTINUAR', 'PARTIDA PAUSADA · a classe escolhida vale no próximo respawn'); }
function finish() {
  state = 'end'; document.exitPointerLock?.(); $('hud').hidden = true; const w = match!.world, r = w.mode.winner(w.score);
  $('result').hidden = false; $('result').innerHTML = `<h2 class="${r === 0 ? 'a' : r === 1 ? 'b' : ''}">${r === null ? 'EMPATE' : r === 0 ? 'VITÓRIA' : 'DERROTA'} ${w.score[0]} x ${w.score[1]}</h2><div><table>${boardHTML(w, [0])}</table><table>${boardHTML(w, [1])}</table></div>`;
  showMenu('JOGAR DE NOVO', 'FIM DE PARTIDA');
}
$('play').addEventListener('click', () => (state === 'pause' ? resume() : start()));
$('quit').addEventListener('click', () => { if (match) finish(); });
for (const [id, k, f] of [['sens', 'sens', (n: number) => n.toFixed(2)], ['vol', 'vol', (n: number) => `${Math.round(n * 100)}%`]] as const) {
  const i = $<HTMLInputElement>(id), show = () => ((i.nextElementSibling as HTMLOutputElement).value = f(opt[k])); i.value = String(opt[k]); show();
  i.addEventListener('input', () => { opt[k] = +i.value; store.set(k, i.value); sound.volume = opt.vol; show(); });
}
for (const r of document.querySelectorAll<HTMLInputElement>('#diff input')) {
  r.checked = r.value === opt.diff;
  r.addEventListener('change', () => { opt.diff = r.value as Difficulty; store.set('diff', r.value); showDiff(); });
}
showDiff();
const aimBtn = $<HTMLButtonElement>('aimmode');
const showAim = () => { aimBtn.textContent = aimInput.mode === 'toggle' ? 'Alternar' : 'Segurar'; aimBtn.setAttribute('aria-pressed', String(aimInput.mode === 'toggle')); };
showAim(); aimBtn.addEventListener('click', () => { aimInput.mode = aimInput.mode === 'toggle' ? 'hold' : 'toggle'; aimInput.release(); aimInput.reset(); store.set('aim', aimInput.mode); showAim(); });
for (const [id, k] of [['wheeljump', 'wheelJump'], ['speedo', 'speedo']] as const) {
  const b = $<HTMLButtonElement>(id), show = () => { b.textContent = opt[k] ? 'Sim' : 'Não'; b.setAttribute('aria-pressed', String(opt[k])); };
  show(); b.addEventListener('click', () => { opt[k] = !opt[k]; store.set(id, opt[k] ? '1' : '0'); show(); });
}
const gfx = $<HTMLSelectElement>('gfx'); gfx.value = String(opt.gfx); gfx.addEventListener('change', () => { opt.gfx = +gfx.value; store.set('gfx', gfx.value); quality(); });

// ---------- Desenho ----------
function drawView(dt: number, t: number, me: Player) {
  const w = match!.world; v.land *= Math.exp(-8 * dt);
  vm.update(dt, { id: w.weaponId(me), speed: Math.hypot(me.vel.x, me.vel.z), grounded: me.grounded, aiming: me.aiming, switchT: me.switchT, reloadT: me.reloadT, reloadDur: me.reloadDur, reloadN: me.reloadN, cycle: w.cycleProgress(me), t });
}
vm.onCue = (k) => sound.foley(k, null);
const project = (p: Player): [number, number] | null => {
  const me = match!.world.players[0]; pv.set(p.pos.x, p.pos.y + p.height + 0.28, p.pos.z); if (pv.distanceTo(cam.position) > 45 || !clearLine(match!.world.map.boxes, me.alive ? eyeOf(me) : cam.position, pv)) return null;
  pv.project(cam); return pv.z > 1 || Math.abs(pv.x) > 1.05 ? null : [(pv.x * 0.5 + 0.5) * innerWidth, (-pv.y * 0.5 + 0.5) * innerHeight];
};
let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(raw, 0.1), t = now / 1000; last = now; let scoped = false, drawGun = false;
  if (state === 'play' && match) {
    adapt(raw); acc += dt;
    while (acc >= TICK && state === 'play') {
      match.world.players.forEach((p, i) => { const q = prev[i]; q.x = p.pos.x; q.y = p.pos.y; q.z = p.pos.z; });
      handle(match.tick(AUTO ? null : command())); acc -= TICK;
    }
  }
  if (match && state !== 'menu') {
    const w = match.world, me = w.players[0], al = clamp(acc / TICK, 0, 1), live = state === 'play'; if (AUTO && me.alive) { yaw = me.yaw; pitch = me.pitch; }
    const ip = (i: number) => { const p = w.players[i].pos, q = prev[i]; return { x: lerp(q.x, p.x, al), y: lerp(q.y, p.y, al), z: lerp(q.z, p.z, al) }; };
    const def = w.weapon(me), m = ip(0); let zoom = 1;
    if (me.alive) {
      // Suaviza degraus e agachamento
      const target = m.y + me.height - 0.14; v.eye = me.grounded ? v.eye + (me.height - 0.14 - v.eye) * (1 - Math.exp(-22 * dt)) : me.height - 0.14;
      camY += (target - camY) * (1 - Math.exp(-(me.grounded ? 24 : 60) * dt)); if (Math.abs(target - camY) > 0.7) camY = target;
      cam.position.set(m.x, camY - v.land * 0.05, m.z); cam.rotation.set(clamp(pitch + me.recoilP, -1.55, 1.55), yaw + me.recoilY, 0);
      zoom = lerp(1, def.zoom, vm.aim); scoped = def.id === 'sniper' && me.slot === 0 && vm.aim > 0.8; drawGun = !scoped;
    } else {
      const k = w.players[killerId], g = 1 - Math.exp(-5 * dt); camY += (me.pos.y + 0.45 - camY) * g; v.roll += (0.28 - v.roll) * g; cam.position.set(me.pos.x, camY, me.pos.z);
      if (k?.alive && live) { const d = Math.atan2(-(k.pos.x - me.pos.x), -(k.pos.z - me.pos.z)); yaw += Math.atan2(Math.sin(d - yaw), Math.cos(d - yaw)) * g; pitch += (0.08 - pitch) * g; }
      cam.rotation.set(pitch, yaw, v.roll);
    }
    const f = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) / zoom)); if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); sound.listener(cam.position, yaw);
    w.players.forEach((p, i) => {
      const q = ip(i); models[i].update(live ? dt : 0, { ...q, yaw: p.yaw, pitch: p.pitch, height: p.height, vx: p.vel.x, vz: p.vel.z, grounded: p.grounded, alive: p.alive, weapon: w.weaponId(p), floor: p.grounded || !p.alive ? floorBelow(w.map.boxes, q.x, q.z, q.y + 0.1, 0.1) : floorBelow(w.map.boxes, q.x, q.z, q.y + 0.05, 0.1) });
      if (i === 0) models[0].root.visible = models[0].blob.visible = false;
    });
    drawView(live ? dt : 0, t, me); if (live) { fx.update(dt); for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].f(); }
    $('death').hidden = me.alive; if (!me.alive) { const c = Math.max(1, Math.ceil(me.respawnT)); hud!.set('count', String(c)); if (c !== lastCount) { lastCount = c; sound.beep(); } }
    const px = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    hud!.update(live ? dt : 0, yaw, { gap: 3 + Math.min(90, Math.tan(w.currentSpread(me)) * px), scoped, aiming: vm.aim > 0.35 || me.aiming, speedo: opt.speedo, showBoard: keys.has('Tab'), project });
  } else { const a = t * 0.045; cam.position.set(Math.sin(a) * 13, 4.6 + Math.sin(t * 0.13) * 0.5, -2 + Math.cos(a) * 3); cam.rotation.set(-0.06, a * 1.7 + 1.1, 0); if (cam.fov !== FOV) { cam.fov = FOV; cam.updateProjectionMatrix(); } }
  if (!level) return;
  level.update(t); renderer.info.reset(); renderer.clear(); renderer.render(scene, cam);
  if (drawGun && state !== 'end') { renderer.clearDepth(); renderer.render(vm.scene, vm.cam); }
}
let camY = 1.66;

/** Fotografa os modelos das armas para os cartões de classe. */
function portraits(): Record<string, string> {
  const s = new THREE.Scene(), g = new THREE.Group(); s.add(new THREE.HemisphereLight(0xdfe8ff, 0x905070, 4.5), g); const l = new THREE.DirectionalLight(0xffffff, 4); l.position.set(3, 4, 2); s.add(l);
  renderer.setPixelRatio(1); renderer.setSize(420, 130, false); renderer.setClearColor(0, 0); const out: Record<string, string> = {}, det = detailMaterial(envMap);
  for (const c of CLASSES) {
    const m = viewGun(c.primary); g.clear(); g.add(new THREE.Mesh(m.body, det), new THREE.Mesh(m.glow, mats.glow)); if (m.bolt) g.add(new THREE.Mesh(m.bolt, det)); if (m.prop && c.primary !== 'shotgun') g.add(new THREE.Mesh(m.prop, det));
    const b = new THREE.Box3().setFromObject(g), z = (b.min.z + b.max.z) / 2, y = (b.min.y + b.max.y) / 2, h = Math.max((b.max.y - b.min.y) / 2, (b.max.z - b.min.z) / 2 / (420 / 130)) * 1.08, o = new THREE.OrthographicCamera(-h * (420 / 130), h * (420 / 130), h, -h, 0.1, 10);
    o.position.set(3, y, z); o.lookAt(0, y, z); renderer.clear(); renderer.render(s, o); out[c.primary] = canvas.toDataURL();
  }
  return out;
}
async function boot() {
  const imgs = portraits(); for (const id of ['mcards', 'dcards']) { cards($(id), imgs, nextClass); markCard($(id), opt.cls); }
  resize(); requestAnimationFrame(frame);
  const photos = await photoTextures((await loadManifest()).tex);
  level = await buildLevel(buildMap(), envMap, (p) => ($('play').textContent = `CARREGANDO ${Math.round(p * 100)}%`), photos); scene.add(level.root); quality();
  if (import.meta.env.DEV) Object.assign(window, { __dbg: { renderer, scene, cam, vm, level, v, fx } });
  $<HTMLButtonElement>('play').disabled = false; $('play').textContent = 'JOGAR'; if (AUTO) start();
}
void boot();
