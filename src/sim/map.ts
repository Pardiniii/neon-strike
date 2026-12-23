import type { V3 } from './math';

export type Mat = 'facade' | 'concrete' | 'panel' | 'floor' | 'metal' | 'container' | 'crate' | 'kiosk' | 'car';
export interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; mat: Mat; tint: number }
export interface Lamp { x: number; y: number; z: number; color: number; power: number; range: number }
/** Letreiro: centro, normal (nx,nz) e tamanho. Também gera luz. */
export interface Sign { x: number; y: number; z: number; nx: number; nz: number; w: number; h: number; text: string; color: number }
export interface Car { x: number; z: number; color: number; dir: 1 | -1 }

export const HALF_X = 40, HALF_Z = 30;
export const FLOOR2 = 3.5;
/** Volume coberto do prédio (a chuva não entra). */
export const INDOOR = { x0: -20, x1: 20, z0: 12, z1: 30, y1: 7.3 };

const CYAN = 0x18e0ff, PINK = 0xff2a8a, AMBER = 0xff9a30, VIOLET = 0x9a4dff, GREEN = 0x3dffa0, WHITE = 0xcfe4ff;

export interface GameMap { boxes: Box[]; lamps: Lamp[]; signs: Sign[]; cars: Car[]; spawns: [V3[], V3[]]; pois: V3[] }

export function buildMap(): GameMap {
  const boxes: Box[] = [], lamps: Lamp[] = [], signs: Sign[] = [], cars: Car[] = [];
  const add = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, tint = 0xffffff) =>
    boxes.push({ x0, y0, z0, x1, y1, z1, mat, tint });
  /** Adiciona a caixa e sua cópia espelhada: os dois times têm o mesmo terreno. */
  const mir = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, tint = 0xffffff, tint2 = tint) => {
    add(x0, x1, y0, y1, z0, z1, mat, tint);
    add(-x1, -x0, y0, y1, z0, z1, mat, tint2);
  };
  type Hole = [from: number, to: number, lo: number, hi: number];
  const wall = (axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, holes: Hole[], mat: Mat, t = 0.2) => {
    const put = (a: number, b: number, lo: number, hi: number) => {
      if (b - a < 0.01 || hi - lo < 0.01) return;
      if (axis === 'x') add(a, b, lo, hi, at - t, at + t, mat); else add(at - t, at + t, lo, hi, a, b, mat);
    };
    let cur = from;
    for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
      put(cur, a, y0, y1); put(a, b, y0, y0 + lo); put(a, b, y0 + hi, y1); cur = b;
    }
    put(cur, to, y0, y1);
  };
  const mh = (h: Hole): Hole[] => [h, [-h[1], -h[0], h[2], h[3]]];

  // Limites
  add(-41, 41, 0, 9, -31, -30, 'facade'); add(-41, 41, 0, 9, 30, 31, 'facade');
  add(-41, -40, 0, 9, -30, 30, 'facade'); add(40, 41, 0, 9, -30, 30, 'facade');

  // Quarteirão entre o beco e a rua
  mir(-28, -16, 0, 9, -16, -9, 'facade', 0xb8c4e0);
  mir(-11, -2, 0, 9, -16, -9, 'facade', 0xd0c0d8);
  // Proteção das bases
  mir(-30, -29.2, 0, 4, -6, 6, 'concrete');
  mir(-34, -31, 0, 1.1, 13, 13.6, 'concrete');
  mir(-34, -31, 0, 1.1, -13.6, -13, 'concrete');

  // Rua central
  add(-2, 2, 0, 3.2, 0, 3, 'kiosk');
  for (const [x, z, color, dir] of [[-10.5, 4.2, 0x5a1a24, 1], [-18.5, -4.6, 0x2a343e, -1]] as const) {
    for (const s of [1, -1] as const) {
      cars.push({ x: x * s, z, color, dir: (dir * s) as 1 | -1 });
      add(x * s - 2.2, x * s + 2.2, 0, 0.95, z - 0.95, z + 0.95, 'car');
      add(x * s - 1.15, x * s + 1.15, 0.95, 1.42, z - 0.75, z + 0.75, 'car');
    }
  }
  mir(-7, -4, 0, 1.1, -5.3, -4.8, 'concrete');
  mir(-15.5, -12.5, 0, 1.1, 0, 0.5, 'concrete');
  mir(-16.2, -15, 0, 1.2, 8, 9.2, 'crate'); mir(-15, -13.8, 0, 1.2, 8, 9.2, 'crate'); mir(-15.6, -14.4, 1.2, 2.4, 8, 9.2, 'crate');
  mir(-25.5, -23, 0, 2.6, -1, 5, 'container', 0x9a3b20, 0x2a5f7a);
  mir(-6.4, -5.2, 0, 1, 6.2, 7.4, 'crate');

  // Beco norte
  mir(-23, -17, 0, 2.6, -22.5, -20, 'container', 0x2a5f7a, 0x9a3b20);
  mir(-13.5, -11, 0, 2.6, -30, -24, 'container', 0x6a5a20, 0x3b6a40);
  add(-3, 3, 0, 2.6, -24.5, -22, 'container', 0x5a3070);
  mir(-9, -6, 0, 2.5, -18, -16, 'kiosk');
  mir(-7.6, -6.4, 0, 1.2, -27, -25.8, 'crate'); mir(-4.4, -3.2, 0, 1.2, -23.6, -22.4, 'crate');
  mir(-16.6, -15.4, 0, 1.2, -19, -17.8, 'crate');
  mir(-29.2, -26.7, 0, 2.6, -28, -22, 'container', 0x7a2436, 0x24507a);

  // Pátio lateral
  mir(-28, -27.6, 0, 3.2, 10, 15.5, 'concrete');
  mir(-26.5, -24, 0, 1.1, 17, 17.6, 'concrete'); mir(-24.2, -23, 0, 1.2, 24, 25.2, 'crate');

  // Prédio de dois andares
  wall('x', 12, -20, 20, 0, 3.2, [...mh([-12.5, -10, 0, 2.5]), [-1.5, 1.5, 0, 2.5], ...mh([-17.5, -14.5, 1.1, 2.3]), ...mh([-7.5, -4.5, 1.1, 2.3])], 'panel');
  wall('x', 12, -20, 20, FLOOR2, 7, [...mh([-17, -14, 1, 2.4]), ...mh([-11, -8, 1, 2.4]), ...mh([-4.5, -2, 0, 2.5])], 'panel');
  for (const s of [-1, 1]) {
    wall('z', 20 * s, 12.2, 30, 0, 3.2, [[18, 21, 0, 2.5]], 'panel');
    wall('z', 20 * s, 12.2, 30, FLOOR2, 7, [[16, 21, 1, 2.4]], 'panel');
    wall('z', 7 * s, 12.2, 30, 0, 3.2, [[14.5, 17.5, 0, 2.5], [23, 26, 0, 2.5]], 'panel', 0.12);
    wall('z', 7 * s, 12.2, 30, FLOOR2, 7, [[14, 17, 0, 2.5], [23, 26, 0, 2.5]], 'panel', 0.12);
  }
  add(-20.2, 20.2, 3.2, FLOOR2, 11.8, 27, 'floor');
  add(-10, 10, 3.2, FLOOR2, 27, 30, 'floor'); mir(-20.2, -17, 3.2, FLOOR2, 27, 30, 'floor');
  add(-20.2, 20.2, 7, 7.3, 11.8, 30, 'concrete');
  for (let i = 0; i < 14; i++) mir(-17 + i * 0.5, -16.5 + i * 0.5, 0, 0.25 * (i + 1), 27.2, 30, 'metal');
  mir(-16, -10.2, FLOOR2, 4.5, 26.85, 27, 'metal');
  // Sacada sobre a rua, aberta nas pontas
  add(-7, 7, 3.2, FLOOR2, 9.3, 11.8, 'floor'); add(-7, 7, FLOOR2, 4.45, 9.3, 9.42, 'metal');
  mir(-6.9, -6.5, 0, 3.2, 9.4, 9.8, 'metal');
  // Mobília
  add(-3, 3, 0, 1.1, 20.5, 21.4, 'kiosk'); mir(-4.2, -3.2, 0, 2.2, 27.5, 30, 'metal');
  mir(-15.2, -13.8, 0, 1.2, 20, 21.4, 'crate'); mir(-15, -13.8, 1.2, 2.3, 20.1, 21.3, 'crate');
  mir(-10.4, -9.2, 0, 1.2, 24, 25.2, 'crate'); mir(-18.6, -17.4, 0, 1.2, 14, 15.2, 'crate');
  mir(-3.6, -2.6, FLOOR2, 5.7, 18, 22, 'metal'); mir(-14.5, -11.5, FLOOR2, 4.6, 18.5, 19.5, 'kiosk');
  mir(-18.6, -17.4, FLOOR2, 4.7, 23, 24.2, 'crate'); add(-1.2, 1.2, FLOOR2, 4.6, 26, 27, 'kiosk');

  // Letreiros: a luz de cada um é assada no cenário
  const sign = (x: number, y: number, z: number, nx: number, nz: number, w: number, h: number, text: string, color: number) =>
    signs.push({ x, y, z, nx, nz, w, h, text, color });
  sign(-22, 5.4, -8.9, 0, 1, 7, 1.8, 'ネオン NEON', CYAN); sign(22, 5.4, -8.9, 0, 1, 7, 1.8, '夜市 NIGHT', PINK);
  sign(-6.5, 5.8, -8.9, 0, 1, 5.5, 2, 'RAMEN', AMBER); sign(6.5, 5.8, -8.9, 0, 1, 5.5, 2, 'サイバー', VIOLET);
  sign(-22, 5, -16.1, 0, -1, 5, 1.6, 'HOTEL', PINK); sign(22, 5, -16.1, 0, -1, 5, 1.6, '電脳 24H', CYAN);
  sign(-6.5, 4.6, -16.1, 0, -1, 4, 1.4, 'BAR 07', GREEN); sign(6.5, 4.6, -16.1, 0, -1, 4, 1.4, 'PARTS', AMBER);
  sign(0, 5.6, -29.9, 0, 1, 9, 2.4, '新東京 SECTOR 9', VIOLET);
  sign(-14, 5.9, 11.7, 0, -1, 4.6, 1.2, 'KAIDA', CYAN); sign(14, 5.9, 11.7, 0, -1, 4.6, 1.2, 'KAIDA', PINK);
  sign(-39.9, 5.5, 0, 1, 0, 9, 2.6, 'BASE 青', CYAN); sign(39.9, 5.5, 0, -1, 0, 9, 2.6, 'BASE 赤', PINK);
  sign(-39.9, 5, 21, 1, 0, 5, 1.8, 'クラブ', VIOLET); sign(39.9, 5, 21, -1, 0, 5, 1.8, 'クラブ', AMBER);
  sign(-20.3, 5.9, 25, -1, 0, 4, 1.4, 'データ', AMBER); sign(20.3, 5.9, 25, 1, 0, 4, 1.4, 'データ', GREEN);
  sign(-39.9, 5, -21, 1, 0, 5, 1.8, 'SYNTH', PINK); sign(39.9, 5, -21, -1, 0, 5, 1.8, 'SYNTH', CYAN);
  sign(0, 2.3, 3.03, 0, 1, 3.4, 1.1, 'たこ焼き', AMBER); sign(0, 2.3, -0.03, 0, -1, 3.4, 1.1, 'たこ焼き', CYAN);
  sign(-7.5, 1.9, -18.03, 0, -1, 2.6, 0.8, '薬 MED', GREEN); sign(7.5, 1.9, -18.03, 0, -1, 2.6, 0.8, 'CHIPS', PINK);
  for (const s of signs) lamps.push({ x: s.x + s.nx * 0.9, y: s.y, z: s.z + s.nz * 0.9, color: s.color, power: 3 + s.w * s.h * 0.75, range: 19 });

  // Luminárias internas e do beco
  for (const s of [-1, 1]) {
    for (const [x, y, z, c, p] of [
      [13.5, 2.9, 16, WHITE, 5], [13.5, 2.9, 24, s < 0 ? CYAN : PINK, 6], [13.5, 6.6, 16, s < 0 ? VIOLET : AMBER, 6], [13.5, 6.6, 24, WHITE, 5],
      [12, 4.5, -22, AMBER, 7], [34, 5, 12, WHITE, 7], [34, 5, -12, WHITE, 7], [24, 4.5, 21, WHITE, 6], [13.5, 5, -10, VIOLET, 7],
    ] as const) lamps.push({ x: x * s, y, z, color: c, power: p, range: 13 });
  }
  lamps.push({ x: 0, y: 2.9, z: 17, color: AMBER, power: 6, range: 13 }, { x: 0, y: 2.9, z: 25, color: PINK, power: 5, range: 13 },
    { x: 0, y: 6.6, z: 16, color: CYAN, power: 6, range: 13 }, { x: 0, y: 6.6, z: 24, color: WHITE, power: 5, range: 13 });

  const side = (s: number): V3[] => [[36, -25], [37, -17], [35, -9], [37, -3], [37, 4], [35, 10], [37, 18], [36, 25], [32, -18], [32, 18]]
    .map(([x, z]) => ({ x: x * s, y: 0, z }));
  const pois: V3[] = [];
  for (const s of [-1, 1]) for (const [x, y, z] of [
    [26, 0, 8], [13.5, 0, 3], [13.5, 0, -13], [20, 0, -26], [14, 0, -20], [5, 0, -20], [24, 0, 20], [16, 0, 17], [9, 0, 21],
    [15, FLOOR2, 14], [9, FLOOR2, 20], [4, FLOOR2, 10.5], [5, FLOOR2, 24], [8, 0, -2], [22, 0, 0], [5, 0, 15],
  ]) pois.push({ x: x * s, y, z });
  return { boxes, lamps, signs, cars, spawns: [side(-1), side(1)], pois };
}
