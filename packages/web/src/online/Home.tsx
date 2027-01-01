import type { GameCreated, PlayerKind, ServerInfo } from '@drownlight/protocol';
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { knownGames } from './known-games.ts';
import { saveHostKey, savedHostKey } from './server-theme-store.ts';

function Links({ game }: { game: GameCreated }) {
  const [copied, setCopied] = useState<number | null>(null);
  const copy = async (seat: number, path: string) => {
    await navigator.clipboard.writeText(location.origin + path).then(
      () => setCopied(seat),
      () => {},
    );
  };
  return (
    <section className="panel">
      <h2>The game is ready</h2>
      <p>Send each player their own link. It works like a key: whoever has it can play as them.</p>
      <ul className="game-links">
        {game.links
          .filter((l) => l.path)
          .map(({ seat, name, path }) => (
            <li key={seat}>
              <span>
                <b>{name}</b>
                <br />
                <a className="link" href={path!}>
                  {location.origin}
                  {path}
                </a>
              </span>
              <button className="button" onClick={() => void copy(seat, path!)}>
                {copied === seat ? 'Copied' : 'Copy'}
              </button>
            </li>
          ))}
      </ul>
    </section>
  );
}

const KINDS: { id: PlayerKind; name: string }[] = [
  { id: 'human', name: 'A person' },
  { id: 'bot', name: 'A bot' },
];

function NewGame({ info, onCreated }: { info: ServerInfo; onCreated: (game: GameCreated) => void }) {
  const [packId, setPackId] = useState(info.packs[0]!.id);
  const { pack, themes } = info.packs.find((p) => p.id === packId)!;
  const [theme, setTheme] = useState(themes.includes(packId) ? packId : (themes[0] ?? ''));
  const [hostKey, setHostKey] = useState(savedHostKey);
  const [players, setPlayers] = useState<{ name: string; kind: PlayerKind }[]>([
    { name: '', kind: 'human' },
    { name: '', kind: 'human' },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (i: number, part: Partial<{ name: string; kind: PlayerKind }>) =>
    setPlayers(players.map((p, j) => (i === j ? { ...p, ...part } : p)));
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const game = await api.createGame(hostKey.trim(), { pack: packId, theme, players });
      saveHostKey(hostKey.trim());
      onCreated(game);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <h2>Start a game</h2>
      {info.packs.length > 1 && (
        <label className="field">
          Rules
          <select
            value={packId}
            onChange={(e) => {
              const next = info.packs.find((p) => p.id === e.target.value)!;
              setPackId(next.id);
              setTheme(next.themes.includes(next.id) ? next.id : (next.themes[0] ?? ''));
            }}
          >
            {info.packs.map((p) => (
              <option key={p.id}>{p.id}</option>
            ))}
          </select>
        </label>
      )}
      {themes.length > 1 && (
        <label className="field">
          Names and art
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            {themes.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </select>
        </label>
      )}
      {players.map((player, i) => (
        <div key={i} className="player-row">
          <label className="field">
            Player {i + 1}
            <input required maxLength={20} value={player.name} onChange={(e) => change(i, { name: e.target.value })} />
          </label>
          <label className="field">
            Played by
            <select value={player.kind} onChange={(e) => change(i, { kind: e.target.value as PlayerKind })}>
              {KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ))}
      <div className="side-by-side">
        <button
          type="button"
          className="button"
          disabled={players.length >= pack.players.max}
          onClick={() => setPlayers([...players, { name: '', kind: 'human' }])}
        >
          Add a player
        </button>
        <button
          type="button"
          className="button"
          disabled={players.length <= pack.players.min}
          onClick={() => setPlayers(players.slice(0, -1))}
        >
          Remove
        </button>
      </div>
      <label className="field">
        Host key
        <input
          required
          type="password"
          autoComplete="off"
          value={hostKey}
          onChange={(e) => setHostKey(e.target.value)}
        />
      </label>
      <p className="soft">The server prints the host key when it starts.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button go" disabled={busy}>
        {busy ? 'Creating…' : 'Create game'}
      </button>
    </form>
  );
}

export function Home() {
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [created, setCreated] = useState<GameCreated | null>(null);
  const [error, setError] = useState<string | null>(null);
  const games = knownGames();
  useEffect(() => {
    api.info().then(setInfo, (e: Error) => setError(e.message));
  }, []);
  return (
    <main className="page">
      <h1>Drownlight</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {created && <Links game={created} />}
      {games.length > 0 && (
        <section className="panel">
          <h2>Your games</h2>
          <ul className="game-links">
            {games.map((g) => (
              <li key={g.id}>
                <span>
                  Game {g.id}, as <b>{g.name}</b>
                </span>
                <a className="button" href={`/g/${g.id}`}>
                  Open
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel">
        <h2>Practise</h2>
        <p>Play against three bots on this device.</p>
        <a className="button" href="/practice">
          Play now
        </a>
      </section>
      {info && !created && <NewGame info={info} onCreated={setCreated} />}
      <p>
        <a className="link" href="/host">
          For the host: games, cards and rules
        </a>
      </p>
    </main>
  );
}
