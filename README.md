# Neon Strike

FPS cyberpunk 5 contra 5 que roda direto no navegador. Você e quatro aliados controlados pelo computador enfrentam cinco bots inimigos em um mata-mata de 5 minutos. Vence o time com mais abates.

Feito com TypeScript e [Three.js](https://threejs.org). Não precisa de conta, servidor ou internet para jogar depois de instalado.

## O jogo

- **Renascimento rápido:** você volta em 3 segundos e pode trocar de classe enquanto espera.
- **Três dificuldades:** Fácil, Médio e Difícil mudam a reação e a mira dos inimigos. Seus aliados jogam sempre no Médio.
- **Bots com jeito próprio:** a cada vida um bot pode sair mais cauteloso ou mais agressivo. A arma influencia, mas não manda. Aliados também se avisam quando veem um inimigo.
- **Bots que ouvem e se protegem:** correr por perto denuncia você; andar com `Shift` ou agachado, não. No tiroteio eles saem da vista, recarregam protegidos e voltam a espiar.
- **Tiro com recuo e precisão:** atirar parado é mais preciso que correndo ou pulando, e tiro na cabeça causa mais dano.
- **Paredes atravessáveis:** depende da arma, do material e da espessura.
- **Recargas completas em primeira pessoa:** a mão troca o pente, puxa o ferrolho e, na escopeta, coloca um cartucho por vez.
- **Bunny hop:** quem acerta o tempo dos pulos ganha até 1,6x a velocidade de corrida.

| Classe | Arma principal | Estilo |
|---|---|---|
| Assalto | KR-47 Ronin (fuzil) | Equilibrado, forte a média distância |
| Invasor | MX-9 Viper (submetralhadora) | Rápido, ainda preciso em movimento |
| Atirador | LR-50 Oracle (sniper) | Um tiro no peito mata, lento de perto |
| Demolidor | SG-12 Breaker (escopeta) | Devastador a curta distância |

Todas as classes também levam a pistola P-9 Ghost e uma karambit.

## Como rodar no seu computador

### 1. Instale o que é necessário

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org) 24 (a versão 22.12 ou mais nova da linha 22 também serve). O `npm` já vem junto.
- Chrome, Edge ou Firefox atualizado, com teclado e mouse

Para conferir se o Node.js está instalado, abra um terminal e rode:

```
node -v
```

### 2. Clone o repositório

```
git clone https://github.com/Pardiniii/neon-strike.git
cd neon-strike
```

> Enquanto o repositório for privado, só o dono e as pessoas convidadas por ele conseguem clonar. O Git vai pedir o login do GitHub.

### 3. Instale as dependências

```
npm install
```

### 4. Inicie o jogo

```
npm run dev
```

Abra no navegador o endereço que aparecer no terminal, normalmente **http://localhost:5173**. Escolha uma classe e a dificuldade e clique em **JOGAR**. Para encerrar o servidor, volte ao terminal e aperte `Ctrl + C`.

### Problemas comuns

- **A página não abre:** o terminal com `npm run dev` precisa continuar aberto. Confira também se o endereço é o mesmo que ele mostra.
- **"Sem suporte a WebGL 2":** ative a aceleração de hardware nas configurações do navegador e recarregue a página.
- **O jogo está lento:** no menu, mude **Gráficos** para **Leve**.
- **O mouse não controla a mira:** clique na tela do jogo. `Esc` pausa e solta o mouse.

## Controles

| Tecla | Ação |
|---|---|
| `W` `A` `S` `D` | Mover |
| Botão esquerdo | Atirar |
| Botão direito | Mirar |
| `Espaço` | Pular (um aperto por pulo) |
| `C` | Agachar |
| `Shift` | Andar em silêncio |
| `R` | Recarregar |
| `1` `2` `3`, `Q` ou roda do mouse | Trocar de arma |
| `F` | Girar a karambit |
| `Tab` | Placar |
| `Esc` | Pausar |

No menu dá para ajustar a sensibilidade, o volume, os gráficos e o modo da mira da sniper (segurar ou alternar), ligar o pulo na roda do mouse e mostrar o medidor de velocidade.

### Como fazer bunny hop

1. Corra com `W` e pule.
2. No ar, solte o `W`, segure `A` e gire o mouse suavemente para a esquerda.
3. Aperte `Espaço` no instante em que tocar o chão.
4. No pulo seguinte, use `D` e gire para a direita. Continue alternando.

Ligue o medidor de velocidade no menu para treinar.

## Para quem vai mexer no código

| Comando | O que faz |
|---|---|
| `npm run dev` | Inicia o jogo e atualiza a página a cada mudança |
| `npm test` | Roda os testes, incluindo partidas completas simuladas |
| `npm run build` | Gera a versão final na pasta `dist` |
| `npm run preview` | Abre a versão final gerada |

- `src/sim`: regras do jogo, sem depender do navegador. Armas em `weapons.ts`, mapa em `map.ts`, bots em `bots.ts` (dificuldade em `BOT_SKILLS`), temperamento em `temper.ts`, aviso entre aliados em `radio.ts`, bunny hop em `bhop.ts` e perfuração de paredes em `materials.ts`.
- `src/client`: visual, som, menu e controles. Os braços ficam em `arms.ts`, os modelos das armas em `guns.ts` e as animações de recarga em `viewanim.ts`.
- `public/assets`: sons e texturas opcionais, listados em `manifest.json`. Sem eles, o jogo usa versões geradas por código.
- `tests`: testes automáticos. `grips.test.ts` confere se as mãos seguram as armas sem atravessá-las.
- `docs`: decisões de projeto.

Com `?auto` no fim do endereço (`http://localhost:5173/?auto`), um bot joga no seu lugar.

## Créditos

Sons de tiro de Vincent Sevedge (CC BY 3.0), sons de recarga de SpringySpringo (CC0) e texturas do [ambientCG](https://ambientcg.com) (CC0). Detalhes e modificações em [docs/credits.md](docs/credits.md).
