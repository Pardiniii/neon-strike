import type { Bot } from './bots';
import { dist2D, type V3 } from './math';
import type { Player } from './world';

/** Alcance do aviso (m), demora até ele ser ouvido (s) e quantos aliados, no máximo, vão até lá. */
export const CALL_RANGE = 22, CALL_DELAY = 0.6, CALL_MOVERS = 2;
/** Intervalo mínimo entre avisos sobre o mesmo inimigo no mesmo time. */
const REPEAT = 4;

/**
 * Aviso entre aliados: quem viu um inimigo conta onde ele estava a quem está por perto.
 * Cada bot decide se aceita (`Bot.told`); quem está em tiroteio recusa. Avisos não são repassados.
 */
export class Radio {
  private calls: { from: Bot; foe: Player; pos: V3; at: number }[] = [];
  private last = new Map<number, number>();

  tick(bots: Bot[], time: number) {
    for (const b of bots) {
      const foe = b.spotted; b.spotted = null;
      if (!foe || time - (this.last.get(foe.id) ?? -99) < REPEAT) continue;
      this.last.set(foe.id, time); this.calls.push({ from: b, foe, pos: { ...foe.pos }, at: time + CALL_DELAY });
    }
    while (this.calls.length && this.calls[0].at <= time) {
      const { from, foe, pos } = this.calls.shift()!;
      if (!from.me.alive || !foe.alive) continue;
      let movers = 0;
      const near = bots.filter((b) => b !== from && b.me.alive && b.me.team === from.me.team && dist2D(b.me.pos, from.me.pos) < CALL_RANGE);
      near.sort((a, b) => dist2D(a.me.pos, pos) - dist2D(b.me.pos, pos));
      for (const b of near) { const go = movers < CALL_MOVERS; if (b.told(pos, go) && go) movers++; }
    }
  }
}
