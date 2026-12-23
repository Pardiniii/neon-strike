import type { Mat } from '../sim/map';
import type { V3 } from '../sim/math';
import type { WeaponId } from '../sim/weapons';
import { makeImpulse, muffleHz, tailGains } from './reverb';
import { loadBuffers, loadManifest, type SfxKey } from './samples';

/** Até esta distância (m) um som chega inteiro; o eco cai na mesma proporção para nunca cobrir o tiro. */
const REF = 8;

/** Sons sintetizados na hora; se houver gravações em assets/, elas entram por cima em camadas. Qualquer falha cai no som sintético. */
export class Sound {
  private c: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private vol = 0.6;
  private bufs = new Map<SfxKey, AudioBuffer[]>(); private verb: ConvolverNode | null = null; private ear: V3 = { x: 0, y: 0, z: 0 };
  start() {
    if (this.c) { void this.c.resume(); return; }
    const c = (this.c = new AudioContext()), comp = c.createDynamicsCompressor(); // Ataque lento o bastante para o estalo do tiro passar inteiro
    comp.threshold.value = -9; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.012; comp.release.value = 0.14;
    this.out = c.createGain(); this.out.gain.value = this.vol; this.out.connect(comp).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Ambiente: só o zumbido grave da cidade
    try { this.verb = c.createConvolver(); this.verb.buffer = makeImpulse(c); const wet = c.createGain(); wet.gain.value = 0.55; this.verb.connect(wet).connect(this.out); } catch { this.verb = null; }
    void this.loadAssets(c);
    for (const [hz, v] of [[55, 0.03], [82.6, 0.016], [110.4, 0.01]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 170; const q = c.createGain(); q.gain.value = v; o.connect(l).connect(q).connect(this.out); o.start(); }
  }
  private async loadAssets(c: AudioContext) {
    try { this.bufs = await loadBuffers(c, await loadManifest()); } catch { /* sem gravações: fica o som sintético */ }
  }
  /** Toca uma gravação (variante sorteada) se houver; devolve se tocou. */
  private sample(key: SfxKey, d: AudioNode, gain: number, at = 0, tail = 0): boolean {
    const list = this.bufs.get(key); if (!this.c || !list?.length) return false;
    const s = this.c.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)]; s.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = this.c.createGain(); g.gain.value = gain; s.connect(g).connect(d);
    if (tail > 0.01 && this.verb) { const t = this.c.createGain(); t.gain.value = tail; s.connect(t).connect(this.verb); }
    s.start(this.c.currentTime + at); return true;
  }
  set volume(v: number) { this.vol = v; if (this.c) this.out.gain.value = v; }
  suspend() { void this.c?.suspend(); }
  listener(p: V3, yaw: number) {
    if (!this.c) return; this.ear = p; const l = this.c.listener, x = -Math.sin(yaw), z = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = x; l.forwardY.value = 0; l.forwardZ.value = z; l.upY.value = 1; l.upZ.value = 0; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(x, 0, z, 0, 1, 0); }
  }
  private dest(pos: V3 | null, gain: number): AudioNode {
    const g = this.c!.createGain(); g.gain.value = gain;
    if (pos) { const p = this.c!.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = REF; p.rolloffFactor = 1; p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; g.connect(p).connect(this.out); } else g.connect(this.out);
    return g;
  }
  private burst(d: AudioNode, dur: number, type: BiquadFilterType, f0: number, f1: number, v: number, at = 0) {
    const c = this.c!, t = c.currentTime + at, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f).connect(g).connect(d); s.start(t, Math.random()); s.stop(t + dur);
  }
  private tone(d: AudioNode, dur: number, type: OscillatorType, f0: number, f1: number, v: number, at = 0) {
    const c = this.c!, t = c.currentTime + at, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(d); o.start(t); o.stop(t + dur);
  }
  shot(w: WeaponId, pos: V3 | null, walls = 0) {
    if (!this.c) return;
    try {
      let d = this.dest(pos, pos ? 1.1 : 1.15);
      if (walls > 0) { const lp = this.c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = muffleHz(walls); lp.connect(d); d = lp; }
      if (w === 'knife') { this.burst(d, 0.16, 'bandpass', 900, 3200, 0.5); return; }
      const dist = pos ? Math.hypot(pos.x - this.ear.x, pos.y - this.ear.y, pos.z - this.ear.z) : 0, g = tailGains(dist);
      const [len, crack, low, v] = { rifle: [0.2, 5200, 150, 0.9], smg: [0.12, 6200, 190, 0.65], sniper: [0.55, 4200, 95, 1.25], shotgun: [0.36, 3000, 105, 1.2], pistol: [0.15, 5600, 210, 0.7] }[w];
      // Com gravação: ela é o tiro; o grave sintético só dá corpo. Sem gravação: som sintético completo.
      const real = this.sample(w, d, 0.85 * g.close, 0, g.tail * Math.min(1, REF / Math.max(dist, 1)) * 0.8);
      if (real) {
        this.burst(d, 0.014, 'highpass', 3800, 5200, v * 0.55 * g.close); this.burst(d, 0.07, 'bandpass', 2600, 1100, v * 0.3 * g.close);
        this.tone(d, len * 0.6, 'sine', low * 1.5, low * 0.45, v * 0.5); return;
      }
      this.burst(d, len, 'lowpass', crack, 380, v); this.burst(d, 0.025, 'highpass', 3000, 5000, v * 0.6); this.tone(d, len * 0.7, 'triangle', low * 1.7, low * 0.4, v * 0.8); this.burst(d, len * 2.6, 'lowpass', 900, 160, v * 0.16, 0.03);
      if (w === 'sniper' || w === 'shotgun') { this.burst(d, 0.05, 'bandpass', 2200, 1600, 0.3, 0.42); this.burst(d, 0.06, 'bandpass', 1500, 2300, 0.3, 0.56); }
    } catch { /* áudio indisponível: o jogo segue mudo */ }
  }
  /** Sons mecânicos: pente, ferrolho, cápsula, bomba da escopeta. `at` é o atraso em segundos. */
  foley(key: 'magOut' | 'magIn' | 'bolt' | 'shell' | 'pump' | 'cloth' | 'swish', pos: V3 | null, at = 0) {
    if (!this.c) return;
    try {
      const d = this.dest(pos, pos ? 0.35 : 0.5);
      if (key === 'cloth') { this.burst(d, 0.16, 'bandpass', 900, 500, 0.16, at); return; }
      if (key === 'swish') { this.burst(d, 0.14, 'bandpass', 1200, 3400, 0.4, at); return; }
      if (this.sample(key, d, 1, at)) return;
      if (key === 'magOut') { this.burst(d, 0.05, 'bandpass', 1500, 900, 1, at); this.burst(d, 0.12, 'lowpass', 700, 200, 0.5, at + 0.03); }
      else if (key === 'magIn') { this.burst(d, 0.04, 'bandpass', 2000, 1300, 1, at); this.tone(d, 0.05, 'square', 600, 400, 0.15, at + 0.02); this.burst(d, 0.05, 'bandpass', 1200, 800, 0.8, at + 0.09); }
      else if (key === 'bolt') { this.burst(d, 0.09, 'bandpass', 1800, 700, 1, at); this.tone(d, 0.08, 'sawtooth', 420, 260, 0.1, at); this.burst(d, 0.06, 'bandpass', 2400, 1600, 0.9, at + 0.12); }
      else if (key === 'shell') { for (const [t, f] of [[0, 3600], [0.09, 3000], [0.17, 3400]]) this.tone(d, 0.025, 'triangle', f, f * 0.8, 0.22, at + t); }
      else { this.burst(d, 0.07, 'bandpass', 1300, 800, 1, at); this.burst(d, 0.07, 'bandpass', 1700, 1000, 1, at + 0.16); }
    } catch { /* áudio indisponível */ }
  }
  step(pos: V3 | null, mat: Mat | 'ground' = 'ground') {
    if (!this.c) return;
    try {
      const d = this.dest(pos, pos ? 0.55 : 0.13), j = Math.random() * 300;
      if (mat === 'metal' || mat === 'container' || mat === 'car') { this.burst(d, 0.08, 'bandpass', 1500 + j, 500, 0.8); this.tone(d, 0.12, 'triangle', 260 + j * 0.3, 200, 0.1); }
      else if (mat === 'crate' || mat === 'kiosk' || mat === 'panel') { this.burst(d, 0.08, 'lowpass', 600 + j, 150, 0.9); this.tone(d, 0.07, 'sine', 150, 90, 0.2); }
      else if (mat === 'floor') this.burst(d, 0.07, 'lowpass', 1100 + j, 220, 0.7);
      else this.burst(d, 0.09, 'lowpass', 850 + j, 160, 0.8);
    } catch { /* áudio indisponível */ }
  }
  land(pos: V3 | null) { if (this.c) { const d = this.dest(pos, 0.3); this.burst(d, 0.16, 'lowpass', 600, 90, 1); } }
  reload(pos: V3 | null, time: number, w: WeaponId = 'rifle', n = 7) {
    if (!this.c) return;
    if (w === 'shotgun') { for (let i = 0; i < n; i++) this.foley('shell', pos, 0.48 + i * 0.25); this.foley('pump', pos, time - 0.35); return; }
    this.foley('magOut', pos, time * 0.14); this.foley('magIn', pos, time * 0.5); if (w !== 'sniper') this.foley('bolt', pos, time * 0.82);
  }
  click() { if (this.c) this.burst(this.dest(null, 0.25), 0.03, 'bandpass', 2600, 1800, 1); }
  hit(head: boolean) { if (!this.c) return; const d = this.dest(null, 0.3); this.tone(d, 0.07, 'square', head ? 1900 : 950, head ? 1500 : 800, 0.3); if (head) this.tone(d, 0.16, 'sine', 2900, 2700, 0.5, 0.02); }
  kill() { if (!this.c) return; const d = this.dest(null, 0.28); this.tone(d, 0.12, 'triangle', 660, 660, 0.7); this.tone(d, 0.24, 'triangle', 990, 990, 0.7, 0.08); }
  hurt() { if (this.c) { const d = this.dest(null, 0.4); this.tone(d, 0.14, 'sine', 170, 60, 1); this.burst(d, 0.08, 'lowpass', 900, 200, 0.6); } }
  beep(hi = false) { if (this.c) this.tone(this.dest(null, 0.12), 0.09, 'square', hi ? 1320 : 880, hi ? 1320 : 880, 0.5); }
}
