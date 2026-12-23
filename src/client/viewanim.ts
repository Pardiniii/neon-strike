import { reloadTime, WEAPONS, type WeaponId } from '../sim/weapons';

/** Coreografia em primeira pessoa. Tudo em segundos e metros; os clipes são só dados, sem Three.js. */
type N3 = [number, number, number];
/** Onde a mão está presa: arma, peça na mão (pente/cartucho), ferrolho ou câmera. */
export type Space = 'gun' | 'prop' | 'bolt' | 'cam';
/** Mão num instante: palma em `p`, dedos para `f`, palma virada para `d`, pose `h`; `a` curva o caminho até aqui, e a mão abre e se afasta da arma no trajeto. */
export interface HandKey { t: number; s: Space; p: N3; f: N3; d: N3; h: string; a?: N3 }
export type Track = number[][];
export type CueKey = 'magOut' | 'magIn' | 'bolt' | 'shell' | 'pump' | 'cloth' | 'swish';
export interface Clip {
  dur: number;
  /** [t, x, y, z, rx, ry, rz] somado ao repouso da arma. */
  gun: Track;
  /** [t, x, y, z, rx, ry, rz, visível]: pente, cartucho ou, na faca, o giro no dedo (ry). */
  prop: Track;
  /** [t, recuo 0..1, giro da alavanca 0..1] */
  bolt: Track;
  L: HandKey[]; R: HandKey[]; cues: [number, CueKey][];
}
export type ClipKind = 'reload' | 'cycle' | 'draw' | 'slashA' | 'slashB' | 'inspect';

/** Dedos em graus: indicador, médio, anelar e mínimo (3 juntas cada), abertura, polegar (lado, base, meio, ponta). */
export const SHAPES: Record<string, number[]> = {
  open: [10, 14, 8, 8, 12, 8, 10, 14, 8, 14, 16, 8, 9, 0, 0, 8, 6],
  relaxed: [28, 34, 18, 34, 40, 22, 40, 46, 24, 46, 48, 24, 3, 8, 12, 20, 14],
  fist: [78, 92, 48, 80, 95, 50, 82, 95, 50, 82, 92, 50, 0, 18, 38, 34, 30],
  grip: [-4, 88, 35, 64, 67, 37, 64, 60, 33, 58, 46, 25, 0, -24, 0, 34, 24],
  rifleL: [38, 60, 33, 50, 67, 37, 50, 67, 37, 50, 67, 37, 3, 16, -24, 50, 30],
  smgL: [26, 53, 29, 56, 60, 33, 56, 67, 37, 86, 60, 33, 3, 0, -8, 34, 20],
  sniperL: [32, 60, 33, 56, 60, 33, 68, 53, 29, 68, 53, 29, 3, 8, -8, 10, 6],
  pumpL: [8, 53, 29, 50, 53, 29, 62, 53, 29, 68, 53, 29, 3, 0, 8, 2, 1],
  pistolR: [-4, 67, 27, 46, 81, 45, 40, 81, 45, 28, 67, 37, 0, 8, 0, 26, 18],
  pistolL: [40, 32, 18, 58, 32, 18, 46, 39, 21, 34, 32, 18, 0, -8, -24, 18, 13],
  rifleMag: [40, 46, 25, 46, 39, 21, 40, 39, 21, 52, 39, 21, 4, -24, 0, 26, 18],
  smgMag: [16, 32, 18, 34, 46, 25, 34, 46, 25, 16, 46, 25, 4, 36, 24, 10, 7],
  sniperMag: [58, 39, 21, 52, 18, 10, 58, 39, 21, 58, 39, 21, 4, 0, 24, 26, 18],
  pistolMag: [58, 60, 33, 46, 60, 33, 58, 60, 33, 58, 60, 33, 4, 12, 56, 2, 1],
  pinch: [28, 25, 14, 52, 25, 14, 72, 60, 34, 78, 64, 34, 0, -24, 40, 18, 13],
  push: [40, 30, 14, 48, 38, 18, 66, 62, 34, 74, 66, 34, 2, 2, 14, 4, 2],
  rifleBolt: [74, 53, 29, 62, 60, 33, 56, 60, 33, 50, 53, 29, 2, -24, 48, 18, 11],
  smgBolt: [68, 60, 33, 86, 67, 37, 80, 60, 33, 68, 60, 33, 2, 8, 30, 34, 22],
  slide: [38, 60, 33, 68, 60, 33, 56, 60, 33, 38, 60, 33, 2, 0, 32, 26, 16],
  knob: [40, 67, 37, 88, 95, 52, 82, 95, 52, 82, 95, 52, 2, 36, -8, 50, 35],
  knife: [72, 50, 24, 78, 92, 46, 80, 92, 46, 82, 88, 46, 0, 14, 34, 34, 24],
  ring: [66, 26, 12, 22, 26, 14, 20, 26, 14, 22, 28, 14, 7, -14, 2, 8, 6],
};

type Hold = Omit<HandKey, 't'>;
const GRIP: Hold = { s: 'gun', p: [0.027, -0.052, 0.036], f: [-0.073, -0.084, -0.994], d: [-0.993, 0.089, 0.082], h: 'grip' };
/** Como cada arma é segurada em repouso. Posições e dedos calculados contra a malha de cada arma: mudou a arma, confira tests/grips.test.ts. */
export const HOLD: Record<WeaponId, { R: Hold; L: Hold }> = {
  rifle: { R: GRIP, L: { s: 'gun', p: [0.015, 0.01, -0.337], f: [0.759, 0.099, -0.643], d: [-0.011, 0.994, -0.105], h: 'rifleL' } },
  smg: { R: GRIP, L: { s: 'gun', p: [0.012, 0.011, -0.281], f: [0.635, 0.154, -0.757], d: [0.001, 0.99, -0.142], h: 'smgL' } },
  sniper: { R: GRIP, L: { s: 'gun', p: [0.013, 0.005, -0.375], f: [0.786, 0.178, -0.593], d: [0.253, 0.932, -0.26], h: 'sniperL' } },
  shotgun: { R: GRIP, L: { s: 'bolt', p: [0.008, -0.014, -0.355], f: [0.646, 0.118, -0.754], d: [0.057, 0.98, -0.192], h: 'pumpL' } },
  pistol: { R: { s: 'gun', p: [0.018, -0.056, 0.056], f: [-0.054, -0.03, -0.998], d: [-0.949, 0.112, 0.295], h: 'pistolR' }, L: { s: 'gun', p: [-0.039, -0.059, 0.024], f: [0.447, -0.314, -0.838], d: [0.956, 0.123, 0.268], h: 'pistolL' } },
  knife: {
    R: { s: 'gun', p: [0.12, -0.125, -0.42], f: [-0.86, 0.34, -0.3], d: [-0.3, -0.62, -0.62], h: 'knife' },
    L: { s: 'gun', p: [-0.21, -0.2, -0.4], f: [0.5, 0.62, -0.6], d: [0.6, -0.35, -0.5], h: 'relaxed' },
  },
};
const at = (t: number, k: Hold, a?: N3): HandKey => ({ t, ...k, ...(a ? { a } : {}) });
const Z6 = [0, 0, 0, 0, 0, 0];

/** Interpolação suave que passa pelas chaves sem ultrapassá-las. A coluna 6 (visível) não interpola. */
export function sample(tr: Track, t: number): number[] {
  const n = tr.length; if (t <= tr[0][0]) return tr[0].slice(1); if (t >= tr[n - 1][0]) return tr[n - 1].slice(1);
  let i = 0; while (tr[i + 1][0] <= t) i++;
  const a = tr[i], b = tr[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, out: number[] = [];
  const slope = (k: number, c: number) => { if (k <= 0 || k >= n - 1) return 0; const l = (tr[k][c] - tr[k - 1][c]) / (tr[k][0] - tr[k - 1][0]), r = (tr[k + 1][c] - tr[k][c]) / (tr[k + 1][0] - tr[k][0]); return l * r <= 0 ? 0 : (2 * l * r) / (l + r); };
  for (let c = 1; c < a.length; c++) {
    if (c === 7) { out.push(a[7]); continue; }
    const m0 = slope(i, c) * h, m1 = slope(i + 1, c) * h, u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * m1);
  }
  return out;
}

interface MagSpec { T: number; well: N3; magHold: Hold; bolt: Hold; rock: number; low: N3 }
/** Fuzil e submetralhadora: troca o pente e a mão passa por cima da arma até a alavanca do lado direito. */
function magOver(id: 'rifle' | 'smg', s: MagSpec): Clip {
  const k = s.T / 2.3, H = HOLD[id], q = (t: number) => t * k, [x, y, z] = s.low;
  return {
    dur: s.T,
    gun: [[0, ...Z6], [q(0.26), -0.05, 0.095, -0.05, 0.27, 0.16, -0.5], [q(0.4), -0.056, 0.1, -0.055, 0.3, 0.17, -0.56], [q(0.52), -0.05, 0.09, -0.045, 0.23, 0.19, -0.48], [q(0.95), -0.056, 0.096, -0.05, 0.28, 0.18, -0.55], [q(1.14), -0.054, 0.112, -0.055, 0.34, 0.16, -0.52], [q(1.24), -0.052, 0.096, -0.05, 0.27, 0.16, -0.46],
      [q(1.5), -0.075, 0.034, -0.05, 0.1, 0.3, 0.3], [q(1.6), -0.075, 0.03, -0.048, 0.09, 0.31, 0.34], [q(1.74), -0.07, 0.03, -0.016, 0.15, 0.29, 0.3], [q(1.8), -0.066, 0.026, -0.052, 0.06, 0.26, 0.27], [q(2.06), -0.016, -0.006, -0.004, 0.01, 0.06, 0.06], [s.T, ...Z6]],
    prop: [[0, ...Z6, 1], [q(0.38), ...Z6, 1], [q(0.46), 0, -0.012, -0.006, s.rock, 0, 0, 1], [q(0.58), -0.03, -0.12, -0.01, s.rock * 1.5, 0, 0.2, 1], [q(0.74), x, y, z, s.rock, 0, 0.6, 1], [q(0.82), x, y - 0.02, z, s.rock, 0, 0.5, 1], [q(1.02), -0.012, -0.07, -0.022, s.rock * 1.4, 0, 0.1, 1], [q(1.1), 0, -0.018, -0.008, s.rock, 0, 0, 1], [q(1.18), ...Z6, 1], [s.T, ...Z6, 1]],
    bolt: [[0, 0, 0], [q(1.62), 0, 0], [q(1.73), 1, 0], [q(1.755), 1, 0], [q(1.8), 0, 0], [s.T, 0, 0]],
    L: [at(0, H.L), at(q(0.08), H.L), at(q(0.32), s.magHold, [-0.07, -0.06, 0.03]), at(q(1.2), s.magHold), at(q(1.27), { ...s.magHold, p: [-0.07, s.magHold.p[1] - 0.05, s.magHold.p[2] + 0.02], h: 'open' }, [-0.03, -0.05, 0.02]),
      at(q(1.58), s.bolt, [-0.16, 0.13, 0.05]), at(q(1.745), s.bolt), at(q(1.86), { ...s.bolt, s: 'gun', p: [s.bolt.p[0] - 0.01, s.bolt.p[1] + 0.035, s.bolt.p[2] + 0.07], h: 'relaxed' }), at(q(2.18), H.L, [-0.23, -0.05, 0.03]), at(s.T, H.L)],
    R: [at(0, H.R), at(s.T, H.R)],
    cues: [[q(0.1), 'cloth'], [q(0.4), 'magOut'], [q(1.09), 'magIn'], [q(1.64), 'bolt']],
  };
}

const BOLT_R: Hold = { s: 'bolt', p: [0.088, 0.047, 0.052], f: [-0.456, 0.123, -0.881], d: [-0.379, -0.925, -0.008], h: 'knob' };
/** Ferrolho manual: abre a alavanca, puxa, empurra e fecha. `t0` é quando a mão sai do cabo. */
function boltWork(t0: number, T: number) {
  const q = (t: number) => t0 + (t / 1.05) * T, R = HOLD.sniper.R;
  return {
    bolt: [[q(0.3), 0, 0], [q(0.4), 0, 1], [q(0.54), 1, 1], [q(0.6), 1, 1], [q(0.74), 0, 1], [q(0.83), 0, 0]] as Track,
    R: [at(q(0.12), R), at(q(0.28), BOLT_R, [0.04, 0.02, 0.02]), at(q(0.84), BOLT_R), at(q(1.02), R, [0.1, 0.02, 0.05])],
    gun: [[q(0.12), ...Z6], [q(0.34), -0.1, 0.014, -0.06, 0.05, 0.14, 0.2], [q(0.56), -0.104, 0.006, -0.03, 0.1, 0.15, 0.25], [q(0.76), -0.1, 0.006, -0.066, 0.03, 0.14, 0.21], [q(1.04), ...Z6]] as Track,
    cue: q(0.34),
  };
}

function reload(id: WeaponId, n: number): Clip {
  const H = HOLD[id], T = reloadTime(WEAPONS[id], n);
  if (id === 'rifle') return magOver('rifle', { T, well: [0, 0, -0.12], rock: 0.38, low: [-0.16, -0.34, 0.1], magHold: { s: 'prop', p: [0.027, -0.123, -0.104], f: [0.462, 0.453, -0.763], d: [0.17, 0.614, -0.771], h: 'rifleMag' }, bolt: { s: 'bolt', p: [0.025, 0.105, -0.052], f: [0.887, -0.258, -0.382], d: [-0.461, -0.885, -0.071], h: 'rifleBolt' } });
  if (id === 'smg') return magOver('smg', { T, well: [0, 0, -0.13], rock: 0.08, low: [-0.15, -0.36, 0.08], magHold: { s: 'prop', p: [-0.028, -0.072, -0.092], f: [0.021, 0.276, -0.961], d: [0.513, 0.349, -0.785], h: 'smgMag' }, bolt: { s: 'bolt', p: [0.029, 0.075, -0.015], f: [0.946, 0.066, -0.317], d: [-0.284, -0.957, 0.058], h: 'smgBolt' } });
  if (id === 'sniper') {
    const w = boltWork(1.72, 1.14), m: Hold = { s: 'prop', p: [0.005, -0.095, -0.171], f: [0.396, 0.422, -0.816], d: [0.192, 0.922, -0.337], h: 'sniperMag' };
    return {
      dur: T, bolt: [[0, 0, 0], ...w.bolt, [T, 0, 0]], R: [at(0, H.R), ...w.R, at(T, H.R)],
      gun: [[0, ...Z6], [0.34, -0.05, 0.09, -0.04, 0.2, 0.18, -0.52], [0.5, -0.05, 0.097, -0.04, 0.23, 0.18, -0.57], [0.64, -0.046, 0.086, -0.034, 0.18, 0.19, -0.5], [1.2, -0.05, 0.09, -0.036, 0.2, 0.19, -0.54], [1.42, -0.048, 0.106, -0.044, 0.25, 0.17, -0.5], [1.54, -0.044, 0.09, -0.036, 0.18, 0.15, -0.42], ...w.gun, [T, ...Z6]],
      prop: [[0, ...Z6, 1], [0.46, ...Z6, 1], [0.56, 0, -0.03, 0, 0.06, 0, 0, 1], [0.72, -0.05, -0.16, 0.02, 0.2, 0, 0.3, 1], [0.92, -0.17, -0.36, 0.12, 0.2, 0, 0.6, 1], [1.0, -0.17, -0.37, 0.12, 0.2, 0, 0.5, 1], [1.26, -0.01, -0.09, 0.008, 0.1, 0, 0.06, 1], [1.36, 0, -0.03, 0, 0.03, 0, 0, 1], [1.44, ...Z6, 1], [T, ...Z6, 1]],
      L: [at(0, H.L), at(0.1, H.L), at(0.4, m, [-0.03, -0.03, 0.02]), at(1.48, m), at(1.56, { ...m, p: [-0.01, -0.13, -0.15], h: 'open' }), at(1.86, H.L, [-0.05, -0.02, 0]), at(T, H.L)],
      cues: [[0.1, 'cloth'], [0.48, 'magOut'], [1.38, 'magIn'], [w.cue, 'bolt']],
    };
  }
  if (id === 'shotgun') {
    const c = 0.25, t0 = 0.36, t1 = t0 + n * c, hold: Hold = { s: 'prop', p: [-0.006, -0.054, 0], f: [0.19, 0.201, -0.961], d: [0.265, 0.9, 0.346], h: 'pinch' }, tilt = [-0.075, 0.12, -0.1, 0.24, 0.3, -1.1];
    const prop: Track = [[0, -0.04, -0.3, 0.08, 0.3, 0, 0, 0]], gun: Track = [[0, ...Z6], [t0 - 0.04, ...tilt]], L: HandKey[] = [at(0, H.L), at(0.06, H.L), at(t0 - 0.06, hold, [-0.03, -0.04, 0.03])], cues: [number, CueKey][] = [[0.08, 'cloth']];
    // Cada cartucho: sobe da cartucheira, encosta na janela, o polegar empurra para a frente e a mão volta vazia
    for (let i = 0; i < n; i++) {
      const s = t0 + i * c;
      prop.push([s - 0.02, -0.03, -0.2, 0.05, 0.35, 0.1, 0.1, 1], [s + 0.09, 0, -0.03, 0.016, 0.22, 0, 0, 1], [s + 0.17, 0, 0, -0.062, 0, 0, 0, 0], [s + 0.19, 0, -0.012, -0.05, 0, 0, 0, 0]);
      gun.push([s + 0.11, tilt[0], tilt[1], tilt[2], tilt[3], tilt[4], tilt[5]], [s + 0.17, tilt[0] + 0.002, tilt[1] + 0.006, tilt[2] - 0.008, tilt[3] + 0.025, tilt[4], tilt[5] + 0.015]);
      L.push(at(s + 0.1, hold), at(s + 0.165, { ...hold, p: [-0.01, -0.085, 0.03], h: 'push' }), at(s + 0.22, hold)); cues.push([s + 0.12, 'shell']);
    }
    prop.push([t1 + 0.05, -0.06, -0.14, 0.03, 0.3, 0, 0, 0], [T, -0.12, -0.24, 0.12, 0.3, 0, 0, 0]);
    // No fim, a bomba: para trás e para a frente
    gun.push([t1 + 0.22, -0.01, 0.01, 0.01, 0.08, 0.04, -0.12], [t1 + 0.34, -0.008, 0.004, 0.045, 0.13, 0.03, -0.06], [t1 + 0.44, -0.004, 0, -0.012, 0.02, 0.01, -0.03], [T, ...Z6]); L.push(at(t1 + 0.21, H.L, [-0.03, -0.03, 0]), at(T, H.L)); cues.push([t1 + 0.24, 'pump']);
    return { dur: T, gun, prop, bolt: [[0, 0, 0], [t1 + 0.23, 0, 0], [t1 + 0.33, 1, 0], [t1 + 0.45, 0, 0], [T, 0, 0]], L, R: [at(0, H.R), at(T, H.R)], cues };
  }
  // Pistola: o pente cai sozinho, a mão traz outro, bate no fundo e puxa o ferrolho por cima
  const m: Hold = { s: 'prop', p: [0.005, -0.141, 0.045], f: [0.564, 0.23, -0.793], d: [0.124, 0.982, -0.143], h: 'pistolMag' }, sl: Hold = { s: 'bolt', p: [0.014, 0.047, 0.014], f: [0.865, -0.143, -0.48], d: [-0.19, -0.975, -0.117], h: 'slide' };
  return {
    dur: T, R: [at(0, H.R), at(T, H.R)],
    gun: [[0, ...Z6], [0.16, -0.04, 0.095, -0.02, 0.32, 0.22, -0.42], [0.3, -0.046, 0.112, -0.025, 0.38, 0.26, -0.48], [0.62, -0.048, 0.106, -0.022, 0.34, 0.26, -0.46], [0.75, -0.046, 0.126, -0.028, 0.42, 0.24, -0.42], [0.83, -0.046, 0.108, -0.022, 0.3, 0.24, -0.34], [1.03, -0.07, 0.045, -0.04, 0.08, 0.36, 0.1], [1.15, -0.07, 0.043, -0.018, 0.12, 0.36, 0.12], [1.21, -0.064, 0.038, -0.055, 0.02, 0.3, 0.08], [T, ...Z6]],
    prop: [[0, ...Z6, 1], [0.12, ...Z6, 1], [0.2, 0, -0.05, 0.014, 0, 0, 0, 1], [0.34, 0.01, -0.4, 0.12, 0.5, 0, 0.3, 0], [0.4, -0.16, -0.32, 0.12, 0, 0, 0.4, 1], [0.62, -0.006, -0.1, 0.03, 0.04, 0, 0.04, 1], [0.7, 0, -0.04, 0.011, 0, 0, 0, 1], [0.76, ...Z6, 1], [T, ...Z6, 1]],
    bolt: [[0, 0, 0], [1.06, 0, 0], [1.15, 1, 0], [1.17, 1, 0], [1.205, 0, 0], [T, 0, 0]],
    L: [at(0, H.L), at(0.06, H.L), at(0.38, { ...m, s: 'gun', p: [-0.16, -0.46, 0.165] }), at(0.46, m), at(0.78, m), at(0.83, { ...m, p: [-0.02, -0.17, 0.05], h: 'open' }), at(1.03, sl, [-0.12, 0.13, 0.06]), at(1.16, sl), at(1.24, { ...sl, s: 'gun', p: [-0.02, 0.1, 0.075], h: 'relaxed' }), at(1.44, H.L, [-0.13, -0.01, 0.05]), at(T, H.L)],
    cues: [[0.12, 'magOut'], [0.7, 'magIn'], [1.07, 'bolt']],
  };
}

const TAU = Math.PI * 2;
/** Karambit: a faca fica presa ao indicador direito; `prop` ry é o giro em torno do dedo. */
function knife(kind: ClipKind): Clip {
  const H = HOLD.knife, R = (t: number, p: N3, f: N3, d: N3, h = 'knife', a?: N3) => at(t, { s: 'gun', p, f, d, h }, a), still = (T: number): Track => [[0, ...Z6], [T, ...Z6]], spin = (...k: [number, number][]): Track => k.map(([t, a]) => [t, 0, 0, 0, 0, a * TAU, 0, 1]);
  const base = (T: number): Clip => ({ dur: T, gun: still(T), prop: spin([0, 0], [T, 0]), bolt: [[0, 0, 0], [T, 0, 0]], L: [at(0, H.L), at(T, H.L)], R: [at(0, H.R), at(T, H.R)], cues: [] });
  if (kind === 'draw') return { ...base(0.95), prop: spin([0, -2], [0.08, -2], [0.62, -0.12], [0.72, 0], [0.95, 0]), cues: [[0.05, 'cloth'], [0.2, 'swish'], [0.66, 'magIn']],
    R: [R(0, [0.2, -0.36, -0.3], [-0.5, 0.5, -0.7], [-0.6, -0.5, -0.4], 'ring'), R(0.24, [0.09, -0.1, -0.43], [-0.62, 0.62, -0.45], [-0.55, -0.45, -0.7], 'ring', [0.03, 0, 0]), R(0.56, [0.085, -0.085, -0.43], [-0.72, 0.52, -0.42], [-0.5, -0.5, -0.7], 'ring'), R(0.7, [0.11, -0.12, -0.425], H.R.f, H.R.d), at(0.95, H.R)],
    L: [R(0, [-0.3, -0.42, -0.3], H.L.f, H.L.d, 'relaxed'), at(0.6, H.L), at(0.95, H.L)] };
  if (kind === 'inspect') return { ...base(3.4), prop: spin([0, 0], [0.45, 0], [1.25, 3], [1.5, 3], [2.2, 3], [2.9, 5], [3.4, 5]), cues: [[0.5, 'swish'], [0.85, 'swish'], [1.28, 'magIn'], [2.3, 'swish'], [2.9, 'magIn']],
    R: [at(0, H.R), R(0.4, [0.07, -0.08, -0.42], [-0.6, 0.66, -0.4], [-0.5, -0.4, -0.75], 'ring'), R(1.15, [0.06, -0.07, -0.42], [-0.62, 0.62, -0.4], [-0.5, -0.45, -0.75], 'ring'), R(1.35, [0.04, -0.07, -0.4], [-0.75, 0.5, -0.3], [-0.35, -0.25, -0.9]), R(1.85, [0.02, -0.06, -0.38], [-0.45, 0.75, 0.35], [0.55, 0.5, -0.4]), R(2.2, [0.05, -0.08, -0.42], [-0.6, 0.62, -0.45], [-0.5, -0.4, -0.75], 'ring'), R(2.8, [0.07, -0.09, -0.42], [-0.65, 0.58, -0.42], [-0.5, -0.45, -0.72], 'ring'), R(3.0, [0.11, -0.12, -0.42], H.R.f, H.R.d), at(3.4, H.R)],
    L: [at(0, H.L), R(0.5, [-0.25, -0.28, -0.36], H.L.f, H.L.d, 'relaxed'), R(2.9, [-0.25, -0.28, -0.36], H.L.f, H.L.d, 'relaxed'), at(3.4, H.L)] };
  if (kind === 'slashA') return { ...base(0.4), cues: [[0.03, 'swish']], gun: [[0, ...Z6], [0.07, 0.012, 0.01, 0.01, 0, -0.05, -0.04], [0.17, -0.03, -0.012, -0.03, -0.03, 0.09, 0.09], [0.4, ...Z6]],
    R: [at(0, H.R), R(0.06, [0.17, -0.02, -0.42], [-0.5, 0.62, -0.6], [-0.6, -0.3, -0.75]), R(0.15, [0.0, -0.05, -0.5], [-0.98, -0.1, -0.2], [-0.15, -0.75, -0.6], 'knife', [0, 0.02, -0.05]), R(0.22, [-0.16, -0.1, -0.44], [-0.9, -0.25, 0.3], [0.3, -0.85, -0.3]), at(0.4, H.R, [0, -0.04, 0.02])] };
  return { ...base(0.4), cues: [[0.03, 'swish']], gun: [[0, ...Z6], [0.07, -0.012, 0.01, 0.01, 0, 0.05, 0.04], [0.17, 0.03, -0.004, -0.03, 0.02, -0.09, -0.09], [0.4, ...Z6]],
    R: [at(0, H.R), R(0.07, [-0.12, -0.13, -0.4], [-0.75, -0.2, 0.55], [0.25, -0.85, -0.4]), R(0.16, [0.05, -0.05, -0.51], [-0.9, 0.35, -0.3], [-0.3, -0.7, -0.6], 'knife', [0, 0.02, -0.05]), R(0.23, [0.22, 0.0, -0.42], [-0.35, 0.8, -0.5], [-0.7, -0.3, -0.6]), at(0.4, H.R, [0.02, -0.02, 0.03])] };
}

const cache = new Map<string, Clip>();
/** Clipe pronto para a arma. `n` é quantas balas entram (só muda a escopeta). */
export function clipFor(kind: ClipKind, id: WeaponId, n = WEAPONS[id].mag): Clip {
  const key = `${kind}:${id}:${id === 'shotgun' ? n : 0}`; let c = cache.get(key); if (c) return c;
  if (id === 'knife') c = knife(kind);
  else if (kind === 'cycle') { const w = boltWork(0.06, 1.1), T = 1.2, H = HOLD.sniper; c = { dur: T, gun: [[0, ...Z6], ...w.gun, [T, ...Z6]], prop: [[0, ...Z6, 1], [T, ...Z6, 1]], bolt: [[0, 0, 0], ...w.bolt, [T, 0, 0]], L: [at(0, H.L), at(T, H.L)], R: [at(0, H.R), ...w.R, at(T, H.R)], cues: [[w.cue, 'bolt']] }; }
  else c = reload(id, n);
  cache.set(key, c); return c;
}
