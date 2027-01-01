/** Plays many games between bots to see how a rules change affects the game: `npm run simulate -- 500 beast-prize=first` */
import { chooseMove } from '@drownlight/bots';
import { loadEditedPack } from '@drownlight/content/node';
import { applyMove, createGame, viewFor, waitingFor } from '@drownlight/engine';
import { join } from 'node:path';

const args = process.argv.slice(2);
const games = Number(args.find((a) => /^\d+$/.test(a)) ?? 200);
const variants = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('=') as [string, string]));
const packId = args.find((a) => a.startsWith('--pack:'))?.slice(7) ?? 'drownlight';
const pack = loadEditedPack(process.env.CONTENT_DIR ?? join(import.meta.dirname, '..', 'content'), packId);
const players = pack.players.max;

const wins = Array.from({ length: players }, () => 0);
let rounds = 0;
let moves = 0;
let beastWins = 0;
let battles = 0;
for (let seed = 1; seed <= games; seed++) {
  let state = createGame(pack, { seed, players, variants });
  while (state.phase !== 'over' && state.round < 200) {
    const seat = waitingFor(state)[0]!;
    const before = state.lastBattle;
    state = applyMove(pack, state, seat, chooseMove(pack, viewFor(state, seat)));
    moves++;
    if (state.lastBattle && state.lastBattle !== before && state.lastBattle.round !== before?.round) {
      battles++;
      if (state.lastBattle.rows[0]?.battle.beast) beastWins++;
    }
  }
  if (state.winner !== null) wins[state.winner]!++;
  rounds += state.round;
}
console.log(`${games} games of ${pack.id}, ${players} players ${JSON.stringify(variants)}`);
console.log(`rounds per game  ${(rounds / games).toFixed(1)}`);
console.log(`moves per game   ${(moves / games).toFixed(0)}`);
console.log(`wins by seat     ${wins.map((w) => `${((w / games) * 100).toFixed(0)}%`).join('  ')}`);
console.log(`battles won with a leviathan  ${((beastWins / battles) * 100).toFixed(0)}%`);
