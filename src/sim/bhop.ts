import type { V3 } from './math';

/** Bunny hop no modelo do CS: no ar a aceleração só completa `AIR_CAP` m/s na direção apertada.
 *  Por isso W reto não ajuda, e A/D com o mouse girando para o mesmo lado soma velocidade de lado, quadro a quadro. */
export const AIR_CAP = 0.648, AIR_ACCEL = 12;
/** Teto de velocidade horizontal, em relação à corrida da arma na mão. */
export const BHOP_MAX = 1.6;
/** Quadros antes do chão em que o aperto ainda vale, e quadros após o pouso em que só o atrito age. */
export const JUMP_BUFFER = 2, SKID_TICKS = 5;
const FRICTION = 13;

/** `wx, wz`: direção apertada (unitária, ou zero); `wish`: velocidade de corrida atual. */
export function airAccelerate(vel: V3, wx: number, wz: number, wish: number, dt: number) {
  const add = Math.min(wish, AIR_CAP) - (vel.x * wx + vel.z * wz);
  if (add <= 0 || (!wx && !wz)) return;
  const a = Math.min(add, AIR_ACCEL * wish * dt); vel.x += wx * a; vel.z += wz * a;
}
/** Atrito logo após o pouso: a cada quadro come parte do que passa de `floor` (a corrida normal). */
export function skid(vel: V3, floor: number, dt: number) {
  const s = Math.hypot(vel.x, vel.z); if (s <= floor) return;
  const k = (floor + (s - floor) * Math.exp(-FRICTION * dt)) / s; vel.x *= k; vel.z *= k;
}
export function capSpeed(vel: V3, max: number) {
  const s = Math.hypot(vel.x, vel.z); if (s > max) { vel.x *= max / s; vel.z *= max / s; }
}
