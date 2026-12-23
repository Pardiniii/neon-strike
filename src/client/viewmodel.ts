import * as THREE from 'three';
import { clamp, lerp } from '../sim/math';
import { RUN_SPEED, type WeaponId } from '../sim/weapons';
import { Arm, basis } from './arms';
import { SIGHT, viewGun, type ViewGun } from './guns';
import { clipFor, HOLD, sample, SHAPES, type Clip, type CueKey, type HandKey } from './viewanim';

/** Um material só para mãos e armas: rugosidade, metal e grão vêm de cada vértice, então cada malha é uma chamada de desenho. */
export function detailMaterial(envMap: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, envMap, envMapIntensity: 0.8 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRm; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm; vObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRm; varying vec3 vObj;
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat wear = n3(vObj*140.), fine = n3(vObj*950.); diffuseColor.rgb *= 1. + (wear-.5)*.16 + (fine-.5)*.2*vRm.z;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRm.x + (wear-.5)*.2 + (fine-.5)*.1, .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hx = dFdx(fine), hy = dFdy(fine), k = vRm.z*.00016; vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); normal = normalize(abs(det)*normal - sign(det)*k*(hx*r1 + hy*r2)); }`);
  };
  return m;
}

export interface ViewState { id: WeaponId; speed: number; grounded: boolean; aiming: boolean; switchT: number; reloadT: number; reloadDur: number; reloadN: number; cycle: number; t: number }
/** Posição de repouso da arma diante da câmera. */
const HIP: Record<WeaponId, [number, number, number]> = { rifle: [0.13, -0.15, -0.37], smg: [0.13, -0.142, -0.4], sniper: [0.135, -0.155, -0.36], shotgun: [0.13, -0.142, -0.37], pistol: [0.1, -0.118, -0.46], knife: [0, 0, 0] };
const KICK: Record<WeaponId, number> = { rifle: 0.55, smg: 0.4, sniper: 1.4, shotgun: 1.3, pistol: 0.8, knife: 0 };

export class ViewModel {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(52, 1, 0.01, 10); aim = 0; land = 0; swayX = 0; swayY = 0;
  onCue: (key: CueKey) => void = () => {};
  private gun = new THREE.Group(); private body: THREE.Mesh; private glow: THREE.Mesh; private prop: THREE.Mesh; private bolt: THREE.Mesh; private knife: THREE.Mesh; private flash: THREE.Sprite;
  private R: Arm; private L: Arm; private id: WeaponId | null = null; private g!: ViewGun; private kick = 0; private flashT = 0; private bob = 0; private shotT = 9; private side = false;
  private act: Clip | null = null; private actT = 0; private lastT = -1; private lastClip: Clip | null = null; private wasSwitch = 0;
  constructor(envMap: THREE.Texture, glowMat: THREE.Material, flashMap: THREE.Texture | null) {
    const mat = detailMaterial(envMap), M = (m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), m); o.frustumCulled = false; return o; };
    this.scene.add(new THREE.HemisphereLight(0xd6d8de, 0x4a4340, 1.8)); const key = new THREE.DirectionalLight(0xfff2e2, 2.6); key.position.set(-2, 4, 2.4); const rim = new THREE.DirectionalLight(0xff8ab8, 0.45); rim.position.set(4, 0.6, -2); this.scene.add(key, rim);
    this.body = M(mat); this.glow = M(glowMat); this.prop = M(mat); this.bolt = M(mat); this.knife = M(mat); this.gun.add(this.body, this.glow, this.prop, this.bolt);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffc27a, map: flashMap })); this.gun.add(this.flash);
    this.R = new Arm(1, mat); this.L = new Arm(-1, mat); this.R.hand.add(this.knife); this.scene.add(this.gun, this.R.root, this.L.root); this.gun.rotation.order = 'YXZ';
  }
  get inspecting() { return this.act === clipFor('inspect', 'knife'); }
  private play(c: Clip | null) { this.act = c; this.actT = 0; }
  shot(id: WeaponId) { this.kick = Math.min(1.5, this.kick + KICK[id]); this.shotT = 0; if (id === 'knife') { this.side = !this.side; this.play(clipFor(this.side ? 'slashA' : 'slashB', 'knife')); } else this.flashT = 0.04; }
  inspect() { if (this.id === 'knife' && !this.act) this.play(clipFor('inspect', 'knife')); }
  sway(dx: number, dy: number) { this.swayX = clamp(this.swayX - dx * 0.0006, -0.05, 0.05); this.swayY = clamp(this.swayY + dy * 0.0006, -0.05, 0.05); }

  update(dt: number, s: ViewState) {
    const id = s.id, knife = id === 'knife';
    if (id !== this.id || (knife && s.switchT > this.wasSwitch + 0.01)) {
      this.id = id; const g = (this.g = viewGun(id)); this.gun.visible = !knife; this.knife.visible = knife; this.play(knife ? clipFor('draw', 'knife') : null); this.kick = 0;
      if (knife) this.knife.geometry = g.body; else { this.body.geometry = g.body; this.glow.geometry = g.glow; if (g.prop) this.prop.geometry = g.prop; if (g.bolt) this.bolt.geometry = g.bolt; this.flash.position.set(0, id === 'sniper' ? 0.066 : 0.045, -g.muzzle - 0.04); }
    }
    this.wasSwitch = s.switchT;
    const damp = (r: number) => Math.exp(-r * dt), run = s.grounded ? clamp(s.speed / RUN_SPEED, 0, 1) : 0;
    this.bob += dt * (2 + s.speed * 1.55); this.kick *= damp(id === 'sniper' || id === 'shotgun' ? 8 : 15); this.swayX *= damp(9); this.swayY *= damp(9); this.land *= damp(8); this.aim += ((s.aiming ? 1 : 0) - this.aim) * (1 - damp(15)); this.flashT -= dt; this.shotT += dt;

    // Qual coreografia está tocando e em que instante
    let clip: Clip | null = null, t = 0;
    if (s.reloadT > 0 && !knife) { clip = clipFor('reload', id, s.reloadN); t = clamp(1 - s.reloadT / s.reloadDur, 0, 1) * clip.dur; }
    else if (id === 'sniper' && s.cycle < 1) { clip = clipFor('cycle', id); t = s.cycle * clip.dur; }
    else if (this.act) { this.actT += dt; if (this.actT < this.act.dur) { clip = this.act; t = this.actT; } else this.act = null; }
    if (clip !== this.lastClip || t < this.lastT) this.lastT = -1;
    if (clip) for (const [ct, key] of clip.cues) if (ct > this.lastT && ct <= t) this.onCue(key);
    this.lastClip = clip; this.lastT = clip ? t : -1;

    const a = this.aim, free = 1 - a * 0.85, b = run * free, H = HIP[id], G = this.gun, two = id !== 'pistol' && !knife;
    G.position.set(lerp(H[0], 0, a) + Math.sin(this.bob) * 0.009 * b + this.swayX, lerp(H[1], -SIGHT[id], a) - Math.abs(Math.cos(this.bob)) * 0.011 * b + Math.sin(s.t * 1.4) * 0.0016 * free + this.swayY - this.land * 0.03, lerp(H[2], two ? -0.4 : -0.5, a) + this.kick * 0.045);
    G.rotation.set(this.kick * 0.055 - this.swayY * 0.8, this.swayX * 1.4 + (knife ? 0 : lerp(0.035, 0, a)), Math.sin(this.bob) * 0.018 * b + this.swayX * 1.2);
    if (s.switchT > 0 && !knife) { const k = (s.switchT / 0.45) ** 2; G.position.y -= k * 0.24; G.rotation.x -= k * 0.65; G.rotation.z += k * 0.35; }
    if (clip) { const p = sample(clip.gun, t); G.position.x += p[0]; G.position.y += p[1]; G.position.z += p[2]; G.rotation.x += p[3]; G.rotation.y += p[4]; G.rotation.z += p[5]; }

    // Ferrolho e peça na mão
    const bt = clip ? sample(clip.bolt, t) : [0, 0]; let back = bt[0];
    if (!s.reloadT) { if (id === 'rifle' || id === 'smg' || id === 'pistol') back = Math.max(back, Math.exp(-this.shotT * 28) * 0.95); else if (id === 'shotgun') back = Math.max(back, Math.sin(Math.PI * clamp((this.shotT - 0.18) / 0.38, 0, 1))); }
    if (id === 'shotgun' && !s.reloadT && back > 0) { G.rotation.x += back * 0.05; G.rotation.z += back * 0.07; }
    const lift = bt[1] * this.g.lift, ay = this.g.axis; this.bolt.rotation.z = lift; this.bolt.position.set(Math.sin(lift) * ay, ay - Math.cos(lift) * ay, back * this.g.travel);
    const pp = clip ? sample(clip.prop, t) : [0, 0, 0, 0, 0, 0, id === 'shotgun' ? 0 : 1];
    if (knife) { this.knife.position.set(-0.0295, -0.03, -0.1); this.knife.rotation.set(0, pp[4], 0); }
    else { const [px, py, pz] = this.g.pivot; e.set(pp[3], pp[4], pp[5]); this.prop.quaternion.setFromEuler(e); v.set(-px, -py, -pz).applyQuaternion(this.prop.quaternion); this.prop.position.set(px + v.x + pp[0], py + v.y + pp[1], pz + v.z + pp[2]); this.prop.visible = pp[6] > 0.5; }
    this.flash.visible = this.flashT > 0; this.flash.scale.setScalar((id === 'sniper' || id === 'shotgun' ? 0.5 : 0.26) * (0.8 + Math.random() * 0.5)); this.flash.material.rotation = Math.random() * 6;
    G.updateMatrixWorld(true);
    this.hold(this.R, clip?.R ?? rest(id, 'R'), t); this.hold(this.L, clip?.L ?? rest(id, 'L'), t);
  }
  private frame(k: HandKey, p: THREE.Vector3, q: THREE.Quaternion) {
    basis(f.set(...k.f), d.set(...k.d), q); p.set(...k.p); if (k.s === 'cam') return;
    const o = k.s === 'gun' ? this.gun : k.s === 'prop' ? this.prop : this.bolt; p.applyMatrix4(o.matrixWorld); q.premultiply(o.getWorldQuaternion(qw));
  }
  private hold(arm: Arm, keys: HandKey[], t: number) {
    let i = 0; while (i < keys.length - 1 && keys[i + 1].t <= t) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]; this.frame(a, pa, qa); if (a === b) { arm.poseQ(pa, qa, SHAPES[a.h]); return; }
    this.frame(b, pb, qb); let u = clamp((t - a.t) / (b.t - a.t), 0, 1); u = u * u * (3 - 2 * u); pa.lerp(pb, u); qa.slerp(qb, u);
    // Num trajeto, os dedos abrem antes de a mão sair, fecham só na chegada, e a palma recua para não cortar a arma
    const r = clamp((t - a.t) / (b.t - a.t), 0, 1), loose = b.a ? Math.min(1, Math.sin(Math.PI * r) * 2.6) : 0;
    if (b.a) { const w = 4 * u * (1 - u); pa.x += b.a[0] * w; pa.y += b.a[1] * w; pa.z += b.a[2] * w; pa.addScaledVector(f.set(0, 1, 0).applyQuaternion(qa), 0.045 * w); }
    const O = SHAPES.open, A = SHAPES[a.h], B = SHAPES[b.h]; for (let j = 0; j < 17; j++) { const x = A[j] + (B[j] - A[j]) * u; mixd[j] = x + (O[j] - x) * loose; } arm.poseQ(pa, qa, mixd);
  }
}
const rests = new Map<string, HandKey[]>();
const rest = (id: WeaponId, s: 'R' | 'L') => { const k = id + s; let r = rests.get(k); if (!r) rests.set(k, (r = [{ t: 0, ...HOLD[id][s] }])); return r; };
const e = new THREE.Euler(), v = new THREE.Vector3(), f = new THREE.Vector3(), d = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qw = new THREE.Quaternion(), mixd = new Float32Array(17);
