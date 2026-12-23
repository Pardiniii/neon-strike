import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { photoTextures } from '../src/client/textures';

describe('texturas fotográficas', () => {
  it('sem arquivos listados, nada é carregado', async () => { expect(await photoTextures({}, async () => { throw new Error('não deveria chamar'); })).toEqual({}); });
  it('falha de rede ou 404 em uma textura a deixa de fora e mantém as outras', async () => {
    const load = async (url: string) => { if (url.includes('bad')) throw new Error('404'); return new THREE.Texture(); };
    const r = await photoTextures({ concrete: 'tex/ok.jpg', metal: 'tex/bad.jpg' }, load);
    expect(Object.keys(r)).toEqual(['concrete']);
  });
  it('textura carregada fica em sRGB e repete', async () => {
    const t = (await photoTextures({ crate: 'tex/c.jpg' }, async () => new THREE.Texture())).crate!;
    expect(t.colorSpace).toBe(THREE.SRGBColorSpace); expect(t.wrapS).toBe(THREE.RepeatWrapping); expect(t.wrapT).toBe(THREE.RepeatWrapping);
  });
  it('valor que não é texto no manifesto é ignorado', async () => {
    const r = await photoTextures({ concrete: 5 as unknown as string }, async () => new THREE.Texture());
    expect(r).toEqual({});
  });
});
