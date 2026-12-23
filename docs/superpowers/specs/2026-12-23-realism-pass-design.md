# Neon Strike: passada de realismo, animações e som (design)

Data: 2026-12-23. Complementa `docs/design.md` (primeira versão).

## Intenção
A jogabilidade (sensibilidade, recuo, menu, 5 minutos de partida) está aprovada. Esta etapa sobe **um degrau** em realismo de armas, animações, sons e texturas, para o dono avaliar o resultado e o desempenho. Se sobrar fôlego, uma etapa futura leva ao realismo extremo.

## Metas
1. Velocidade por arma mais separada: principal < pistola < faca.
2. Faca karambit (estilo CS2), mais rápida entre golpes, com saque e golpes alternados.
3. Animações melhores de tiro, recarga (por arma) e do ciclo do ferrolho da sniper.
4. Sons de tiro e mecânicos baseados em gravações reais livres, com eco da cidade.
5. Texturas fotográficas nos cenários.
6. Perfuração de paredes conforme potência da arma, material e espessura.
7. Opção no menu: mira da sniper segurando ou alternando (clique liga/desliga). Outras armas continuam segurando.

## Fora desta etapa / antimetas
- Nada de modelos 3D prontos de armas ou personagens (fica para a etapa de realismo extremo).
- Sem mapas de normais ou iluminação dinâmica nas paredes: a luz do mapa continua pré-calculada.
- Não deixar a partida abaixo de 60 quadros por segundo em placa integrada. Carregamento até 3 s mais lento e até 15 MB de arquivos novos, no máximo.
- Nenhum arquivo sem licença CC0 (ou equivalente livre sem atribuição obrigatória). Mesmo assim, crédito em `docs/credits.md`.

## Abordagens consideradas
1. **Tudo em código.** Leve, mas sons e texturas melhoram pouco.
2. **Misto (escolhida pelo dono).** Texturas e gravações livres + armas, karambit e animações refeitas em código com mais detalhe.
3. **Modelos 3D prontos.** Maior salto, mas passa de um degrau, pesa mais e mistura estilos.

## Decisões

### Velocidade (decidido pelo dono; números são minha escolha)
Multiplicador de `mobility` em `weapons.ts`: fuzil, SMG e escopeta 0,94 (5,1 m/s), sniper 0,86 (4,6), pistola 1,10 (5,9), faca 1,28 (6,9). Hoje a SMG (5,5) quase empata com a pistola (5,6); ela passa a andar como o fuzil, mantendo a vantagem de precisão em movimento.

### Faca karambit
- Modelo curvo em código, com anel para o dedo, no lugar da lâmina reta.
- Cadência: 150 golpes/min (hoje 110), ou seja, 0,4 s entre golpes. Dano e facada nas costas (100) continuam.
- Animação de saque girando no dedo, dois golpes alternados (esquerda-direita) e, quando parada, leve movimento de espera.
- Terceira pessoa: golpe e postura com a faca, para o inimigo ver.

### Sniper
- Ciclo após cada tiro: sai da luneta, puxa o ferrolho (levantar, recuar, avançar, travar), ejeta cápsula visível, e volta à luneta se o jogador ainda quer mirar. Dura o mesmo que o tempo entre tiros atual (1,25 s), sem mudar o equilíbrio.
- Durante o ciclo a mira está fechada na simulação (`aiming = false`), o que afeta o espalhamento, igual ao CS.

### Mira da sniper: segurar ou alternar
- Botão no menu ("Mira da sniper: Segurar / Alternar"), salvo no navegador, padrão **Segurar**.
- Em "Alternar", clique direito liga e desliga. A mira alternada desliga ao trocar de arma, recarregar ou morrer. Depois do ciclo do ferrolho, se estava ligada, volta sozinha. Outras armas ignoram a opção.
- Decisão de entrada fica no cliente; a simulação continua recebendo só `aim: true/false` no comando, o que não atrapalha o multiplayer futuro.

### Recargas
Animação por arma, com a mão esquerda tirando e colocando o pente, puxada do ferrolho ou alavanca, e a escopeta cartucho por cartucho. Duração igual à de hoje. A escopeta **não** vira interrompível nesta etapa (mudaria a jogabilidade, que está aprovada).

### Perfuração
- Cada tiro que acerta um bloco calcula a **espessura percorrida** dentro dele (entrada e saída do raio). Custo = espessura × fator do material. Se a potência da arma (`pen`) for maior que o custo, o tiro atravessa, com dano multiplicado por `1 − custo/pen`, e continua, até duas paredes.
- Materiais: caixa e quiosque (fator baixo), painel interno (baixo), carro e contêiner (médio, tratados como chapa fina e não como bloco maciço), concreto (alto), fachada (impenetrável), chão e teto (impenetráveis).
- Potência: sniper alta, fuzil média-alta, SMG e pistola média, escopeta ~0 (por bago).
- Mostrar marca de bala nos dois lados, faíscas na saída, e marcador de acerto diferente; som abafado. Bots não miram através de paredes de propósito, mas reagem ao dano recebido.

### Realismo visual
- **Texturas:** substituir as texturas desenhadas em código por texturas fotográficas CC0 de 1K (concreto, chapa metálica, contêiner corrugado, asfalto molhado, caixa, painel). Continuam multiplicadas pela luz pré-calculada.
- **Armas e braços:** mais detalhes geométricos e peças que se movem (ferrolho, alça, pente, cão). Materiais de metal e polímero com reflexo do ambiente.
- **Personagens:** animações de tiro, recarga e golpe na terceira pessoa.

### Sons
- Gravações reais de tiros do conjunto livre de armas de fogo (OpenGameArt, CC0), uma por tipo de arma, em camadas: tiro próximo, cauda distante dependendo da distância, e o grave sintético atual como reforço.
- Reverberação de beco (resposta ao impulso gerada em código, barata).
- Sons mecânicos (pente, ferrolho, cápsula caindo) melhorados e passos por superfície.
- Se a biblioteca não tiver sniper de qualidade, usar a gravação de calibre grande disponível mais camadas sintéticas.

## Arquivos novos (a confirmar antes de baixar)
Fontes pesquisadas: [ambientCG](https://ambientcg.com) (texturas, CC0) e [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) (OpenGameArt, CC0). Ainda **não verifiquei** os arquivos exatos, tamanhos nem se há sniper adequado. Antes de qualquer download, listo nome, origem e tamanho para o dono autorizar.

## Escolhas minhas (para conferir)
- SMG com a mesma velocidade do fuzil.
- Escopeta não interrompível durante a recarga.
- Fachadas impenetráveis; contêineres e carros perfuráveis.
- Padrão "Segurar" para a sniper; mira alternada cai ao recarregar.
- Orçamento de 15 MB e +3 s de carregamento.

## Para o construtor decidir
Formato e compressão dos sons (OGG ou WAV curto), nomes dos arquivos, valores finais de `pen` e dos fatores de material (ajustar jogando).
