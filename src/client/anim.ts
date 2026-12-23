import type { WeaponId } from '../sim/weapons';

/** Pose simples da arma dos outros jogadores (a primeira pessoa usa viewanim.ts), relativa à posição de repouso. Tudo zero = repouso. */
export interface Pose {
  pos: [number, number, number]; rot: [number, number, number];
  /** 0 = pente preso, 1 = pente totalmente fora. */
  mag: number;
  /** 0 = ferrolho/ ferrolho da pistola à frente, 1 = recuado. */
  bolt: number;
  /** Pulso de 0 a 1 a cada cartucho que entra na escopeta. */
  insert: number;
}
export const REST: Pose = { pos: [0, 0, 0], rot: [0, 0, 0], mag: 0, bolt: 0, insert: 0 };
export const SHOTGUN_SHELLS = 7;
export const KNIFE_SWING_SECONDS = 0.28;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, k: number) => { const t = clamp01((k - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Sobe de a até m e desce até b, zero fora da janela. */
const bump = (k: number, a: number, b: number) => Math.sin(Math.PI * clamp01((k - a) / (b - a)));
const pose = (p: Partial<Pose>): Pose => ({ ...REST, ...p });

/** Recarga: k vai de 0 (começo) a 1 (arma pronta). */
export function reloadPose(weapon: WeaponId, k: number): Pose {
  const tilt = bump(k, 0, 1);
  if (weapon === 'shotgun') {
    const u = clamp01((k - 0.05) / 0.7), inWin = k > 0.05 && k < 0.75;
    return pose({
      pos: [0.02 * tilt, -0.05 * tilt, 0.03 * tilt], rot: [0.35 * tilt, 0, -0.25 * tilt],
      insert: inWin ? 0.5 - 0.5 * Math.cos(2 * Math.PI * SHOTGUN_SHELLS * u) : 0,
      bolt: bump(k, 0.77, 0.99),
    });
  }
  const mag = smooth(0.12, 0.36, k) - smooth(0.48, 0.72, k);
  const charge = weapon === 'sniper' ? 0 : bump(k, 0.74, 0.99);
  return pose({
    pos: [0.015 * tilt, -0.06 * tilt, 0.02 * tilt], rot: [0.3 * tilt, 0.12 * tilt, -0.4 * tilt],
    mag, bolt: charge,
  });
}

/** Golpes de faca alternados, vistos de fora. `k` de 0 a 1. */
export function knifePose(phase: 'swingL' | 'swingR', k: number): Pose {
  const s = phase === 'swingL' ? 1 : -1;
  const wind = bump(k, 0, 0.3), cut = bump(k, 0.25, 0.75), back = bump(k, 0.5, 1);
  return pose({
    pos: [s * (-0.06 * wind + 0.1 * cut - 0.03 * back), 0.02 * cut, -0.2 * cut],
    rot: [-0.5 * cut, s * 0.3 * cut, s * (-0.6 * wind + 1.4 * cut - 0.4 * back)],
  });
}

const KICK: Record<WeaponId, number> = { sniper: 1, shotgun: 0.9, rifle: 0.5, pistol: 0.4, smg: 0.3, knife: 0 };
/** Coice visual `t` segundos depois do tiro: some em menos de meio segundo. */
export function shotKick(weapon: WeaponId, t: number): Pose {
  const a = KICK[weapon] * Math.exp(-t * 16);
  return pose({ pos: [0, 0.004 * a, 0.07 * a], rot: [0.12 * a, 0, 0.02 * a] });
}
