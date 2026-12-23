import { clamp, lerp } from './math';

export type ClassId = 'assault' | 'smg' | 'sniper' | 'shotgun';
export type WeaponId = 'rifle' | 'smg' | 'sniper' | 'shotgun' | 'pistol' | 'knife';
export type BodyPart = 'head' | 'torso' | 'legs';

export interface WeaponDef {
  id: WeaponId; name: string;
  damage: number; pellets: number; head: number; legs: number;
  /** Distâncias (m) em que o dano começa e termina de cair, e o mínimo. */
  falloff: [number, number, number];
  rpm: number; auto: boolean; mag: number; reserve: number; reload: number;
  /** Abertura da mira em radianos: parado, somada ao correr, somada no ar. */
  spread: number; spreadMove: number; spreadAir: number;
  bloom: number; bloomMax: number;
  /** Mirando com o botão direito: fator de abertura e zoom. */
  aimSpread: number; zoom: number;
  recoil: number; recoilSide: number;
  mobility: number; range: number;
  /** Potência de perfuração (ver materials.ts). */
  pen: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  rifle: { id: 'rifle', name: 'KR-47 RONIN', damage: 34, pellets: 1, head: 3.4, legs: 0.75, falloff: [25, 60, 0.75], rpm: 600, auto: true, mag: 30, reserve: 90, reload: 2.3, spread: 0.003, spreadMove: 0.055, spreadAir: 0.13, bloom: 0.0022, bloomMax: 0.018, aimSpread: 0.65, zoom: 1.3, recoil: 0.0085, recoilSide: 0.0035, mobility: 0.94, range: 200, pen: 22 },
  smg: { id: 'smg', name: 'MX-9 VIPER', damage: 23, pellets: 1, head: 2.5, legs: 0.8, falloff: [12, 35, 0.55], rpm: 850, auto: true, mag: 32, reserve: 128, reload: 1.9, spread: 0.007, spreadMove: 0.02, spreadAir: 0.08, bloom: 0.0016, bloomMax: 0.018, aimSpread: 0.7, zoom: 1.2, recoil: 0.0055, recoilSide: 0.003, mobility: 0.94, range: 150, pen: 12 },
  sniper: { id: 'sniper', name: 'LR-50 ORACLE', damage: 115, pellets: 1, head: 3, legs: 0.7, falloff: [100, 200, 1], rpm: 48, auto: false, mag: 5, reserve: 25, reload: 3, spread: 0.045, spreadMove: 0.08, spreadAir: 0.2, bloom: 0, bloomMax: 0, aimSpread: 0.01, zoom: 4, recoil: 0.045, recoilSide: 0.006, mobility: 0.86, range: 300, pen: 40 },
  shotgun: { id: 'shotgun', name: 'SG-12 BREAKER', damage: 14, pellets: 9, head: 1.6, legs: 0.8, falloff: [7, 22, 0.25], rpm: 75, auto: false, mag: 7, reserve: 28, reload: 2.7, spread: 0.042, spreadMove: 0.018, spreadAir: 0.05, bloom: 0, bloomMax: 0, aimSpread: 0.8, zoom: 1.15, recoil: 0.035, recoilSide: 0.008, mobility: 0.94, range: 60, pen: 3 },
  pistol: { id: 'pistol', name: 'P-9 GHOST', damage: 27, pellets: 1, head: 3.8, legs: 0.75, falloff: [15, 40, 0.6], rpm: 360, auto: false, mag: 13, reserve: 52, reload: 1.5, spread: 0.004, spreadMove: 0.028, spreadAir: 0.09, bloom: 0.008, bloomMax: 0.03, aimSpread: 0.75, zoom: 1.15, recoil: 0.012, recoilSide: 0.004, mobility: 1.10, range: 120, pen: 10 },
  knife: { id: 'knife', name: 'KARAMBIT', damage: 50, pellets: 1, head: 1, legs: 1, falloff: [9, 10, 1], rpm: 150, auto: true, mag: 0, reserve: 0, reload: 0, spread: 0, spreadMove: 0, spreadAir: 0, bloom: 0, bloomMax: 0, aimSpread: 1, zoom: 1, recoil: 0, recoilSide: 0, mobility: 1.28, range: 2.1, pen: 0 },
};

export interface ClassDef { id: ClassId; name: string; primary: WeaponId; desc: string }
export const CLASSES: ClassDef[] = [
  { id: 'assault', name: 'ASSALTO', primary: 'rifle', desc: 'Equilibrado. Forte a média distância.' },
  { id: 'smg', name: 'INVASOR', primary: 'smg', desc: 'Rápido. Ainda preciso em movimento.' },
  { id: 'sniper', name: 'ATIRADOR', primary: 'sniper', desc: 'Um tiro no peito mata. Lento de perto.' },
  { id: 'shotgun', name: 'DEMOLIDOR', primary: 'shotgun', desc: 'Devastador a curta distância.' },
];
export const classById = (id: ClassId) => CLASSES.find((c) => c.id === id)!;

export function damageAt(w: WeaponDef, part: BodyPart, distance: number): number {
  const [a, b, min] = w.falloff;
  const mult = part === 'head' ? w.head : part === 'legs' ? w.legs : 1;
  return w.damage * mult * lerp(1, min, clamp((distance - a) / (b - a), 0, 1));
}

export interface SpreadState { speed: number; airborne: boolean; crouch: number; aiming: boolean; bloom: number }
export const RUN_SPEED = 5.4;
export function spreadOf(w: WeaponDef, s: SpreadState): number {
  const moving = clamp((s.speed / RUN_SPEED - 0.12) / 0.75, 0, 1);
  const still = w.spread * (s.aiming ? w.aimSpread : 1) * lerp(1, 0.7, s.crouch);
  return still + s.bloom + moving * w.spreadMove + (s.airborne ? w.spreadAir : 0);
}

/** Tempo de recarga em segundos. A escopeta entra um cartucho por vez, então depende de quantos (`n`) faltam. */
export const reloadTime = (def: WeaponDef, n: number): number => (def.id === 'shotgun' ? def.reload - (def.mag - n) * 0.25 : def.reload);
