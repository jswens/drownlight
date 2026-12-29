import type { Theme } from '@drownlight/content';
import type { GameEvent, GamePack, Move, PlayerView, Seat } from '@drownlight/engine';
import { createContext, useContext } from 'react';
import type { GameSession } from '../session.ts';
import type { ThemeStore } from '../theme-store.ts';
import type { SheetState } from './sheets/sheet-state.ts';

/** What the player is pointing at on the table. */
export interface Selection {
  /** Index in the hand. */
  card: number | null;
  /** A space tapped without a card that fits it. */
  space: string | null;
}

/** Everything a display mode or a sheet needs. Modes only draw this and call its functions. */
export interface Game {
  session: GameSession;
  themes: ThemeStore;
  pack: GamePack;
  theme: Theme;
  view: PlayerView;
  /** Whether the game is waiting for this player. */
  myTurn: boolean;
  selection: Selection;
  busy: boolean;
  error: string | null;
  /** What others have done since the player last looked. */
  news: GameEvent[];
  /** "You" for this player, otherwise their name. */
  who(seat: Seat): string;
  /** Fills names into a sentence, e.g. "Send your {word.captain}". */
  t(template: string): string;
  /** Whether the card can be sent to the space right now. */
  canSend(card: string, space: string): boolean;
  pickCard(index: number): void;
  pickSpace(space: string): void;
  /** Sends a move. Resolves to whether it was accepted. */
  act(move: Move): Promise<boolean>;
  open(sheet: SheetState): void;
  close(): void;
}

const GameContext = createContext<Game | null>(null);
export const GameProvider = GameContext.Provider;

export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame must be used inside a game screen');
  return game;
}
