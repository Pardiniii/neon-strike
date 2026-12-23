const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Eco de beco entre prédios: ruído que decai, com algumas reflexões discretas no começo. */
export function makeImpulse(ctx: BaseAudioContext, seconds = 1.1, decay = 3.2): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    for (const [t, g] of [[0.045, 0.7], [0.095, 0.5], [0.16, 0.35]]) { const i = Math.floor((t + ch * 0.007) * ctx.sampleRate); if (i < n) d[i] += g; }
  }
  return buf;
}

/** Quanto do tiro seco e do eco ouvir, conforme a distância em metros. */
export function tailGains(distance: number): { close: number; tail: number } {
  const k = clamp01(distance / 80);
  return { close: 1 - 0.6 * k, tail: 0.05 + 0.6 * k };
}

/** Frequência de corte do filtro de som atrás de `walls` paredes. */
export function muffleHz(walls: number): number { return walls <= 0 ? 18000 : walls === 1 ? 2400 : 800; }
