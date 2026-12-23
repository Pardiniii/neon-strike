# Armas realistas, braços articulados e karambit

**Pedido:** recarga visível do começo ao fim com braço, mão e dedos; escopeta mostrando cada cartucho; karambit no estilo CS (modelo, saque, golpes, giro); som menos abafado. Para pagar o custo: sem chuva, poças, reflexo e prédios do fundo. Só na primeira pessoa; bots seguem simples.

**Caminhos vistos:** A) esqueleto montado em código (escolhido pelo dono); B) modelos prontos CC0 (guardado); C) peças rígidas (não imita a vida real).

**Como funciona**
- `arms.ts`: cada braço é uma malha com ossos (braço, antebraço, mão, 3 juntas por dedo). A mão vai a um alvo e o cotovelo é calculado.
- `viewanim.ts`: clipes por arma com posições-chave da arma, das mãos, do pente e do ferrolho, e os momentos dos sons. Uma mão pode estar presa à arma, ao pente, ao ferrolho ou à câmera.
- `guns.ts`: modelos das armas em perfis recortados, com metal e polímero diferentes.
- Fuzil e SMG: a mão esquerda troca o pente e passa por cima para puxar a alavanca. Sniper: a mão direita opera o ferrolho. Escopeta: um cartucho por vez, só os que faltam. Pistola: pente cai, entra outro, mão por cima puxa o ferrolho.
- Karambit: indicador no anel, lâmina azul; F inspeciona girando.

**Decisões do construtor:** recarga parcial da escopeta fica mais curta (cheia continua 2,7 s); saque da karambit continua visível depois que a faca já pode golpear.
