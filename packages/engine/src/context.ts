import type { GamePack, Settings } from './pack.ts';
import type { GameEvent, GameState, PlayerState, Seat } from './state.ts';

type EventBody<E = GameEvent> = E extends GameEvent ? Omit<E, 'id' | 'round'> : never;

/** What rule code works with while a move is being applied. `state` is a private copy, safe to change. */
export interface Context {
  readonly pack: GamePack;
  readonly settings: Settings;
  readonly state: GameState;
  /** Set when a player sees new hidden information, which makes earlier moves final. */
  revealed: boolean;
  emit(event: EventBody): void;
}

export function createContext(pack: GamePack, settings: Settings, state: GameState): Context {
  return {
    pack,
    settings,
    state,
    revealed: false,
    emit(event) {
      state.log.push({ id: state.log.length + 1, round: state.round, ...event } as GameEvent);
    },
  };
}

export function playerAt(state: GameState, seat: Seat): PlayerState {
  const player = state.players[seat];
  if (!player) throw new Error(`No player at seat ${seat}`);
  return player;
}
