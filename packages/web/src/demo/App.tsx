import { useEffect, useState } from 'react';
import { fetchPack } from '../content.ts';
import { createLocalSession } from '../local/local-session.ts';
import type { GameSession } from '../session.ts';
import type { ThemeStore } from '../theme-store.ts';
import { GameScreen } from '../ui/GameScreen.tsx';
import { Message } from '../ui/Message.tsx';
import { createHostedThemeStore } from './hosted-theme-store.ts';

const PLAYERS = [
  { name: 'You', kind: 'human' as const },
  ...['Mara', 'Dev', 'Ines'].map((name) => ({ name, kind: 'bot' as const })),
];

/** The game against bots with no server, for trying out rules and art from a plain web page. */
export function App() {
  const [opened, setOpened] = useState<{ session: GameSession; themes: ThemeStore } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([fetchPack('drownlight'), createHostedThemeStore('drownlight')]).then(
      ([pack, themes]) => setOpened({ session: createLocalSession(pack, PLAYERS), themes }),
      (e: Error) => setError(e.message),
    );
  }, []);
  if (error)
    return (
      <main className="page">
        <h2>The game didn’t load</h2>
        <p>{error}</p>
      </main>
    );
  return opened ? <GameScreen {...opened} /> : <Message title="Setting up the table…" />;
}
