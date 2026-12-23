# Neon Strike: design da primeira versão (2026-12-23)

## Intenção
FPS tático cyberpunk no navegador: divertido, fluido, com tiro inspirado em CS2/Valorant, mas mais perdoável.

## Decidido pelo dono do projeto
- Mata-mata 5x5: jogador + 4 bots aliados contra 5 bots. Partida de 5 minutos.
- Respawn em 3 segundos, tempo em que se escolhe a próxima classe.
- Cada classe: arma principal + pistola + faca.
- Dano por parte do corpo, recuo leve, sem precisão total andando ou pulando.
- Bots de nível intermediário; dificuldade ajustável só no futuro.
- Mapa de 3 rotas (rua, beco, prédio de 2 andares), cerca de 80x60 m.
- Rodar sem lag em qualquer navegador, sacrificando um pouco os gráficos se preciso.

## Fora desta versão
Multiplayer, modo bomba, seleção de dificuldade, celular/controle.

## Abordagens consideradas
1. **Three.js + simulação própria (escolhida)**: leve, e `src/sim` não conhece o navegador, então poderá rodar num servidor.
2. Babylon.js: mais recursos prontos, porém pacote maior.
3. Unity/Godot exportado para web: editor visual, porém download pesado e carregamento lento.
O motor de física (Rapier) foi dispensado: o mapa é só de caixas alinhadas.

## Estrutura
- `src/sim`: regras, armas, física, mapa, navegação e bots. Bots e humanos enviam o mesmo `Command`.
- `src/client`: desenho, som, HUD e entrada.
- Regras do modo ficam em `src/sim/mode.ts`, para receber o modo bomba depois.
- Números dos bots ficam em `BOT_SKILLS`, um conjunto por dificuldade (`src/sim/bots.ts`).

## Escolhas do construtor
Sem fogo amigo; 1,5 s de proteção ao renascer (cai ao atirar); cada abate devolve um pente de reserva;
vence quem tem mais abates, com empate possível; sem dano de queda; Esc pausa.
