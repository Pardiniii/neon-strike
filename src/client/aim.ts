import type { WeaponId } from '../sim/weapons';

export type AimMode = 'hold' | 'toggle';

/** Decide se o jogador quer mirar. A simulação só recebe esse booleano. */
export class AimInput {
  private held = false; private latched = false;
  constructor(public mode: AimMode = 'hold') {}
  press(weapon: WeaponId) {
    this.held = true;
    if (this.mode === 'toggle' && weapon === 'sniper') this.latched = !this.latched;
  }
  release() { this.held = false; }
  /** Troca de arma, recarga, morte ou renascimento. */
  reset() { this.latched = false; }
  want(weapon: WeaponId): boolean {
    return weapon === 'sniper' && this.mode === 'toggle' ? this.latched : this.held;
  }
}
