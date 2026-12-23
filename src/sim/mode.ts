export type Team = 0 | 1;
/** Regras de um modo de jogo. O modo bomba futuro implementa esta mesma interface. */
export interface GameMode {
  name: string; duration: number; respawnDelay: number;
  onKill(score: [number, number], killerTeam: Team): void;
  winner(score: [number, number]): Team | null;
}
export const TeamDeathmatch: GameMode = {
  name: 'MATA-MATA 5x5', duration: 300, respawnDelay: 3,
  onKill(score, team) { score[team]++; },
  winner: (s) => (s[0] === s[1] ? null : s[0] > s[1] ? 0 : 1),
};
