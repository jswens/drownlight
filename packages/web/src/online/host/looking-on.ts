import type { Theme } from '@drownlight/content';
import type { GamePack, PublicView } from '@drownlight/engine';
import type { GameInfo } from '@drownlight/protocol';
import type { ThemeStore } from '../../theme-store.ts';
import type { Game } from '../../ui/game-context.tsx';

const ignore = () => {};

interface LookingOn {
  game: GameInfo;
  pack: GamePack;
  view: PublicView;
  themes: ThemeStore;
  theme: Theme;
  close?: () => void;
}

/** What cards and the board need to draw themselves for someone who isn't at the table: no seat, no cards and no moves. */
export function lookingOn({ game, pack, view, themes, theme, close = ignore }: LookingOn): Game {
  const own = { hand: [], deck: [], discard: [], tricks: [], trickOrder: 'never' as const };
  const watched = { ...view, seat: -1, own, canUndo: false };
  return {
    session: {
      game,
      pack,
      getSnapshot: () => ({ seq: 0, view: watched }),
      subscribe: () => ignore,
      submit: async () => {},
    },
    themes,
    pack,
    theme,
    view: watched,
    myTurn: false,
    selection: { card: null, space: null },
    busy: false,
    error: null,
    news: [],
    who: (seat) => game.players[seat]?.name ?? `Player ${seat + 1}`,
    t: (template) => theme.text(template),
    canSend: () => false,
    pickCard: ignore,
    pickSpace: ignore,
    act: async () => false,
    open: ignore,
    close,
  };
}
