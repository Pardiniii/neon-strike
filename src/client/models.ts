import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { WeaponId } from '../sim/weapons';
import { knifePose, reloadPose, shotKick, type Pose } from './anim';

type P3 = [number, number, number];
/** Junta várias peças coloridas em uma malha só (menos chamadas de desenho). */
class Parts {
  private g: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, hex: number, k = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.g.push(g); return this;
  }
  box(s: P3, p: P3, hex: number, r = 0.006, rot: P3 = [0, 0, 0], k = 1) {
    const g = r ? new RoundedBoxGeometry(...s, 1, Math.min(r, Math.min(...s) / 2.1)) : new THREE.BoxGeometry(...s);
    return this.add(g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...p), hex, k);
  }
  /** Cilindro ao longo do cano (eixo Z). */
  tube(r: number, len: number, p: P3, hex: number, seg = 12, r2 = r) { return this.add(new THREE.CylinderGeometry(r, r2, len, seg).rotateX(-Math.PI / 2).translate(...p), hex); }
  /** Membro arredondado entre dois pontos. */
  limb(a: P3, b: P3, r: number, hex: number) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const g = new THREE.CapsuleGeometry(r, l, 3, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return this.add(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), hex);
  }
  merge() { return mergeGeometries(this.g); }
  get empty() { return !this.g.length; }
}

const GUN = 0x23262d, DARK = 0x111318, STEEL = 0x6b717c, TAN = 0x45433c, CY = 0x18e0ff, PK = 0xff2a8a, AM = 0xff9a30, GR = 0x3dffa0;
export interface GunModel { body: THREE.BufferGeometry; glow: THREE.BufferGeometry; muzzle: number; mag?: THREE.BufferGeometry;
  /** Peça que se move ao atirar/recarregar (ferrolho, ferrolho da pistola, bomba) e quanto recua, em metros. */
  bolt?: THREE.BufferGeometry; boltTravel: number }

function gun(id: WeaponId): GunModel {
  const b = new Parts(), g = new Parts(), m = new Parts(), k = new Parts();
  let travel = 0;
  const grip = (z = 0.02) => b.box([0.034, 0.11, 0.048], [0, -0.06, z], DARK, 0.012, [0.28, 0, 0]).box([0.012, 0.008, 0.075], [0, -0.042, z - 0.06], DARK, 0.003).box([0.01, 0.03, 0.008], [0, -0.022, z - 0.055], STEEL, 0.003);
  const rail = (z0: number, z1: number, y: number) => { for (let z = z0; z > z1; z -= 0.022) b.box([0.024, 0.008, 0.012], [0, y, z], DARK, 0); };
  let muzzle = 0.7;
  if (id === 'rifle') {
    grip();
    b.box([0.046, 0.072, 0.27], [0, 0.03, -0.09], GUN, 0.01).box([0.04, 0.03, 0.24], [0, 0.075, -0.08], DARK, 0.008).box([0.05, 0.058, 0.25], [0, 0.04, -0.35], TAN, 0.012).box([0.054, 0.012, 0.2], [0, 0.04, -0.35], DARK, 0.003);
    b.tube(0.011, 0.22, [0, 0.045, -0.57], STEEL).tube(0.017, 0.07, [0, 0.045, -0.69], DARK).tube(0.008, 0.2, [0, 0.066, -0.5], DARK);
    b.box([0.03, 0.04, 0.15], [0, 0.035, 0.11], DARK, 0.01).box([0.036, 0.105, 0.09], [0, 0.012, 0.22], TAN, 0.014).box([0.038, 0.11, 0.014], [0, 0.012, 0.268], DARK, 0.004);
    rail(0.02, -0.46, 0.094); b.box([0.056, 0.0035, 0.02], [0, 0.1770, -0.1], DARK, 0.001).box([0.056, 0.006, 0.02], [0, 0.1270, -0.1], DARK, 0.001).box([0.0035, 0.05, 0.02], [0.0280, 0.152, -0.1], DARK, 0.001).box([0.0035, 0.05, 0.02], [-0.0280, 0.152, -0.1], DARK, 0.001).box([0.018, 0.03, 0.03], [0, 0.11, -0.1], DARK, 0.004).box([0.03, 0.006, 0.05], [0.024, 0.045, -0.06], DARK, 0.002);
    b.box([0.028, 0.06, 0.03], [0, -0.018, -0.36], DARK, 0.01);
    k.box([0.012, 0.014, 0.045], [0.032, 0.06, -0.05], STEEL, 0.003).box([0.02, 0.008, 0.012], [0.024, 0.06, -0.03], DARK, 0.002); travel = 0.05;
    b.box([0.003, 0.022, 0.06], [0.0235, 0.05, -0.04], 0x08090c, 0).tube(0.004, 0.006, [0, 0.058, 0.0], STEEL, 6).tube(0.004, 0.006, [0, 0.058, -0.2], STEEL, 6);
    m.box([0.026, 0.1, 0.055], [0, -0.05, -0.12], DARK, 0.006, [0.12, 0, 0]).box([0.026, 0.08, 0.055], [0, -0.128, -0.137], DARK, 0.006, [0.3, 0, 0]);
    g.box([0.002, 0.007, 0.17], [0.027, 0.062, -0.34], CY, 0).box([0.002, 0.007, 0.17], [-0.027, 0.062, -0.34], CY, 0).box([0.0016, 0.0016, 0.001], [0, 0.152, -0.1], PK, 0, [0, 0, 0], 2); muzzle = 0.73;
  } else if (id === 'smg') {
    grip();
    b.box([0.044, 0.075, 0.3], [0, 0.03, -0.1], GUN, 0.014).box([0.036, 0.045, 0.12], [0, 0.03, -0.29], DARK, 0.01).tube(0.018, 0.13, [0, 0.036, -0.4], DARK).box([0.02, 0.018, 0.16], [0, 0.045, 0.12], STEEL, 0.004).box([0.03, 0.09, 0.016], [0, 0.015, 0.205], DARK, 0.004);
    rail(0, -0.24, 0.072); b.box([0.05, 0.0035, 0.02], [0, 0.1440, -0.08], DARK, 0.001).box([0.05, 0.006, 0.02], [0, 0.1000, -0.08], DARK, 0.001).box([0.0035, 0.044, 0.02], [0.0250, 0.122, -0.08], DARK, 0.001).box([0.0035, 0.044, 0.02], [-0.0250, 0.122, -0.08], DARK, 0.001).box([0.016, 0.03, 0.026], [0, 0.085, -0.08], DARK, 0.004).box([0.026, 0.05, 0.026], [0, -0.025, -0.3], DARK, 0.008);
    k.box([0.014, 0.012, 0.05], [0.028, 0.06, -0.02], STEEL, 0.003); travel = 0.045;
    b.box([0.003, 0.02, 0.05], [0.0225, 0.05, -0.03], 0x08090c, 0);
    m.box([0.024, 0.17, 0.036], [0, -0.08, -0.13], DARK, 0.005, [0.06, 0, 0]);
    g.box([0.002, 0.006, 0.2], [0.023, 0.05, -0.11], PK, 0).box([0.002, 0.006, 0.2], [-0.023, 0.05, -0.11], PK, 0).box([0.0016, 0.0016, 0.001], [0, 0.122, -0.08], GR, 0, [0, 0, 0], 2); muzzle = 0.47;
  } else if (id === 'sniper') {
    grip();
    b.box([0.05, 0.07, 0.36], [0, 0.025, -0.12], TAN, 0.012).box([0.044, 0.035, 0.3], [0, 0.068, -0.1], GUN, 0.008).box([0.044, 0.045, 0.26], [0, 0.03, -0.42], GUN, 0.01).tube(0.013, 0.5, [0, 0.055, -0.76], STEEL).tube(0.022, 0.1, [0, 0.055, -1.02], DARK, 8);
    b.box([0.034, 0.04, 0.12], [0, 0.02, 0.11], GUN, 0.01).box([0.042, 0.12, 0.17], [0, 0.005, 0.23], TAN, 0.018).box([0.036, 0.02, 0.12], [0, 0.076, 0.22], DARK, 0.008);
    b.tube(0.02, 0.22, [0, 0.132, -0.1], DARK, 16).tube(0.03, 0.07, [0, 0.132, -0.23], DARK, 16, 0.022).tube(0.026, 0.05, [0, 0.132, 0.03], DARK, 16).box([0.02, 0.04, 0.02], [0, 0.1, -0.04], DARK, 0.004).box([0.02, 0.04, 0.02], [0, 0.1, -0.16], DARK, 0.004);
    k.box([0.022, 0.022, 0.09], [0, 0.07, 0.0], STEEL, 0.004).limb([0.03, 0.066, 0.01], [0.075, 0.05, 0.03], 0.006, STEEL).add(new THREE.SphereGeometry(0.011, 8, 6).translate(0.078, 0.048, 0.032), DARK); travel = 0.075;
    b.tube(0.004, 0.006, [0.022, 0.05, -0.2], STEEL, 6).tube(0.004, 0.006, [-0.022, 0.05, -0.2], STEEL, 6);
    m.box([0.032, 0.08, 0.08], [0, -0.045, -0.15], DARK, 0.006); g.box([0.002, 0.008, 0.22], [0.027, 0.03, -0.14], AM, 0).box([0.002, 0.008, 0.22], [-0.027, 0.03, -0.14], AM, 0).tube(0.022, 0.002, [0, 0.132, 0.056], 0x103040, 16); muzzle = 1.08;
  } else if (id === 'shotgun') {
    grip();
    b.box([0.052, 0.082, 0.26], [0, 0.025, -0.08], GUN, 0.012).tube(0.017, 0.5, [0, 0.052, -0.45], STEEL).tube(0.016, 0.42, [0, 0.014, -0.41], DARK).box([0.046, 0.07, 0.02], [0, 0.034, -0.6], DARK, 0.006);
    k.box([0.054, 0.055, 0.17], [0, 0.014, -0.38], TAN, 0.016); for (let i = 0; i < 5; i++) k.box([0.057, 0.045, 0.008], [0, 0.014, -0.32 - i * 0.03], DARK, 0.002); travel = 0.11;
    b.box([0.003, 0.02, 0.05], [0.0265, 0.035, 0.0], 0x08090c, 0);
    b.box([0.036, 0.05, 0.13], [0, 0.01, 0.1], DARK, 0.012).box([0.042, 0.11, 0.12], [0, -0.01, 0.21], TAN, 0.018); rail(0.02, -0.18, 0.07);
    for (let i = 0; i < 4; i++) m.tube(0.01, 0.05, [-0.034, 0.04, -0.03 - i * 0.026], 0xa02020, 8);
    g.box([0.002, 0.01, 0.12], [0.028, 0.045, -0.1], AM, 0).box([0.006, 0.006, 0.006], [0, 0.076, -0.68], AM, 0, [0, 0, 0], 2); muzzle = 0.71;
  } else if (id === 'pistol') {
    grip(0.012);
    k.box([0.03, 0.036, 0.19], [0, 0.035, -0.065], GUN, 0.006).box([0.008, 0.01, 0.008], [0, 0.057, -0.145], DARK, 0).box([0.02, 0.01, 0.008], [0, 0.057, 0.02], DARK, 0); travel = 0.04;
    for (let i = 0; i < 4; i++) k.box([0.032, 0.026, 0.003], [0, 0.036, 0.022 - i * 0.008], DARK, 0);
    b.box([0.026, 0.01, 0.17], [0, 0.012, -0.065], GUN, 0.003).box([0.027, 0.025, 0.15], [0, 0.007, -0.06], DARK, 0.005).tube(0.008, 0.03, [0, 0.036, -0.17], STEEL).box([0.02, 0.02, 0.05], [0, -0.012, -0.11], DARK, 0.004); 
    m.box([0.024, 0.1, 0.036], [0, -0.068, 0.014], STEEL, 0.004, [0.28, 0, 0]); g.box([0.002, 0.004, 0.09], [0.016, 0.022, -0.07], CY, 0).box([0.002, 0.004, 0.09], [-0.016, 0.022, -0.07], CY, 0).box([0.003, 0.003, 0.002], [0, 0.061, -0.14], GR, 0, [0, 0, 0], 2); muzzle = 0.19;
  } else {
    // Karambit: cabo curto, anel para o dedo e lâmina em garra que desce até a ponta
    b.limb([0, 0, 0.04], [0, 0, -0.045], 0.014, DARK).box([0.03, 0.026, 0.05], [0, 0, -0.01], GUN, 0.008).add(new THREE.TorusGeometry(0.02, 0.0045, 8, 18).rotateY(Math.PI / 2).translate(0, -0.004, 0.068), STEEL);
    const R = 0.07, N = 9, MAX = 1.45;
    for (let i = 0; i < N; i++) {
      const f0 = (i / N) * MAX, f1 = ((i + 1) / N) * MAX, fm = (f0 + f1) / 2, len = R * (f1 - f0) * 1.12, h = 0.026 * (1 - 0.8 * (i / N) ** 2);
      const y = -R * (1 - Math.cos(fm)), z = -0.05 - R * Math.sin(fm);
      b.box([0.004, h, len], [0, y, z], STEEL, 0.001, [-fm, 0, 0], 1 + 0.25 * (i / N));
      g.box([0.0015, 0.003, len], [0, y + h / 2 - 0.0015, z], CY, 0, [-fm, 0, 0], 1.6);
    }
    muzzle = 0.3;
  }
  return { body: b.merge(), glow: g.merge(), muzzle, mag: m.empty ? undefined : m.merge(), bolt: k.empty ? undefined : k.merge(), boltTravel: travel };
}
const cache = new Map<WeaponId, GunModel>();
export const gunModel = (id: WeaponId) => { let g = cache.get(id); if (!g) cache.set(id, (g = gun(id))); return g; };

const TEAM = [CY, 0xff2340];
interface BodyGeo { torso: THREE.BufferGeometry; torsoGlow: THREE.BufferGeometry; head: THREE.BufferGeometry; headGlow: THREE.BufferGeometry; thigh: THREE.BufferGeometry; shin: THREE.BufferGeometry }
const bodies: BodyGeo[] = [];
function bodyGeo(team: number): BodyGeo {
  if (bodies[team]) return bodies[team];
  const cloth = team ? 0x2e2627 : 0x252a32, armor = team ? 0x514244 : 0x465160, dark = 0x15171d, c = TEAM[team];
  // Origem do tronco no quadril; y=0.58 é o pescoço
  const t = new Parts().box([0.36, 0.2, 0.22], [0, 0.06, 0], cloth, 0.05).box([0.42, 0.36, 0.25], [0, 0.34, 0], cloth, 0.07).box([0.36, 0.28, 0.08], [0, 0.35, -0.12], armor, 0.03).box([0.34, 0.3, 0.1], [0, 0.35, 0.14], armor, 0.03).box([0.4, 0.055, 0.25], [0, 0, 0], dark, 0.02);
  for (const x of [-0.11, 0, 0.11]) t.box([0.08, 0.1, 0.05], [x, 0.17, -0.14], dark, 0.012);
  t.box([0.15, 0.09, 0.2], [0.26, 0.47, 0], armor, 0.035).box([0.15, 0.09, 0.2], [-0.26, 0.47, 0], armor, 0.035).box([0.13, 0.09, 0.13], [0, 0.55, 0], dark, 0.03);
  t.limb([0.26, 0.42, 0], [0.29, 0.22, -0.12], 0.055, cloth).limb([0.29, 0.22, -0.12], [0.11, 0.3, -0.31], 0.046, cloth).box([0.08, 0.09, 0.08], [0.1, 0.31, -0.33], dark, 0.02);
  t.limb([-0.26, 0.42, 0], [-0.24, 0.24, -0.26], 0.055, cloth).limb([-0.24, 0.24, -0.26], [0.02, 0.33, -0.56], 0.046, cloth).box([0.08, 0.08, 0.09], [0.06, 0.34, -0.62], dark, 0.02);
  const tg = new Parts().box([0.2, 0.018, 0.01], [0, 0.42, -0.165], c, 0).box([0.02, 0.22, 0.01], [0, 0.35, 0.195], c, 0).box([0.13, 0.014, 0.012], [0.26, 0.52, 0], c, 0).box([0.13, 0.014, 0.012], [-0.26, 0.52, 0], c, 0);
  const h = new Parts().add(new THREE.SphereGeometry(0.135, 14, 10).scale(1, 1.12, 1.12).translate(0, 0.14, 0), armor).box([0.2, 0.09, 0.12], [0, 0.07, -0.08], dark, 0.03).box([0.25, 0.09, 0.07], [0, 0.15, -0.11], dark, 0.02).box([0.03, 0.09, 0.1], [0.135, 0.13, 0.01], dark, 0.012).box([0.03, 0.09, 0.1], [-0.135, 0.13, 0.01], dark, 0.012);
  const hg = new Parts().box([0.21, 0.035, 0.01], [0, 0.155, -0.148], c, 0, [0, 0, 0], 1.6);
  const th = new Parts().limb([0, -0.04, 0], [0, -0.42, 0], 0.082, cloth).box([0.05, 0.14, 0.12], [0, -0.2, 0], dark, 0.015);
  const sh = new Parts().limb([0, 0, 0], [0, -0.34, 0], 0.062, cloth).box([0.12, 0.13, 0.07], [0, -0.01, -0.055], armor, 0.025).box([0.11, 0.2, 0.05], [0, -0.2, -0.05], armor, 0.02).box([0.12, 0.1, 0.28], [0, -0.41, -0.045], dark, 0.03);
  return (bodies[team] = { torso: t.merge(), torsoGlow: tg.merge(), head: h.merge(), headGlow: hg.merge(), thigh: th.merge(), shin: sh.merge() });
}

export interface Mats { solid: THREE.Material; metal: THREE.Material; glow: THREE.Material }
export class CharacterModel {
  root = new THREE.Group(); private hip = new THREE.Group(); private torso = new THREE.Group(); private head = new THREE.Group();
  private legs: { thigh: THREE.Group; shin: THREE.Group }[] = [];
  private gunBody: THREE.Mesh; private gunGlow: THREE.Mesh; private gunMag: THREE.Mesh; private gunBolt: THREE.Mesh; private gunId: WeaponId | null = null;
  private holder = new THREE.Group(); private travel = 0; private side = 1; private act: { kind: 'shot' | 'reload' | 'knife'; t: number; dur: number } | null = null;
  private phase = 0; private deadT = 0; blob: THREE.Mesh;
  constructor(team: number, mats: Mats, blobMat: THREE.Material) {
    const g = bodyGeo(team), M = (geo: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(geo, m);
    this.root.add(this.hip); this.hip.add(this.torso);
    this.torso.add(M(g.torso, mats.solid), M(g.torsoGlow, mats.glow), this.head);
    this.head.position.y = 0.58; this.head.add(M(g.head, mats.solid), M(g.headGlow, mats.glow));
    for (const s of [-1, 1]) { const thigh = new THREE.Group(), shin = new THREE.Group(); thigh.position.x = s * 0.1; thigh.add(M(g.thigh, mats.solid), shin); shin.position.y = -0.46; shin.add(M(g.shin, mats.solid)); this.hip.add(thigh); this.legs.push({ thigh, shin }); }
    const e = new THREE.BufferGeometry(); this.gunBody = M(e, mats.metal); this.gunGlow = M(e, mats.glow); this.gunMag = M(e, mats.metal); this.gunBolt = M(e, mats.metal);
    this.holder.position.set(0.09, 0.36, -0.33); this.holder.add(this.gunBody, this.gunGlow, this.gunMag, this.gunBolt); this.torso.add(this.holder);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), blobMat);
  }
  /** Dispara uma animação curta (tiro, recarga ou facada) no modelo de outro jogador. */
  trigger(kind: 'shot' | 'reload' | 'knife', seconds: number) { this.act = { kind, t: 0, dur: seconds }; if (kind === 'knife') this.side = -this.side; }
  update(dt: number, s: { x: number; y: number; z: number; yaw: number; pitch: number; height: number; vx: number; vz: number; grounded: boolean; alive: boolean; weapon: WeaponId; floor: number }) {
    if (!s.alive) {
      this.deadT += dt; const k = Math.min(1, this.deadT / 0.45), f = k * k * (3 - 2 * k);
      this.root.rotation.x = f * 1.5; this.root.position.y = s.floor + f * 0.14 - Math.max(0, this.deadT - 2.2) * 0.5;
      this.torso.rotation.x = f * 0.2; this.legs[0].thigh.rotation.x = f * 0.5; this.legs[0].shin.rotation.x = -f * 0.8;
      this.root.visible = this.deadT < 2.9; this.blob.visible = false; return;
    }
    this.deadT = 0; this.root.visible = true; this.blob.visible = true;
    if (this.gunId !== s.weapon) { this.gunId = s.weapon; const g = gunModel(s.weapon); this.gunBody.geometry = g.body; this.gunGlow.geometry = g.glow; this.gunMag.visible = !!g.mag; if (g.mag) this.gunMag.geometry = g.mag; this.gunBolt.visible = !!g.bolt; if (g.bolt) this.gunBolt.geometry = g.bolt; this.travel = g.boltTravel; this.act = null; }
    this.animateGun(dt, s.weapon);
    this.root.position.set(s.x, s.y, s.z); this.root.rotation.set(0, s.yaw, 0);
    this.blob.position.set(s.x, s.floor + 0.025, s.z);
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), fwd = -sn * s.vx - cs * s.vz, side = cs * s.vx - sn * s.vz, sp = Math.hypot(fwd, side);
    this.phase += dt * (2.5 + sp * 1.75) * (fwd < -0.5 ? -1 : 1);
    const drop = 1.8 - s.height, bend = Math.acos(Math.max(0.2, (0.92 - drop) / 0.92)), run = Math.min(1, sp / 5);
    this.hip.position.y = 0.92 - drop + Math.abs(Math.sin(this.phase)) * 0.04 * run;
    this.hip.rotation.y = THREE.MathUtils.clamp(-Math.atan2(side, Math.max(Math.abs(fwd), 0.6)) * run * 0.7, -0.8, 0.8) * (fwd < -0.5 ? -1 : 1);
    this.torso.rotation.set(s.pitch * 0.75 - run * 0.09, -this.hip.rotation.y, 0); this.head.rotation.x = s.pitch * 0.2;
    this.legs.forEach((l, i) => {
      const a = this.phase + i * Math.PI;
      if (!s.grounded) { l.thigh.rotation.x = 0.5 + i * 0.35; l.shin.rotation.x = -0.9; return; }
      l.thigh.rotation.x = bend + Math.sin(a) * 0.72 * run; l.shin.rotation.x = -2 * bend - Math.max(0, Math.cos(a)) * 1.15 * run - 0.04;
    });
  }
  private animateGun(dt: number, weapon: WeaponId) {
    const h = this.holder; h.position.set(0.09, 0.36, -0.33); h.rotation.set(0, 0, 0); this.gunMag.position.set(0, 0, 0); this.gunBolt.position.set(0, 0, 0);
    const a = this.act; if (!a) return;
    a.t += dt;
    if (a.t > a.dur) { this.act = null; return; }
    const k = a.t / a.dur;
    const p: Pose = a.kind === 'shot' ? shotKick(weapon, a.t) : a.kind === 'reload' ? reloadPose(weapon, k) : knifePose(this.side > 0 ? 'swingL' : 'swingR', k);
    h.position.x += p.pos[0]; h.position.y += p.pos[1]; h.position.z += p.pos[2]; h.rotation.x += p.rot[0]; h.rotation.y += p.rot[1]; h.rotation.z += p.rot[2];
    this.gunMag.position.y = -p.mag * 0.25;
    this.gunBolt.position.z = (a.kind === 'shot' && weapon !== 'sniper' && weapon !== 'shotgun' ? Math.exp(-a.t * 28) * 0.9 : p.bolt) * this.travel;
  }
}
