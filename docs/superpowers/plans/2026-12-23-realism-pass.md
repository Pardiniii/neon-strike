# Passada de realismo, animações e som: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Subir um degrau em realismo de armas, animações, sons e texturas do Neon Strike, com perfuração de paredes, karambit, ciclo do ferrolho da sniper e opção de mira alternada, sem perder fluidez.

**Architecture:** A simulação (`src/sim`) ganha velocidades novas, ciclo da sniper e perfuração, tudo testável sem navegador. O cliente (`src/client`) ganha funções puras de pose (`anim.ts`) usadas pelo desenho, carregamento opcional de arquivos de som e textura (se faltarem, o jogo usa o que já existe) e a lógica de mira alternada (`aim.ts`).

**Tech Stack:** TypeScript, Three.js, Vite, Vitest, Web Audio.

**Spec:** `docs/superpowers/specs/2026-12-23-realism-pass-design.md` (e `docs/design.md` da primeira versão).

## Global Constraints

- Manter 60 quadros por segundo em placa integrada; no máximo 15 MB de arquivos novos e +3 s de carregamento.
- Só arquivos CC0 (ou livres sem atribuição obrigatória), com crédito em `docs/credits.md`. **Nenhum download sem o dono do projeto autorizar a lista (nome, origem, tamanho).**
- Velocidade = `RUN_SPEED (5,4) × mobility`: fuzil, SMG e escopeta 0,94 (5,1 m/s); sniper 0,86 (4,6); pistola 1,10 (5,9); faca 1,28 (6,9).
- Faca: 150 golpes/min (0,4 s); dano e facada nas costas (100) inalterados.
- Sniper: tempo entre tiros inalterado (1,25 s); durante ele a mira fica fechada na simulação.
- Mira da sniper: opção "Segurar" (padrão) ou "Alternar", salva no navegador; as outras armas sempre seguram. A mira alternada cai ao trocar de arma, recarregar ou morrer.
- Perfuração: até duas paredes por tiro; fachada, chão e teto impenetráveis; escopeta (por bago) e faca não perfuram.
- A recarga da escopeta continua sem poder ser interrompida; a luz do mapa continua pré-calculada.
- A simulação não importa nada de `src/client` nem do navegador. Comandos continuam só com `aim: boolean`.
- Todo texto visível ao jogador em português.

## Review Focus

1. Tiro que passa raspando num canto de bloco (espessura quase 0): multiplicador de dano ≈ 1, nunca `NaN` nem negativo. Teste na Tarefa 3.
2. Atirador encostado na parede ou dentro do alcance do próprio abrigo: o tiro não é bloqueado pela cobertura atrás dele nem perfura "para trás". Teste na Tarefa 3.
3. Mira alternada da sniper ligada ao morrer, trocar de arma, recarregar ou renascer: volta desligada; e ligada durante o ciclo do ferrolho: reabre sozinha depois. Testes na Tarefa 4.
4. Arquivos de som ou textura ausentes, com erro 404 ou sem rede: o jogo inicia normalmente com os sons e texturas atuais, sem erro no console. Testes nas Tarefas 6 e 7.
5. Navegador com áudio bloqueado ou arquivo que não decodifica: disparar, recarregar ou andar nunca lança exceção. Teste na Tarefa 6.

## Paralelismo (para quem executa)

Tarefas que tocam `src/client/main.ts` (3b, 4, 6b, 10) rodam **em sequência**. Grupos que não compartilham arquivos podem rodar ao mesmo tempo, depois da Tarefa 2:

- Grupo A (simulação): Tarefa 3 (`world.ts`, `physics.ts`, `weapons.ts`, `materials.ts`)
- Grupo B (som): Tarefas 5 → 6 (`audio.ts`, `samples.ts`, `reverb.ts`). Atenção: a Tarefa 6 também edita `physics.ts` e `world.ts` (passos por material), então esses dois arquivos só são tocados **depois** que a Tarefa 3 terminar.
- Grupo C (textura): Tarefa 7 (`textures.ts`, `level.ts`), depois das Tarefas 5 e 6 (usa `Manifest` de `samples.ts`)
- Grupo D (animação): Tarefas 8 → 9 (`anim.ts`, `models.ts`), depois a Tarefa 10 na sequência principal

---

### Task 1: Velocidades por arma e cadência da faca

**Files:**
- Modify: `src/sim/weapons.ts`
- Create: `tests/weapons.test.ts`

**Interfaces:**
- Produces: `WEAPONS[id].mobility` com os valores do spec; `WEAPONS.knife.rpm === 150`.

- [ ] **Step 1: Commit base.** O repositório ainda não tem commits: `git add -A && git commit -m "primeira versão jogável do Neon Strike"` (excluindo `node_modules` e `dist`, já no `.gitignore`).
- [ ] **Step 2: Write the failing test** em `tests/weapons.test.ts`:
  - `velocidade por arma`: `RUN_SPEED * WEAPONS[id].mobility` ≈ 5,08 para `rifle`, `smg`, `shotgun`; ≈ 4,64 para `sniper`; ≈ 5,94 para `pistol`; ≈ 6,91 para `knife` (`toBeCloseTo(x, 1)`).
  - `ordem principal < pistola < faca`: para as quatro classes (`CLASSES`), velocidade da principal < pistola < faca, com diferença ≥ 0,5 m/s entre principal e pistola e ≥ 0,5 entre pistola e faca.
  - `faca a 0,4 s`: `60 / WEAPONS.knife.rpm` ≈ 0,4.
- [ ] **Step 3: Run:** `npx vitest run tests/weapons.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** em `weapons.ts`: ajustar `mobility` (rifle 0.94, smg 0.94, shotgun 0.94, sniper 0.86, pistol 1.10, knife 1.28) e `knife.rpm = 150`.
- [ ] **Step 5: Run:** `npx vitest run`. Expected: todos passam (incluindo a partida simulada, que continua equilibrada dentro de 30%).
- [ ] **Step 6: Commit** `ajusta velocidades por arma e cadência da faca`.

### Task 2: Ciclo do ferrolho da sniper na simulação

**Files:**
- Modify: `src/sim/world.ts`
- Test: `tests/weapons.test.ts`

**Interfaces:**
- Produces: `World.cycleProgress(p: Player): number` (0 logo após o tiro, 1 pronto; sempre 1 para armas que não são a sniper). Na sniper, `p.aiming` é `false` enquanto `p.cooldown > 0`.

- [ ] **Step 1: Write the failing tests** (reusar o auxiliar `duel()` de `tests/sim.test.ts`, extraindo-o para `tests/helpers.ts`):
  - `sniper fecha a mira no ciclo`: jogador com classe `sniper`, `aim: true` mantido; dispara uma vez; no passo seguinte `aiming === false` e `cycleProgress < 0.1`; após 1,3 s (`run`) `aiming === true` e `cycleProgress === 1`.
  - `outras armas mantêm a mira`: com `assault`, dispara com `aim: true`; `aiming` continua `true`.
- [ ] **Step 2: Run** e confirmar que falha.
- [ ] **Step 3: Implement** em `stepPlayer`: `p.aiming` também exige `!(def.id === 'sniper' && p.cooldown > 0)`; adicionar `cycleProgress` conforme a assinatura (`1 - cooldown / (60 / rpm)` para a sniper, limitado a 0..1).
- [ ] **Step 4: Run** `npx vitest run`. Expected: passam.
- [ ] **Step 5: Commit** `sniper fecha a mira durante o ciclo do ferrolho`.

### Task 3: Perfuração de paredes

**Files:**
- Create: `src/sim/materials.ts`, `tests/penetration.test.ts`
- Modify: `src/sim/physics.ts`, `src/sim/weapons.ts`, `src/sim/world.ts`

**Interfaces:**
- Produces:
  - `materials.ts`: `interface MaterialDef { blocks: boolean; perMeter?: number; fixed?: number }`; `MATERIALS: Record<Mat, MaterialDef>`; `wallPass(pen: number, mat: Mat, thickness: number): number` (multiplicador de dano de 0 a 1; 0 = bloqueado).
  - `physics.ts`: `interface Slab { t0: number; t1: number; n0: V3; n1: V3; box: Box }`; `raySlab(o: V3, d: V3, b: BoxLike, max: number): Slab | null` (entrada, saída e normais); `raycastAll(boxes: Box[], o: V3, d: V3, max: number): Slab[]` ordenado por `t0`.
  - `WeaponDef.pen: number`.
  - `GameEvent` `shot`: cada item de `hits` ganha `exit?: boolean`; evento `hit` ganha `through: boolean`.
- Consumes: `rayBox`, `Box`, `Mat` existentes.

Tabela de valores (decididos aqui; ajustáveis jogando): `pen`: sniper 40, rifle 22, smg 12, pistola 10, escopeta 3, faca 0. Materiais: `facade` e `floor` bloqueiam; `concrete` 80 por metro; `panel` 40 por metro; `metal` 120 por metro; custos fixos (independentes do caminho): `container` 14, `car` 9, `kiosk` 6, `crate` 4. Multiplicador = `max(0, 1 − custo / pen)`; resultado < 0,05 conta como 0.

- [ ] **Step 1: Write the failing tests** em `tests/penetration.test.ts`:
  - `wallPass`: facade → 0 para qualquer `pen`; concreto 0,4 m: sniper ≈ 0,2, fuzil 0; painel 0,4 m: fuzil ≈ 0,27, pistola 0, sniper ≈ 0,6; caixa: pistola ≈ 0,6, escopeta 0; `pen` 0 → 0; **raspão**: `wallPass(22, 'concrete', 0.0001)` ≈ 1 e nunca `NaN`.
  - `raySlab`: caixa unitária atravessada de frente dá `t1 - t0 ≈ 1`, `n0` oposta à direção do raio e `n1` na direção do raio; raio que não toca → `null`.
  - Em `World` com mapa mínimo montado no teste (`boxes` à mão; `spawns`, `lamps`, `signs`, `cars`, `pois` vazios ou mínimos), atirador e alvo alinhados com um bloco `panel` de 0,4 m no meio:
    - fuzil: o alvo perde ≈ 27% do dano que perderia sem parede (±2%) e `hit.through === true`;
    - pistola e SMG: alvo ileso;
    - três blocos `crate` seguidos com sniper: o terceiro bloqueia (alvo ileso); dois blocos: leva dano reduzido pelos dois multiplicadores;
    - bloco `facade` com sniper: alvo ileso;
    - `hits` do evento `shot` contém um item com `exit: true` por parede atravessada.
  - **Atirador encostado:** atirador colado numa caixa atrás dele, atirando para frente, não sofre bloqueio nem perfuração para trás (alvo na frente leva dano pleno).
  - Escopeta contra `crate` e faca contra `panel`: nada atravessa.
- [ ] **Step 2: Run** `npx vitest run tests/penetration.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `materials.ts` e `raySlab`/`raycastAll` em `physics.ts` (reaproveitar a lógica de `rayBox`, devolvendo também a saída e as normais; o chão `y = 0` continua tratado como parede impenetrável fora de `raycastAll`).
- [ ] **Step 4: Implement** o laço de tiro em `World.shoot`: para cada bago, até 3 segmentos (uma parede inicial + até duas atravessadas). Em cada segmento, procurar vítimas antes da próxima parede; se achar, dano = `damageAt(w, part, distânciaTotal) × multiplicador acumulado` e parar. Senão, se `wallPass` > 0, acumular o multiplicador, avançar a origem para a saída (+ 1 mm) e registrar entrada e saída em `hits`; senão parar. Ignorar boxes cuja entrada `t0` seja negativa ou cuja origem esteja dentro delas.
- [ ] **Step 5: Run** `npx vitest run`. Expected: todos passam, e a partida simulada continua equilibrada (diferença < 30%).
- [ ] **Step 6: Commit** `perfuração de paredes por material e espessura`.

### Task 3b: Perfuração no cliente

**Files:**
- Modify: `src/client/main.ts`, `src/client/hud.ts`

**Interfaces:**
- Consumes: `hit.through`, `hits[i].exit` da Tarefa 3.

- [ ] **Step 1: Implement** em `handle` (`main.ts`): para itens com `exit`, faíscas e marca de bala também na saída (reaproveitar `fx.sparks` e `fx.decal`); traçador desenhado só até a primeira entrada e retomado da última saída até o fim. Em `hud.ts`, `mark(kill, head, through = false)`: cor âmbar escura (`#ffb35a` com opacidade menor) quando `through`.
- [ ] **Step 2: Verify** `npx tsc --noEmit` sem erros e, no navegador (`?auto`), nenhum erro no console durante 30 s de partida.
- [ ] **Step 3: Commit** `mostra perfurações no cliente`.

### Task 4: Mira da sniper: segurar ou alternar

**Files:**
- Create: `src/client/aim.ts`, `tests/aim.test.ts`
- Modify: `index.html`, `src/client/style.css`, `src/client/main.ts`

**Interfaces:**
- Produces: `type AimMode = 'hold' | 'toggle'`; `class AimInput { mode: AimMode; constructor(mode?: AimMode); press(weapon: WeaponId): void; release(): void; reset(): void; want(weapon: WeaponId): boolean }`.

- [ ] **Step 1: Write the failing tests** em `tests/aim.test.ts`:
  - `segurar`: sniper, `press` → `want('sniper')` true; `release` → false.
  - `alternar`: sniper, `press`+`release` → true; novo `press`+`release` → false.
  - `outras armas ignoram a opção`: em `toggle` com `rifle`, `press` → true; `release` → false.
  - `reset` desliga a mira alternada: depois de ligar na sniper, `reset()` → `want('sniper')` false.
  - **Troca de arma:** ligada na sniper, `reset()` e `want('rifle')` → false; e ao voltar à sniper, `want('sniper')` → false.
- [ ] **Step 2: Run** e ver falhar.
- [ ] **Step 3: Implement** `aim.ts` (estado: `held: boolean`, `latched: boolean`; `want` usa `latched` só para `weapon === 'sniper'` em `toggle`).
- [ ] **Step 4: Implement** o botão: em `index.html`, dentro de `#opts`, `<label>Mira da sniper <button id="aimmode" type="button">Segurar</button></label>`; estilo no `style.css` igual aos controles atuais. Em `main.ts`: ler/gravar `store` com a chave `aim` (padrão `hold`); o botão alterna o texto entre "Segurar" e "Alternar"; `mousedown`/`mouseup` do botão 2 chamam `press`/`release` em vez de mexer em `mouse.r`; `command()` usa `c.aim = aimInput.want(match.world.weaponId(me))`; `aimInput.reset()` nos eventos `switch` (id 0), `reload` (id 0), `kill` com `to === 0` e `spawn` (id 0).
- [ ] **Step 5: Verify** no navegador: com "Alternar", clique direito liga a luneta e outro clique desliga; recarregar desliga; depois do tiro da sniper a mira reabre sozinha quando o ferrolho termina (se estava ligada). Com "Segurar", comportamento como hoje.
- [ ] **Step 6: Commit** `opção de mira da sniper: segurar ou alternar`.

### Task 5: Fontes e arquivos de som e textura (com autorização)

**Files:**
- Create: `public/assets/manifest.json`, `docs/credits.md`, `public/assets/tex/*.jpg`, `public/assets/sfx/*` (após autorização)

**Interfaces:**
- Produces: `public/assets/manifest.json` no formato `{ "tex": { "<Mat>": "tex/<arquivo>.jpg" }, "sfx": { "<SfxKey>": ["sfx/<arquivo>.ogg"] } }`, onde `Mat` é o tipo de `src/sim/map.ts` e `SfxKey` é `'rifle' | 'smg' | 'sniper' | 'shotgun' | 'pistol' | 'knife' | 'magOut' | 'magIn' | 'bolt' | 'shell' | 'pump'`. Chaves ausentes significam "usar o som ou a textura atuais".

- [ ] **Step 1: Pesquisar** (sem baixar) em [ambientCG](https://ambientcg.com) materiais CC0 de 1K para: concreto, chapa metálica, contêiner corrugado, asfalto molhado, caixa, painel; e em [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) os tiros de fuzil, SMG, sniper (ou calibre grande), escopeta, pistola, mais ferrolho, pente e cápsula se houver. Para cada item, anotar nome exato, URL, licença e tamanho.
- [ ] **Step 2: PARAR e apresentar a lista ao dono do projeto** (nome, origem, tamanho, soma total) e esperar autorização explícita. Se não houver sniper adequado, dizer isso na lista; a sniper usará o tiro de maior calibre mais as camadas sintéticas. Sem "sim", não seguir para o próximo passo.
- [ ] **Step 3: Baixar** só o autorizado, cada arquivo num diretório vazio próprio fora de `public/` (por exemplo `assets-src/<nome>/`, ignorado no `.gitignore`). Tratar como não confiável: conferir tipo de arquivo antes de abrir e nunca executar nada do pacote.
- [ ] **Step 4: Converter:** texturas para JPG de 1024 px, só cor (`<mat>.jpg`); sons recortados em no máximo 1,5 s (sniper, até 4 s com a cauda), mono, em OGG se `ffmpeg` existir; senão WAV 16 bits a 22,05 kHz. Salvar em `public/assets/`. Se `ffmpeg` faltar e o WAV passar do orçamento, avisar o dono antes de seguir.
- [ ] **Step 5: Escrever** `manifest.json` e `docs/credits.md` (arquivo, origem, licença, autor).
- [ ] **Step 6: Verify:** `du -sch public/assets` mostra no máximo 15 MB; `manifest.json` é JSON válido (`node -e "JSON.parse(require('fs').readFileSync('public/assets/manifest.json','utf8'))"`).
- [ ] **Step 7: Commit** `adiciona texturas e sons livres com créditos`.

### Task 6: Sons: gravações em camadas, eco e mecânicos

**Files:**
- Create: `src/client/samples.ts`, `src/client/reverb.ts`, `tests/audio.test.ts`
- Modify: `src/client/audio.ts`, `src/sim/physics.ts`, `src/sim/world.ts`

**Interfaces:**
- Produces:
  - `samples.ts`: `type SfxKey` (como na Tarefa 5); `interface Manifest { tex: Partial<Record<Mat, string>>; sfx: Partial<Record<SfxKey, string[]>> }`; `loadManifest(fetcher?: typeof fetch): Promise<Manifest>` (devolve `{ tex: {}, sfx: {} }` em qualquer falha); `loadBuffers(ctx: BaseAudioContext, m: Manifest, fetcher?: typeof fetch): Promise<Map<SfxKey, AudioBuffer[]>>` (pula arquivos que falham).
  - `reverb.ts`: `makeImpulse(ctx: BaseAudioContext, seconds?: number, decay?: number): AudioBuffer`; `tailGains(distance: number): { close: number; tail: number }` (`close` não cresce e `tail` não decresce com a distância; ambos entre 0 e 1); `muffleHz(walls: number): number` (18000 sem parede, ≤ 3000 com 1, ≤ 1000 com 2).
  - `physics.ts`: `floorMat(boxes: Box[], x: number, z: number, maxY: number): Mat | 'ground'`; o evento `step` do `world.ts` ganha `mat: Mat | 'ground'`.
  - `audio.ts`: `Sound.shot(w: WeaponId, pos: V3 | null, walls?: number)`; `Sound.step(pos: V3 | null, mat?: Mat | 'ground')`; novos `Sound.foley(key: 'magOut' | 'magIn' | 'bolt' | 'shell' | 'pump', pos: V3 | null)`.

- [ ] **Step 1: Write the failing tests** em `tests/audio.test.ts`:
  - `tailGains`: valores entre 0 e 1; `close(5) ≥ close(60)`; `tail(5) ≤ tail(60)`.
  - `muffleHz(0) === 18000`; `muffleHz(1) < muffleHz(0)`; `muffleHz(2) < muffleHz(1)`.
  - **Arquivos ausentes:** `loadManifest(async () => { throw new Error('offline') })` e com resposta 404 → `{ tex: {}, sfx: {} }`; JSON inválido também.
  - `loadBuffers` com `fetcher` que falha devolve `Map` vazio (sem lançar).
  - **Áudio bloqueado:** `const s = new Sound()` e, **sem chamar `start()`**, `shot('rifle', null)`, `step(null)`, `foley('bolt', null)`, `reload(null, 2)`, `hit(true)`, `kill()` não lançam.
  - `floorMat`: sobre um bloco `container` devolve `'container'`; sem bloco, `'ground'`.
- [ ] **Step 2: Run** e ver falhar.
- [ ] **Step 3: Implement** `samples.ts`, `reverb.ts` e `floorMat`; `World` inclui `mat` no evento `step`. Para `AudioBuffer`, `loadBuffers` usa `ctx.decodeAudioData` dentro de `try/catch` por arquivo.
- [ ] **Step 4: Implement** em `audio.ts`: `start()` carrega manifesto e buffers em segundo plano (disparos antes disso usam os sons procedurais atuais). `shot`: se houver gravação para a arma, tocar uma variante sorteada no `close` (via `PannerNode`), enviar ao `ConvolverNode` (impulso de `makeImpulse`) com o ganho `tail` e manter o grave sintético atual em volume reduzido; senão, o som atual. `walls > 0` aplica um filtro passa-baixa em `muffleHz(walls)`. Sons mecânicos: usar as gravações de `foley` quando existirem, senão melhorar os procedurais atuais (estalo do pente, ferrolho metálico, cápsula quicando). Passos: timbre e filtro por material (`concrete`/`ground`/`metal`/`container`/`floor`). Todo método sai cedo se `this.c` for `null` e envolve a criação de nós em `try/catch`.
- [ ] **Step 5: Run** `npx vitest run`. Expected: passam.
- [ ] **Step 6: Commit** `sons em camadas com gravações, eco de beco e passos por superfície`.

### Task 6b: Ligar os sons novos no cliente

**Files:**
- Modify: `src/client/main.ts`

**Interfaces:**
- Consumes: `Sound.shot(w, pos, walls)`, `Sound.step(pos, mat)`, `Sound.foley`, `hit.through`, `cycleProgress`.

- [ ] **Step 1: Implement** em `handle`: `sound.shot(e.weapon, mine ? null : p.pos, wallsBetween)` onde `wallsBetween` conta paredes entre o ouvinte e o atirador (`clearLine` falso → 1; use 2 se o número de blocos no caminho for ≥ 3); `sound.step(pos, e.mat)`; `foley` para recarga (pente tirado, colocado, ferrolho) com a mesma duração de `reloadPose`, e `bolt`/`shell` quando `cycleProgress` cruza 0,3 e 0,55 na sniper. Se a Tarefa 10 ainda não existir, usar `setTimeout` curtos proporcionais à recarga.
- [ ] **Step 2: Verify:** `npx tsc --noEmit`; 30 s de partida `?auto` sem erro no console; ouvir os sons no navegador e confirmar com o dono.
- [ ] **Step 3: Commit** `liga os novos sons ao jogo`.

### Task 7: Texturas fotográficas

**Files:**
- Modify: `src/client/textures.ts`, `src/client/level.ts`, `src/client/main.ts`

**Interfaces:**
- Consumes: `Manifest['tex']` da Tarefa 6.
- Produces: `makeTextures(tex: Manifest['tex']): Promise<Record<Mat, THREE.Texture>>` (cada material usa a foto se existir e carregar; senão, a textura desenhada atual).

- [ ] **Step 1: Implement** com `THREE.TextureLoader`: espaço de cor sRGB, repetição ligada, `anisotropy = 4`. Falha de carregamento de uma textura mantém a desenhada daquele material. Ajustar `TEX_SCALE` por material se a foto cobrir outra largura (decidir ao olhar o resultado). `buildLevel` passa a aguardar `makeTextures`, e `boot()` carrega o manifesto antes.
- [ ] **Step 2: Verify:**
  - Com `public/assets/manifest.json` presente: as superfícies aparecem com foto, sem emenda visível pior que hoje; nenhum erro no console.
  - **Sem o manifesto** (renomeie temporariamente): o jogo inicia igual à versão anterior, sem erro.
  - Desempenho (`__dbg`, script de 40 quadros usado na primeira versão): média de renderização ≤ 4 ms a 1280x720 e carregamento da tela inicial no máximo 3 s mais lento que antes (medido antes e depois).
- [ ] **Step 3: Commit** `texturas fotográficas com fallback`.

### Task 8: Funções puras de pose (animações)

**Files:**
- Create: `src/client/anim.ts`, `tests/anim.test.ts`

**Interfaces:**
- Produces: `interface Pose { pos: [number, number, number]; rot: [number, number, number]; mag: number; bolt: number; insert: number }` (todos zero é a pose de repouso; `mag` 0 = pente preso, 1 = totalmente fora; `bolt` 0 = frente, 1 = recuado; `insert` pulsos de cartucho da escopeta); `REST: Pose`; `SHOTGUN_SHELLS = 7`; `reloadPose(weapon: WeaponId, k: number): Pose`; `boltPose(k: number): Pose`; `knifePose(phase: 'draw' | 'swingL' | 'swingR' | 'idle', k: number, t?: number): Pose`; `shotKick(weapon: WeaponId, t: number): Pose`; `KNIFE_SWING_SECONDS = 0.28`; `KNIFE_DRAW_SECONDS = 0.45`.

- [ ] **Step 1: Write the failing tests** em `tests/anim.test.ts`:
  - **Repouso nas pontas:** para `rifle`, `smg`, `sniper`, `shotgun`, `pistol`, `reloadPose(w, 0)` e `reloadPose(w, 1)` iguais a `REST` (`toBeCloseTo` em cada campo); idem `boltPose(0)`, `boltPose(1)`, `knifePose(fase, 0)` e `knifePose(fase, 1)` para `swingL`, `swingR` (e `draw` em `k = 1`).
  - **Continuidade:** para cada função, a diferença entre `k` e `k + 0,01` nunca passa de 0,15 em nenhum campo, varrendo `k` de 0 a 0,99.
  - **Pente:** em `rifle`, `smg`, `sniper` e `pistol`, existe `k` entre 0,2 e 0,6 com `mag > 0.9`.
  - **Escopeta:** `insert` atinge pico (> 0,9) exatamente `SHOTGUN_SHELLS` vezes ao longo de `k` (contar máximos locais).
  - **Ferrolho:** `boltPose(k).bolt` sobe até um único pico (> 0,9) e volta a 0, sem pico duplo.
  - **Coice:** `shotKick(w, 0)` tem a maior magnitude; `shotKick(w, 0.5)` ≈ repouso; magnitude do `sniper` > `rifle` > `pistol` em `t = 0`.
  - **Facas alternadas:** `knifePose('swingL', 0.5).rot` e `knifePose('swingR', 0.5).rot` diferem no sinal do eixo `z`.
- [ ] **Step 2: Run** e ver falhar.
- [ ] **Step 3: Implement** com curvas suaves (`smoothstep`, senos), uma linha-do-tempo por arma (retirada do pente, entrada do pente, puxada do ferrolho ou alavanca, voltando ao repouso), karambit com saque girando (rotação em torno do eixo do dedo) e golpes alternados.
- [ ] **Step 4: Run** `npx vitest run tests/anim.test.ts`. Expected: passam.
- [ ] **Step 5: Commit** `funções de pose para tiro, recarga, ferrolho e karambit`.

### Task 9: Modelos: karambit e armas mais detalhadas

**Files:**
- Modify: `src/client/models.ts`
- Create: `tests/models.test.ts`

**Interfaces:**
- Produces: `GunModel` ganha `bolt?: THREE.BufferGeometry` (peça móvel separada de `body`) e `boltTravel: number` (metros); `gunModel('knife')` devolve o karambit; `armsGeo` ajustado para a empunhadura da faca curva.

- [ ] **Step 1: Write the failing tests** em `tests/models.test.ts` (Three roda em Node):
  - todo `gunModel(id)` tem `body` com atributo `color` e mais de 0 vértices;
  - `gunModel('knife')`: caixa delimitadora com maior dimensão ≤ 0,22 m e `glow` não vazio (fio brilhante);
  - `gunModel('sniper').bolt`, `gunModel('rifle').bolt`, `gunModel('smg').bolt` e `gunModel('pistol').bolt` existem e `boltTravel > 0`;
  - **Orçamento:** triângulos de cada arma (`index.count / 3` ou `position.count / 3`) ≤ 12000.
- [ ] **Step 2: Run** e ver falhar.
- [ ] **Step 3: Implement** o karambit (lâmina curva com arco de `TorusGeometry`, anel do dedo, fio brilhante) e, nas armas, os detalhes do spec: alça, ejetor, cão, parafusos, trilho; separar o ferrolho, a alavanca ou o ferrolho da pistola em `bolt`. Manter os materiais atuais (metal com reflexo do ambiente).
- [ ] **Step 4: Run** `npx vitest run tests/models.test.ts`. Expected: passam.
- [ ] **Step 5: Commit** `karambit e armas mais detalhadas`.

### Task 10: Animações no cliente (primeira e terceira pessoa)

**Files:**
- Modify: `src/client/main.ts`, `src/client/models.ts` (classe `CharacterModel`), `src/client/effects.ts`

**Interfaces:**
- Consumes: `reloadPose`, `boltPose`, `knifePose`, `shotKick`, `KNIFE_SWING_SECONDS`, `KNIFE_DRAW_SECONDS` (Tarefa 8); `GunModel.bolt`, `boltTravel` (Tarefa 9); `World.cycleProgress` (Tarefa 2).
- Produces: `Effects.shell(pos: V3, dir: V3): void` (cápsula ejetada, com gravidade, quique e fim de vida); `CharacterModel.trigger(kind: 'shot' | 'reload' | 'knife', seconds: number): void`.

- [ ] **Step 1: Implement** em `drawView` (`main.ts`): somar à pose da arma `shotKick(id, tempoDesdeOTiro)`; na recarga, aplicar `reloadPose(id, 1 - reloadT / reload)` ao pente (`vMag.position.y`), ao ferrolho e aos braços; na sniper, `boltPose(cycleProgress)` movendo `bolt` (`vBolt`, nova malha) e a arma saindo da mira (o `v.aim` já cai a zero porque a simulação fecha a mira); faca: `knifePose('draw', 1 - switchT / 0.45)` ao sacar, golpes alternando `swingL`/`swingR` a cada evento `shot` da faca do jogador, com duração `KNIFE_SWING_SECONDS`.
- [ ] **Step 2: Implement** `Effects.shell` (instanciada, reserva fixa de 24) e chamá-la nos eventos `shot` de fuzil, SMG e pistola, e na fase "ejetar" do ciclo da sniper e do bombeamento da escopeta.
- [ ] **Step 3: Implement** `CharacterModel.trigger` e usá-la nos eventos de outros jogadores: coice leve no tronco ao atirar, braço baixando para recarregar, golpe de faca; sem mudar a hitbox.
- [ ] **Step 4: Verify** (`?auto`, 1280x720): capturar imagens da recarga de cada arma, do ciclo da sniper e dos dois golpes da faca; confirmar que não há atravessamento visível de arma em parede nem erro no console. `npx tsc --noEmit` e `npx vitest run`.
- [ ] **Step 5: Commit** `animações de recarga, ferrolho, facadas e cápsulas`.

### Task 11: Fechamento e medições

**Files:**
- Modify: `README.md`, `docs/design.md`

- [ ] **Step 1: Verify** em paralelo: `npx tsc --noEmit`, `npx vitest run`, `npx vite build` e `du -sch public/assets` (≤ 15 MB). Expected: tudo passa.
- [ ] **Step 2: Medir** desempenho com o script de 40 quadros (`__dbg`), antes e depois (anotar os dois números), e o tempo de carregamento da tela inicial; confirmar os limites das restrições globais. Se passar de 4 ms de renderização, reduzir o que a Tarefa 7 ou 10 trouxe (resolução das texturas, reserva de cápsulas) e medir de novo.
- [ ] **Step 3: Verify** que a partida simulada completa continua equilibrada e sem bots presos (`tests/sim.test.ts`).
- [ ] **Step 4: Atualizar** `README.md` (novas teclas e a opção de mira) e `docs/design.md` (pointer para o spec desta etapa).
- [ ] **Step 5: Commit** `fecha a passada de realismo`.
- [ ] **Step 6: Pedir ao dono do projeto** para jogar no navegador e avaliar: sensação da mira, perfuração, volume dos sons, karambit e desempenho.
