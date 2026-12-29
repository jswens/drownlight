import { cardFits, whyBlocked, type Move } from '@drownlight/engine';
import { useState, useSyncExternalStore } from 'react';
import type { GameSession } from '../session.ts';
import { recall, remember } from '../storage.ts';
import type { ThemeStore } from '../theme-store.ts';
import { GameProvider, type Game, type Selection } from './game-context.tsx';
import { useMode } from './modes/index.ts';
import { Sheets } from './sheets/index.tsx';
import { automaticSheet, newsFor, NOTHING_SEEN, type Seen, type SheetState } from './sheets/sheet-state.ts';

const NOTHING: Selection = { card: null, space: null };

/** Connects a game session and a theme to the screen. It holds what the player is doing, never the rules. */
export function GameScreen({ session, themes }: { session: GameSession; themes: ThemeStore }) {
  const { view } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const theme = useSyncExternalStore(themes.subscribe, themes.getTheme);
  const { Mode } = useMode();
  const seenKey = `seen.${session.game.id}.${view.seat}`;
  const [seen, setSeen] = useState<Seen>(() => ({ ...NOTHING_SEEN, ...recall<Seen>(seenKey) }));
  const [selection, select] = useState<Selection>(NOTHING);
  const [opened, setOpened] = useState<SheetState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { pack } = session;
  const sheet = opened ?? automaticSheet(view, seen);
  const lastId = view.log.at(-1)?.id ?? 0;
  const markSeen = (change: Partial<Seen>) => {
    const next = { ...seen, ...change };
    setSeen(next);
    remember(seenKey, next);
  };

  const game: Game = {
    session,
    themes,
    pack,
    theme,
    view,
    selection,
    busy,
    error,
    myTurn: view.waitingFor.includes(view.seat),
    news: newsFor(view, seen),
    who: (seat) => (seat === view.seat ? 'You' : (session.game.players[seat]?.name ?? `Player ${seat + 1}`)),
    t: (template) => theme.text(template),
    canSend: (card, space) =>
      view.phase === 'place' &&
      view.waitingFor.includes(view.seat) &&
      (view.players[view.seat]?.captains ?? 0) > 0 &&
      cardFits(pack, card, space) &&
      !whyBlocked(pack, view, view.seat, space),
    pickCard(index) {
      const card = view.own.hand[index];
      if (card && selection.space && selection.card !== index && game.canSend(card, selection.space)) {
        select({ card: index, space: null });
        setOpened({ kind: 'send', card, space: selection.space });
      } else select({ card: selection.card === index ? null : index, space: null });
    },
    pickSpace(space) {
      const card = selection.card === null ? undefined : view.own.hand[selection.card];
      if (card && game.canSend(card, space)) setOpened({ kind: 'send', card, space });
      else select({ card: selection.card, space: selection.space === space ? null : space });
    },
    async act(move: Move) {
      setBusy(true);
      setError(null);
      markSeen({ log: lastId });
      try {
        await session.submit(move);
        select(NOTHING);
        return true;
      } catch (e) {
        setError((e as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    open: setOpened,
    close() {
      setOpened(null);
      setError(null);
      if (sheet?.kind === 'battle') markSeen({ battleRound: view.lastBattle?.round ?? 0 });
      else if (sheet?.kind === 'over') markSeen({ over: true });
      else if (sheet?.kind === 'log' || sheet?.kind === 'catchUp') markSeen({ log: lastId });
    },
  };

  return (
    <GameProvider value={game}>
      <Mode />
      {sheet && <Sheets sheet={sheet} />}
    </GameProvider>
  );
}
