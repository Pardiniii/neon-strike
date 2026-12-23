# Neon Strike

FPS cyberpunk 5x5 contra bots, no navegador. Mata-mata de 5 minutos.

    npm install
    npm run dev      # abre em http://localhost:5173
    npm test         # regras, mapa e partidas completas simuladas
    npm run build    # versão final em dist/

Use Chrome, Edge ou Firefox com teclado e mouse. `?auto` no endereço faz um bot jogar por você.

- `src/sim`: regras, armas (`weapons.ts`), mapa (`map.ts`), bots (`bots.ts`, dificuldade em `BOT_SKILL`). Não depende do navegador.
- `src/client`: visual, som, HUD e controles.
- `docs/design.md`: decisões da primeira versão.

Passada de realismo (`docs/superpowers/specs/2026-12-23-realism-pass-design.md`):

- Menu → "Mira da sniper": **Segurar** (padrão) ou **Alternar** (um clique abre, outro fecha). As outras armas sempre seguram.
- A sniper abre o ferrolho depois de cada tiro; a mira fecha e reabre sozinha no modo Alternar.
- Paredes podem ser atravessadas conforme a arma, o material e a espessura (`src/sim/materials.ts`, `pen` em `weapons.ts`). Marcador de acerto âmbar escuro = tiro que atravessou parede.
- Texturas e sons extras são opcionais: ficam em `public/assets/` listados em `manifest.json`. Sem eles o jogo usa as texturas e sons gerados em código.

## Armas e braços em primeira pessoa
- `src/client/arms.ts`: braço, antebraço, mão e três juntas por dedo; o cotovelo é calculado a partir da mão.
- `src/client/viewanim.ts`: a coreografia (recargas, ferrolho, karambit) em segundos. Para ajustar um gesto, mude as chaves aqui.
- `src/client/guns.ts`: modelos detalhados, só para quem joga. Os bots usam os modelos simples de `models.ts`.
- Escopeta: entra um cartucho por vez e só os que faltam, então recarga parcial é mais curta. **F** gira a karambit no dedo.
- Chuva, poças, reflexo do chão e prédios do fundo foram retirados para sobrar desempenho.

## Bunny hop

Corra, pule, solte o W e, no ar, segure A girando o mouse para a esquerda (ou D para a direita). Alterne o lado a cada pulo e aperte o espaço no instante do pouso. O teto é 1,6x a corrida. As regras ficam em `src/sim/bhop.ts`. No menu há duas opções: pular na roda do mouse e medidor de velocidade.

As pegas das mãos (`src/client/viewanim.ts`) são conferidas contra a malha das armas em `tests/grips.test.ts`.
