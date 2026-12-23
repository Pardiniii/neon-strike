# Bots: ouvir passos e combate com proteção

Branch: `bots/dificuldade-e-estilos`. Itens 1 e 2 das sugestões, escolhidos pelo dono em 23/12/2026. A dificuldade atual está aprovada e deve se manter.

## Passos
- Bots ouvem quem corre ou cai de um pulo por perto. Andar com Shift ou agachado não faz barulho: vale para os bots o mesmo que o jogador ouve.
- Alcance cresce com a dificuldade; parede no caminho abafa. O bot ouve a direção aproximada, não a posição exata.
- Bot em tiroteio não se distrai com passos de outro.

## Combate
- No tiroteio, o bot às vezes sai para trás de uma proteção próxima e volta a espiar do mesmo ponto. Cautelosos fazem mais, agressivos quase nunca. Sniper tende a fazer depois do tiro.
- Pente vazio com proteção por perto: recarrega protegido. Sem proteção, usa a pistola como antes.
- Escopeta prefere lugares fechados. Com o inimigo longe, tende a esperar perto de onde ele vai passar em vez de atravessar campo aberto. Tendência, não regra.

## Abordagens
1. **Reusar a busca de proteção e o recuo que já existem (escolhida):** pouco código, funciona em qualquer mapa.
2. Marcar quinas e emboscadas à mão no mapa: mais controle, mas refaz tudo a cada mapa novo.

## Como manter a dificuldade
Comparar com os bots anteriores: aliados antigos contra inimigos novos, muitas partidas. Alvo no Médio: inimigos com perto de metade dos abates. Se passar, ajustar os números dos níveis.

## Fora do escopo
Visual dos bots, personalidade por nome, papéis do modo bomba.
