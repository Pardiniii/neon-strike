import * as THREE from 'three';
import type { V3 } from '../sim/math';
import { canvasTex, glowTex } from './textures';

const N_TR = 48, N_SP = 400, N_DC = 140, N_FL = 12, N_SH = 24;
/** Rastros, faíscas, marcas de bala e clarões, todos em reservas de tamanho fixo. */
export class Effects {
  root = new THREE.Group();
  private tr: THREE.InstancedMesh; private trs = Array.from({ length: N_TR }, () => ({ a: new THREE.Vector3(), d: new THREE.Vector3(), len: 0, t: 1, w: 1 })); private ti = 0;
  private sp: THREE.Points; private sv = new Float32Array(N_SP * 3); private sl = new Float32Array(N_SP); private base = new Float32Array(N_SP * 3); private si = 0;
  private dc: THREE.InstancedMesh; private di = 0; private fl: { s: THREE.Sprite; t: number }[] = []; private fi = 0;
  private o = new THREE.Object3D(); private up = new THREE.Vector3(0, 0, 1);
  private sh: THREE.InstancedMesh; private shs = Array.from({ length: N_SH }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, spin: 0, rot: 0, bounced: false })); private shi = 0;
  constructor() {
    this.tr = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), N_TR);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_SP * 3).fill(-99), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N_SP * 3), 3));
    this.sp = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const hole = canvasTex(64, 64, (c) => { const r = c.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.28, 'rgba(8,8,10,.95)'); r.addColorStop(0.4, 'rgba(120,120,130,.35)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }, false);
    this.dc = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), N_DC);
    this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < N_DC; i++) this.dc.setMatrixAt(i, this.o.matrix);
    this.sh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.04), new THREE.MeshBasicMaterial({ color: 0xd9a441 }), N_SH);
    this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < N_SH; i++) this.sh.setMatrixAt(i, this.o.matrix);
    for (const m of [this.tr, this.sp, this.dc, this.sh]) { m.frustumCulled = false; m.renderOrder = 2; this.root.add(m); }
    for (let i = 0; i < N_FL; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); s.visible = false; this.root.add(s); this.fl.push({ s, t: 1 }); }
  }
  tracer(a: V3, b: V3, color: number, w = 1) {
    const i = this.ti++ % N_TR, t = this.trs[i]; t.a.set(a.x, a.y, a.z); t.d.set(b.x - a.x, b.y - a.y, b.z - a.z); t.len = t.d.length(); t.d.normalize(); t.t = 0; t.w = w;
    this.tr.setColorAt(i, new THREE.Color(color)); this.tr.instanceColor!.needsUpdate = true;
  }
  sparks(p: V3, n: V3, color: number, count: number, speed = 4) {
    const c = new THREE.Color(color), pos = this.sp.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < count; k++) {
      const i = this.si++ % N_SP; pos.setXYZ(i, p.x + n.x * 0.03, p.y + n.y * 0.03, p.z + n.z * 0.03);
      const r = () => (Math.random() - 0.5) * 1.5, s = speed * (0.3 + Math.random());
      this.sv.set([(n.x + r()) * s, (n.y + r()) * s + 1, (n.z + r()) * s], i * 3); this.sl[i] = 0.2 + Math.random() * 0.3; this.base.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], i * 3);
    }
  }
  decal(p: V3, n: V3) {
    this.o.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012); this.o.quaternion.setFromUnitVectors(this.up, new THREE.Vector3(n.x, n.y, n.z)); this.o.rotateZ(Math.random() * 6); this.o.scale.setScalar(0.8 + Math.random() * 0.5); this.o.updateMatrix();
    this.dc.setMatrixAt(this.di++ % N_DC, this.o.matrix); this.dc.instanceMatrix.needsUpdate = true;
  }
  flash(p: V3, size: number, color = 0xffc27a) { const f = this.fl[this.fi++ % N_FL]; f.s.position.set(p.x, p.y, p.z); f.s.scale.setScalar(size * (0.8 + Math.random() * 0.4)); f.s.material.color.set(color); f.s.visible = true; f.t = 0; }
  /** Cápsula ejetada: cai com gravidade, quica uma vez e some depois de 2 s. */
  shell(p: V3, v: V3) {
    const s = this.shs[this.shi++ % N_SH]; s.p.set(p.x, p.y, p.z); s.v.set(v.x, v.y, v.z); s.life = 2; s.spin = 12 + Math.random() * 18; s.rot = Math.random() * 6; s.bounced = false;
  }
  update(dt: number) {
    this.shs.forEach((s, i) => {
      if (s.life <= 0) return;
      s.life -= dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.rot += s.spin * dt;
      if (s.p.y < 0.02) { s.p.y = 0.02; if (!s.bounced) { s.v.y *= -0.35; s.v.x *= 0.5; s.v.z *= 0.5; s.bounced = true; } else { s.v.set(0, 0, 0); s.spin = 0; } }
      this.o.position.copy(s.p); this.o.rotation.set(s.rot, s.rot * 0.7, 0); this.o.scale.setScalar(s.life > 0 ? 1 : 0); this.o.updateMatrix(); this.sh.setMatrixAt(i, this.o.matrix);
    });
    this.sh.instanceMatrix.needsUpdate = true; this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(1);
    this.trs.forEach((t, i) => {
      t.t += dt;
      const life = Math.min(0.13, 0.05 + t.len / 500), k = Math.max(0, 1 - t.t / life), seg = Math.min(9, t.len), head = Math.min(t.len, seg + (t.t / life) * t.len);
      this.o.position.copy(t.a).addScaledVector(t.d, Math.max(0, head - seg)); this.o.lookAt(t.a.x - t.d.x * 99, t.a.y - t.d.y * 99, t.a.z - t.d.z * 99); this.o.scale.set(0.014 * k * t.w, 0.014 * k * t.w, k ? seg : 0); this.o.updateMatrix(); this.tr.setMatrixAt(i, this.o.matrix);
    });
    this.tr.instanceMatrix.needsUpdate = true;
    const pos = this.sp.geometry.attributes.position as THREE.BufferAttribute, col = this.sp.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < N_SP; i++) {
      if (this.sl[i] <= 0) continue;
      this.sl[i] -= dt; this.sv[i * 3 + 1] -= 11 * dt;
      if (this.sl[i] <= 0) { pos.setY(i, -99); continue; }
      pos.setXYZ(i, pos.getX(i) + this.sv[i * 3] * dt, Math.max(0.02, pos.getY(i) + this.sv[i * 3 + 1] * dt), pos.getZ(i) + this.sv[i * 3 + 2] * dt);
      const k = Math.min(1, this.sl[i] * 5); col.setXYZ(i, this.base[i * 3] * k, this.base[i * 3 + 1] * k, this.base[i * 3 + 2] * k);
    }
    pos.needsUpdate = col.needsUpdate = true;
    for (const f of this.fl) if (f.s.visible && (f.t += dt) > 0.045) f.s.visible = false;
  }
}
