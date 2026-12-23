import { describe, expect, it } from 'vitest';
import { AimInput } from '../src/client/aim';

describe('mira da sniper', () => {
  it('segurar: só mira enquanto o botão está apertado', () => {
    const a = new AimInput('hold');
    a.press('sniper'); expect(a.want('sniper')).toBe(true);
    a.release(); expect(a.want('sniper')).toBe(false);
  });
  it('alternar: um clique liga, outro desliga', () => {
    const a = new AimInput('toggle');
    a.press('sniper'); a.release(); expect(a.want('sniper')).toBe(true);
    a.press('sniper'); a.release(); expect(a.want('sniper')).toBe(false);
  });
  it('outras armas sempre seguram, mesmo no modo alternar', () => {
    const a = new AimInput('toggle');
    a.press('rifle'); expect(a.want('rifle')).toBe(true);
    a.release(); expect(a.want('rifle')).toBe(false);
  });
  it('reset desliga a mira alternada (trocar de arma, recarregar, morrer)', () => {
    const a = new AimInput('toggle');
    a.press('sniper'); a.release(); a.reset();
    expect(a.want('sniper')).toBe(false);
  });
  it('mira alternada não vaza para o fuzil nem volta ao reabrir a sniper', () => {
    const a = new AimInput('toggle');
    a.press('sniper'); a.release(); a.reset();
    expect(a.want('rifle')).toBe(false);
    expect(a.want('sniper')).toBe(false);
  });
  it('alternar ligado continua ligado durante o ciclo do ferrolho', () => {
    const a = new AimInput('toggle');
    a.press('sniper'); a.release();
    // a simulação fecha a mira sozinha; o desejo do jogador não muda
    expect(a.want('sniper')).toBe(true);
    expect(a.want('sniper')).toBe(true);
  });
});
