import type { GameWatched, HiddenCards } from '@drownlight/protocol';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ThemeStore } from '../../theme-store.ts';
import { GameProvider, useGame, type Game } from '../../ui/game-context.tsx';
import { HandCard, PrizeCard, SpaceCard, TrickCard } from '../../ui/parts/Card.tsx';
import { Mat } from '../../ui/parts/Mat.tsx';
import { Nameplates } from '../../ui/parts/Nameplates.tsx';
import { Amounts } from '../../ui/parts/Picture.tsx';
import { Boat } from '../../ui/parts/Pieces.tsx';
import { LogLines } from '../../ui/sheets/news-sheets.tsx';
import '../../ui/modes/table/table.css';
import { api } from '../api.ts';
import { followMoves } from '../live.ts';
import { createServerThemeStore } from '../server-theme-store.ts';
import type { HostPageProps } from './HostWindow.tsx';
import { Ago, status } from './status.tsx';

const NOTHING = async () => false;
const ignore = () => {};

/** What the board needs to draw itself for someone who isn't at the table: no seat, no cards and no moves. */
function asWatcher({ game, pack, view }: GameWatched, themes: ThemeStore, theme: Game['theme']): Game {
  const own = { hand: [], deck: [], discard: [], tricks: [], trickOrder: 'never' } as const;
  const watched = { ...view, seat: -1, own: { ...own, hand: [], deck: [], discard: [], tricks: [] }, canUndo: false };
  return {
    session: {
      game,
      pack,
      getSnapshot: () => ({ seq: game.seq, view: watched }),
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
    act: NOTHING,
    open: ignore,
    close: ignore,
  };
}

const Cards = ({ title, ids, kind }: { title: string; ids: string[]; kind: 'card' | 'trick' }) => (
  <div>
    <h3>
      {title} ({ids.length})
    </h3>
    {ids.length > 0 && (
      <div className="host-cards">
        {ids.map((id, i) => (kind === 'card' ? <HandCard key={i} id={id} /> : <TrickCard key={i} id={id} />))}
      </div>
    )}
  </div>
);

function Player({ watched, seat, hidden }: { watched: GameWatched; seat: number; hidden: HiddenCards | null }) {
  const { t } = useGame();
  const { game, view } = watched;
  const player = view.players[seat]!;
  const cards = hidden?.players[seat];
  const turn = view.waitingFor.includes(seat) ? 'Playing now' : player.done ? 'Finished the round' : 'Waiting';
  return (
    <section className="panel">
      <h2>
        <Boat seat={seat} /> {game.players[seat]?.name}
      </h2>
      <p>
        {game.players[seat]?.kind === 'bot' && 'Bot. '}
        {view.phase !== 'over' && `${turn}. `}
        {t(`{word.captain*${player.captains}} left this round.`)}
      </p>
      <Amounts of={player.stores} />
      <Amounts of={player.standing} />
      {cards ? (
        <>
          <Cards title="Hand" ids={cards.hand} kind="card" />
          <Cards title={t('{resource.trick+}')} ids={cards.tricks} kind="trick" />
          <Cards title="Deck, in no order" ids={cards.deck} kind="card" />
          <Cards title="Used" ids={cards.discard} kind="card" />
        </>
      ) : (
        <p className="soft">
          Hidden: {player.counts.hand} in hand, {player.counts.deck} in the deck,{' '}
          {t(`{resource.trick*${player.counts.tricks}}`)}
        </p>
      )}
    </section>
  );
}

function Watching({
  watched,
  themes,
  hidden,
}: {
  watched: GameWatched;
  themes: ThemeStore;
  hidden: HiddenCards | null;
}) {
  const theme = useSyncExternalStore(themes.subscribe, themes.getTheme);
  const { pack, view } = watched;
  const spaces = Object.keys(pack.spaces);
  return (
    <GameProvider value={asWatcher(watched, themes, theme)}>
      {/* Disabled, because nothing on the host's board can be pressed. */}
      <fieldset disabled className="board host-board" aria-label="The table">
        <div className="mat">
          <Mat />
        </div>
        {spaces.slice(0, 3).map((id) => (
          <SpaceCard key={id} id={id} />
        ))}
        <PrizeCard id={view.prize} />
        <Nameplates />
        {spaces.slice(3).map((id) => (
          <SpaceCard key={id} id={id} />
        ))}
      </fieldset>
      {view.players.map((_, seat) => (
        <Player key={seat} watched={watched} seat={seat} hidden={hidden} />
      ))}
      <section className="panel">
        <h2>Log</h2>
        <LogLines events={[...view.log].reverse()} />
      </section>
    </GameProvider>
  );
}

/** One game as everyone at the table sees it, kept up to date. Hidden cards are only fetched when asked for. */
export function WatchGame({ id, hostKey, explain }: HostPageProps & { id: string }) {
  const [opened, setOpened] = useState<{ watched: GameWatched; themes: ThemeStore } | null>(null);
  const [hidden, setHidden] = useState<HiddenCards | null>(null);
  const [error, setError] = useState<string | null>(null);
  const revealed = useRef(false);

  const reveal = async (show: boolean) => {
    revealed.current = show;
    if (!show) return setHidden(null);
    try {
      const cards = await api.hiddenCards(hostKey, id);
      if (revealed.current) setHidden(cards);
    } catch (e) {
      setError(explain(e));
    }
  };

  useEffect(() => {
    const stop = new AbortController();
    let seq = -1;
    const refresh = async () => {
      const watched = await api.watchGame(hostKey, id);
      if (stop.signal.aborted || watched.game.seq <= seq) return;
      seq = watched.game.seq;
      setOpened((before) => before && { ...before, watched });
      if (revealed.current) await reveal(true);
    };
    const start = async () => {
      const watched = await api.watchGame(hostKey, id);
      const themes = await createServerThemeStore(watched.game.theme);
      if (stop.signal.aborted) return;
      seq = watched.game.seq;
      setOpened({ watched, themes });
      followMoves(watched.live, id, hostKey, stop.signal, (latest) => {
        if (latest === null || latest > seq) void refresh().catch(ignore);
      });
    };
    start().catch((e) => !stop.signal.aborted && setError(explain(e)));
    return () => stop.abort();
  }, [id, hostKey]);

  return (
    <>
      <p>
        <a className="link" href="/host">
          All games
        </a>
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!opened && !error && <h2>Setting up the table…</h2>}
      {opened && (
        <>
          <div>
            <h1>{status(opened.watched.game)}</h1>
            <p>
              Round {opened.watched.view.round}, first to {opened.watched.pack.settings.winAt}. Last move{' '}
              <Ago at={opened.watched.game.updatedAt} />
            </p>
          </div>
          <button className="button" aria-pressed={!!hidden} onClick={() => void reveal(!hidden)}>
            {hidden ? 'Cover hidden cards' : 'Reveal hidden cards'}
          </button>
          <Watching {...opened} hidden={hidden} />
        </>
      )}
    </>
  );
}
