import { TICK } from '../src/sim/match';
import { TeamDeathmatch } from '../src/sim/mode';
import type { ClassId } from '../src/sim/weapons';
import { idleCommand, World, type Command } from '../src/sim/world';

/** Roda `secs` segundos mandando o mesmo comando ao jogador `id`. */
export const run = (w: World, id: number, c: Partial<Command>, secs: number) => {
  for (let i = 0; i < Math.round(secs * 60); i++) w.step(TICK, new Map([[id, { ...idleCommand(c.yaw), ...c }]]));
};
/** Dois jogadores de times opostos, a 10 m de distância, sem proteção de spawn. */
export const duel = (cls: ClassId = 'assault') => {
  const w = new World(TeamDeathmatch, 3);
  const a = w.addPlayer('a', 0, false, cls), b = w.addPlayer('b', 1, false, 'assault');
  a.pos = { x: -36, y: 0, z: -10 }; b.pos = { x: -36, y: 0, z: -20 }; a.protectT = b.protectT = 0; a.switchT = 0;
  return { w, a, b };
};
