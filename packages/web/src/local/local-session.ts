import { chooseMove } from '@drownlight/bots';
import {
  applyMove,
  createGame,
  replay,
  viewFor,
  waitingFor,
  type GamePack,
  type GameSetup,
  type GameState,
  type LoggedMove,
  type Move,
} from '@drownlight/engine';
import type { GameInfo } from '@drownlight/protocol';
import { Observable, type GameSession } from '../session.ts';
import { recall, remember } from '../storage.ts';

const ME = 0;
const SAVE_KEY = 'local-game';

interface Saved {
  /** The rules the game was started with. If they have changed since, the log no longer fits and a new game starts. */
  pack: GamePack;
  setup: GameSetup;
  moves: LoggedMove[];
}

/** A game against bots that runs on this device. It is saved as its setup and moves, and rebuilt by playing them again. */
export function createLocalSession(pack: GamePack, players: GameInfo['players']): GameSession {
  let saved: Saved;
  let state: GameState;

  const start = () => {
    saved = {
      pack,
      setup: { seed: Math.floor(Math.random() * 2 ** 31), players: players.length, variants: {} },
      moves: [],
    };
    state = createGame(pack, saved.setup);
    runBots();
  };
  const play = (seat: number, move: Move) => {
    state = applyMove(pack, state, seat, move);
    saved.moves.push({ seat, move });
  };
  const runBots = () => {
    for (let seat = waitingFor(state)[0]; seat !== undefined && seat !== ME; seat = waitingFor(state)[0]) {
      play(seat, chooseMove(pack, viewFor(state, seat)));
    }
    remember(SAVE_KEY, saved);
  };
  const resume = (): boolean => {
    const found = recall<Saved>(SAVE_KEY);
    if (!found || JSON.stringify(found.pack) !== JSON.stringify(pack) || found.setup.players !== players.length)
      return false;
    try {
      state = replay(pack, found.setup, found.moves);
      saved = found;
      return true;
    } catch {
      return false;
    }
  };

  if (!resume()) start();
  const snapshot = () => ({ seq: saved.moves.length, view: viewFor(state, ME) });
  const current = new Observable(snapshot());
  return {
    game: { id: 'local', theme: pack.id, players },
    pack,
    getSnapshot: current.get,
    subscribe: current.subscribe,
    async submit(move) {
      play(ME, move);
      runBots();
      current.set(snapshot());
    },
    restart() {
      start();
      current.set(snapshot());
    },
  };
}
