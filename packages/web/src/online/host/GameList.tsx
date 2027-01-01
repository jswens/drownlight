import type { GameSummary } from '@drownlight/protocol';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.ts';
import { downloadBackup } from './backup.ts';
import type { HostPageProps } from './HostWindow.tsx';
import { Ago, status } from './status.tsx';

/** Every game, the one with the latest move first. */
export function GameList({ hostKey, explain }: HostPageProps) {
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  const attempt = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
    // `explain` only sets state, so an older copy of it does the same.
  }, []);
  const refresh = useCallback(
    () =>
      attempt(async () => {
        const page = await api.listGames(hostKey, null);
        setGames(page.games);
        setNext(page.next);
      }),
    [attempt, hostKey],
  );
  const more = () =>
    attempt(async () => {
      const page = await api.listGames(hostKey, next);
      const known = new Set(games?.map((g) => g.id));
      setGames([...(games ?? []), ...page.games.filter((g) => !known.has(g.id))]);
      setNext(page.next);
    });
  const backup = () =>
    attempt(async () => {
      const count = await downloadBackup(hostKey, (done) => setSaved(`Collecting game ${done}…`));
      setSaved(`Saved ${count} ${count === 1 ? 'game' : 'games'} to your downloads.`);
    }).finally(() => setSaved((text) => (text?.startsWith('Collecting') ? null : text)));

  useEffect(() => {
    void refresh();
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  return (
    <>
      <h1>All games</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <section className="panel">
        {games === null ? (
          <p>{busy ? 'Loading…' : 'The games could not be loaded.'}</p>
        ) : games.length === 0 ? (
          <p>No games yet. Start one from the front page.</p>
        ) : (
          <ul className="host-games">
            {games.map((game) => (
              <li key={game.id}>
                <a href={`/host/${game.id}`}>
                  <b>{game.players.map((p) => p.name).join(', ')}</b>
                  <span className={game.winner === null ? 'host-turn' : ''}>{status(game)}</span>
                  <span className="soft">
                    Round {game.round}. Last move <Ago at={game.updatedAt} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="side-by-side">
          <button className="button" disabled={busy} onClick={() => void refresh()}>
            Refresh
          </button>
          {next && (
            <button className="button" disabled={busy} onClick={() => void more()}>
              Show older games
            </button>
          )}
        </div>
      </section>
      <section className="panel">
        <h2>Backup</h2>
        <p>
          Downloads every game as one file, hidden cards included. Don’t open it if you’re playing. Rules, names and
          pictures you changed are not in it.
        </p>
        <button className="button" disabled={busy || !games?.length} onClick={() => void backup()}>
          Download every game
        </button>
        {saved && <p role="status">{saved}</p>}
      </section>
      <p>
        <a className="link" href="/">
          Front page
        </a>
      </p>
    </>
  );
}
