import { describe, expect, it } from 'vitest';
import type { Box } from '../src/sim/map';
import { floorMat } from '../src/sim/physics';
import { Sound } from '../src/client/audio';
import { muffleHz, tailGains } from '../src/client/reverb';
import { loadBuffers, loadManifest } from '../src/client/samples';

describe('camadas de tiro por distância', () => {
  it('ganhos ficam entre 0 e 1', () => {
    for (const d of [0, 5, 20, 60, 200]) { const g = tailGains(d); for (const x of [g.close, g.tail]) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); } }
  });
  it('de longe o tiro seco enfraquece e o eco aumenta', () => {
    expect(tailGains(5).close).toBeGreaterThanOrEqual(tailGains(60).close);
    expect(tailGains(5).tail).toBeLessThanOrEqual(tailGains(60).tail);
  });
});

describe('abafamento por parede', () => {
  it('sem parede o som passa inteiro; cada parede corta mais', () => {
    expect(muffleHz(0)).toBe(18000);
    expect(muffleHz(1)).toBeLessThan(muffleHz(0));
    expect(muffleHz(2)).toBeLessThan(muffleHz(1));
  });
});

describe('arquivos ausentes ou quebrados', () => {
  const none = { tex: {}, sfx: {} };
  it('rede fora do ar → manifesto vazio', async () => { expect(await loadManifest(async () => { throw new Error('offline'); })).toEqual(none); });
  it('404 → manifesto vazio', async () => { expect(await loadManifest((async () => ({ ok: false, status: 404, json: async () => ({}) })) as unknown as typeof fetch)).toEqual(none); });
  it('resposta que não é JSON (ex.: página do servidor) → manifesto vazio', async () => {
    expect(await loadManifest((async () => ({ ok: true, json: async () => { throw new SyntaxError('Unexpected token <'); } })) as unknown as typeof fetch)).toEqual(none);
  });
  it('manifesto com formato errado → manifesto vazio', async () => {
    expect(await loadManifest((async () => ({ ok: true, json: async () => ({ tex: 5, sfx: 'x' }) })) as unknown as typeof fetch)).toEqual(none);
  });
  it('manifesto válido é repassado', async () => {
    const m = await loadManifest((async () => ({ ok: true, json: async () => ({ tex: { concrete: 'tex/c.jpg' }, sfx: { rifle: ['sfx/r1.ogg'] } }) })) as unknown as typeof fetch);
    expect(m.tex.concrete).toBe('tex/c.jpg'); expect(m.sfx.rifle).toEqual(['sfx/r1.ogg']);
  });
  it('falha ao baixar um som → mapa vazio, sem lançar', async () => {
    const ctx = { decodeAudioData: async () => { throw new Error('x'); } } as unknown as BaseAudioContext;
    const map = await loadBuffers(ctx, { tex: {}, sfx: { rifle: ['sfx/a.ogg'] } }, async () => { throw new Error('offline'); });
    expect(map.size).toBe(0);
  });
  it('arquivo que não decodifica é pulado', async () => {
    const ctx = { decodeAudioData: async () => { throw new Error('bad data'); } } as unknown as BaseAudioContext;
    const f = (async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })) as unknown as typeof fetch;
    expect((await loadBuffers(ctx, { tex: {}, sfx: { rifle: ['sfx/a.ogg'] } }, f)).size).toBe(0);
  });
});

describe('áudio bloqueado ou indisponível', () => {
  it('nenhum método lança sem start()', () => {
    const s = new Sound();
    expect(() => { s.shot('rifle', null); s.shot('sniper', { x: 1, y: 1, z: 1 }, 2); s.step(null); s.step({ x: 0, y: 0, z: 0 }, 'metal'); s.foley('bolt', null); s.reload(null, 2); s.land(null); s.click(); s.hit(true); s.kill(); s.hurt(); s.beep(); s.listener({ x: 0, y: 0, z: 0 }, 0); s.volume = 0.3; s.suspend(); }).not.toThrow();
  });
});

describe('material do piso', () => {
  const box = (mat: Box['mat'], y1: number): Box => ({ x0: 0, x1: 4, z0: 0, z1: 4, y0: 0, y1, mat, tint: 0 });
  it('sobre um contêiner devolve container', () => expect(floorMat([box('container', 2.6)], 2, 2, 2.7)).toBe('container'));
  it('fora de qualquer bloco é chão', () => expect(floorMat([box('container', 2.6)], 9, 9, 2.7)).toBe('ground'));
  it('ignora blocos mais altos que o pé', () => expect(floorMat([box('container', 2.6)], 2, 2, 0.1)).toBe('ground'));
});
