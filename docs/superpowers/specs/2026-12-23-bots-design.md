# Bots: dificuldade, temperamento e aviso entre aliados

Branch: `bots/dificuldade-e-estilos`. Pedido e aprovado pelo dono em 23/12/2026.

**Intenção:** partidas de mata-mata mais interessantes, com adversários à altura de quem joga, e bots que sirvam de base para um futuro modo de plantar e desarmar bomba.

## Decidido pelo dono
- Dificuldade em três níveis, escolhida no menu: Fácil, Médio, Difícil. Vale **só para os inimigos**; aliados ficam sempre no Médio.
- No mata-mata os bots andam livremente, de forma orgânica e coerente com a arma: sniper tende a recuar e jogar devagar, escopeta tende a avançar. É tendência, **não regra**.
- Aliados avisam uns aos outros. Um aviso **nunca** faz um bot largar o tiroteio em que está.
- Papéis (líder, âncora, apoio, flanqueador) ficam **só para o modo bomba**. Não entram agora.

## Decisões do construtor
- O nível muda reação, mira, chance de mirar na cabeça, audição, giro e pausa entre rajadas. Nenhum nível dá visão através de parede, mais dano ou mais vida.
- Médio = números que os bots já usavam.
- Temperamento é um número de 0 (cauteloso) a 1 (agressivo), sorteado a cada vida em torno da média da arma. Afeta destino, tempo parado vigiando, ritmo, perseguição, distância de luta e quando recuar.
- "Em tiroteio" = vendo o alvo, ou perdeu ele de vista há menos de 2,5 s e ele segue vivo. Nesse estado avisos e tiros distantes são ignorados. Levar tiro de outro inimigo sem ver o alvo ainda chama a atenção.
- O aviso sai só de quem viu o inimigo (não é repassado), chega com atraso, a quem está perto. No máximo dois vão até lá; os outros só olham, para o time inteiro não cair em cima de um jogador.

## Abordagens
1. **Um número de temperamento por vida (escolhida):** simples, contínuo e fácil de ajustar.
2. Perfis fixos por arma: mais previsível, mas vira regra, o que o dono não quer.
3. Árvore de comportamento: mais poderosa, mas grande demais para o que o mata-mata precisa.

## Fora do escopo
Modo bomba, papéis, ordens de equipe, compra de armas.
