import type { Mat } from '../sim/map';

export type SfxKey = 'rifle' | 'smg' | 'sniper' | 'shotgun' | 'pistol' | 'knife' | 'magOut' | 'magIn' | 'bolt' | 'shell' | 'pump';
/** Arquivos opcionais de textura e som. Chave ausente = usar o que o jogo já gera sozinho. */
export interface Manifest { tex: Partial<Record<Mat, string>>; sfx: Partial<Record<SfxKey, string[]>> }

const empty = (): Manifest => ({ tex: {}, sfx: {} });
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Nunca lança: qualquer falha (sem rede, 404, JSON inválido) vira "sem arquivos extras". */
export async function loadManifest(fetcher: typeof fetch = fetch, url = 'assets/manifest.json'): Promise<Manifest> {
  try {
    const r = await fetcher(url);
    if (!r.ok) return empty();
    const j: unknown = await r.json();
    if (!isObj(j)) return empty();
    return { tex: isObj(j.tex) ? (j.tex as Manifest['tex']) : {}, sfx: isObj(j.sfx) ? (j.sfx as Manifest['sfx']) : {} };
  } catch { return empty(); }
}

/** Baixa e decodifica os sons; arquivos que falham são simplesmente pulados. */
export async function loadBuffers(ctx: BaseAudioContext, m: Manifest, fetcher: typeof fetch = fetch, base = 'assets/'): Promise<Map<SfxKey, AudioBuffer[]>> {
  const out = new Map<SfxKey, AudioBuffer[]>();
  await Promise.all((Object.entries(m.sfx) as [SfxKey, string[] | undefined][]).flatMap(([key, files]) => (Array.isArray(files) ? files : []).map(async (f) => {
    try {
      const r = await fetcher(base + f);
      if (!r.ok) return;
      const buf = await ctx.decodeAudioData(await r.arrayBuffer());
      out.set(key, [...(out.get(key) ?? []), buf]);
    } catch { /* arquivo ausente ou inválido */ }
  })));
  return out;
}
