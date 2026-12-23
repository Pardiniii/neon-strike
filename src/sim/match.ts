import { Bot, BOT_SKILLS, type Difficulty } from './bots';
import { TeamDeathmatch, type GameMode } from './mode';
import { Radio } from './radio';
import type { ClassId } from './weapons';
import { World, type Command, type GameEvent } from './world';

export const TICK = 1 / 60;
const ALLIES = ['Kaito', 'Nyx', 'Volt', 'Rin'], ENEMIES = ['Hex', 'Razor', 'Sable', 'Jinx', 'Ghoul'];
const START: ClassId[] = ['assault', 'smg', 'sniper', 'shotgun', 'assault'];

/** Partida 5x5: um humano (id 0) e nove bots. A dificuldade vale para os inimigos; aliados jogam sempre no médio. Não depende do navegador. */
export class Match {
  world: World; bots: Bot[] = []; private radio = new Radio();
  constructor(playerClass: ClassId, seed: number, autopilot = false, difficulty: Difficulty = 'normal', mode: GameMode = TeamDeathmatch) {
    const w = (this.world = new World(mode, seed));
    const me = w.addPlayer('VOCÊ', 0, autopilot, playerClass);
    if (autopilot) this.bots.push(new Bot(w, me));
    ALLIES.forEach((n, i) => this.bots.push(new Bot(w, w.addPlayer(n, 0, true, START[i]))));
    ENEMIES.forEach((n, i) => this.bots.push(new Bot(w, w.addPlayer(n, 1, true, START[i]), BOT_SKILLS[difficulty])));
  }
  /** Avança um passo fixo e devolve os eventos gerados. */
  tick(input: Command | null): GameEvent[] {
    const w = this.world, cmds = new Map<number, Command>();
    if (input) cmds.set(0, input);
    for (const b of this.bots) cmds.set(b.me.id, b.think(TICK));
    this.radio.tick(this.bots, w.time);
    w.step(TICK, cmds);
    const ev = w.events; w.events = [];
    for (const b of this.bots) b.hear(ev);
    return ev;
  }
}
