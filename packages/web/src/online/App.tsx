import { useEffect, useState } from 'react';
import { createLocalSession } from '../local/local-session.ts';
import type { GameSession } from '../session.ts';
import type { ThemeStore } from '../theme-store.ts';
import { GameScreen } from '../ui/GameScreen.tsx';
import { Message } from '../ui/Message.tsx';
import { api } from './api.ts';
import { Home } from './Home.tsx';
import { HostWindow } from './host/HostWindow.tsx';
import { knownGames, rememberGame } from './known-games.ts';
import { openRemoteSession, type RemoteSession } from './remote-session.ts';
import { createServerThemeStore } from './server-theme-store.ts';

const PRACTICE = {
  pack: 'drownlight',
  players: [
    { name: 'You', kind: 'human' },
    { name: 'Mara', kind: 'bot' },
    { name: 'Dev', kind: 'bot' },
    { name: 'Ines', kind: 'bot' },
  ],
} as const;

/** A private link is `/g/<game>#<key>`. The key is moved out of the address bar, so it isn't shared by accident. */
function takeToken(id: string): string {
  const token = location.hash.slice(1);
  if (token) history.replaceState(null, '', location.pathname);
  return token || (knownGames().find((g) => g.id === id)?.token ?? '');
}

async function openOnline(id: string): Promise<{ session: RemoteSession; themes: ThemeStore }> {
  const token = takeToken(id);
  const session = await openRemoteSession(id, token);
  const { view } = session.getSnapshot();
  rememberGame({ id, token, name: session.game.players[view.seat]?.name ?? '' });
  return { session, themes: await createServerThemeStore(session.game.theme) };
}

async function openPractice(): Promise<{ session: GameSession; themes: ThemeStore }> {
  const found = (await api.info()).packs.find((p) => p.id === PRACTICE.pack);
  if (!found) throw new Error(`The server has no ${PRACTICE.pack} pack.`);
  return {
    session: createLocalSession(found.pack, [...PRACTICE.players]),
    themes: await createServerThemeStore(PRACTICE.pack),
  };
}

/** The app when it is served by the Drownlight server. */
export function App() {
  const host = /^\/host(?:\/([\w-]+))?\/?$/.exec(location.pathname);
  return host ? <HostWindow gameId={host[1] ?? null} /> : <PlayerApp />;
}

function PlayerApp() {
  const gameId = /^\/g\/([\w-]+)$/.exec(location.pathname)?.[1];
  const practice = location.pathname === '/practice';
  const [opened, setOpened] = useState<{ session: GameSession; themes: ThemeStore } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!gameId && !practice) return;
    let current = true;
    let close = () => {};
    (gameId ? openOnline(gameId) : openPractice()).then(
      (game) => {
        close = () => ('close' in game.session ? (game.session as RemoteSession).close() : undefined);
        if (current) setOpened(game);
        else close();
      },
      (e: Error) => current && setError(e.message),
    );
    return () => {
      current = false;
      close();
    };
  }, [gameId, practice]);

  if (!gameId && !practice) return <Home />;
  if (error) return <Message title="This game didn’t open">{error}</Message>;
  if (!opened) return <Message title="Setting up the table…" />;
  return <GameScreen session={opened.session} themes={opened.themes} />;
}
