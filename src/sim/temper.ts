import { clamp, type Rng } from './math';
import type { ClassId } from './weapons';

/** Tendência de cada arma: 0 = cauteloso, joga recuado e devagar; 1 = agressivo, avança e persegue. */
const LEAN: Record<ClassId, number> = { sniper: 0.26, assault: 0.5, smg: 0.63, shotgun: 0.73 };

/** Sorteia o temperamento de uma vida. A arma puxa a média, mas a variação é larga: tendência, não regra. */
export const rollTemper = (cls: ClassId, rng: Rng) => clamp(LEAN[cls] + (rng() + rng() - 1) * 0.42, 0, 1);
