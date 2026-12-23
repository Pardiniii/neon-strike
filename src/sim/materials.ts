import type { Mat } from './map';

/** Resistência de cada material a tiros. Valores iniciais; ajustar jogando. */
export interface MaterialDef { blocks: boolean; perMeter?: number; fixed?: number }
export const MATERIALS: Record<Mat, MaterialDef> = {
  facade: { blocks: true }, floor: { blocks: true },
  concrete: { blocks: false, perMeter: 80 }, panel: { blocks: false, perMeter: 40 }, metal: { blocks: false, perMeter: 120 },
  // Chapas finas: o custo não depende do tamanho do bloco
  container: { blocks: false, fixed: 14 }, car: { blocks: false, fixed: 9 }, kiosk: { blocks: false, fixed: 6 }, crate: { blocks: false, fixed: 4 },
};

/** Multiplicador de dano depois de atravessar `thickness` metros de `mat` (0 = bloqueado). */
export function wallPass(pen: number, mat: Mat, thickness: number): number {
  const m = MATERIALS[mat];
  if (m.blocks || pen <= 0) return 0;
  const cost = m.fixed ?? (m.perMeter ?? 0) * Math.max(0, thickness);
  const r = 1 - cost / pen;
  return r < 0.05 ? 0 : Math.min(1, r);
}
