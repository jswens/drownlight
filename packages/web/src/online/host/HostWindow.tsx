import { useState, type ReactNode } from 'react';
import { forget } from '../../storage.ts';
import { RequestFailed } from '../api.ts';
import { HOST_KEY, saveHostKey, savedHostKey } from '../server-theme-store.ts';
import { GameList } from './GameList.tsx';
import './host.css';
import { CardsPage } from './CardsPage.tsx';
import { RulesPage } from './RulesPage.tsx';
import { WatchGame } from './WatchGame.tsx';

export interface HostPageProps {
  hostKey: string;
  /** Turns a failed request into a message. A wrong key goes back to asking for one. */
  explain(error: unknown): string;
}

function AskForKey({ wrong, onKey }: { wrong: boolean; onKey: (key: string) => void }) {
  const [key, setKey] = useState('');
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        onKey(key.trim());
      }}
    >
      <label className="field">
        Host key
        <input required type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      {wrong && (
        <p className="error" role="alert">
          That host key is not right.
        </p>
      )}
      <button className="button go">Open</button>
    </form>
  );
}

const PAGES = { '': 'Games', cards: 'Cards', rules: 'Rules' } as const;

const Page = ({ at, children }: { at: string; children: ReactNode }) => (
  <main className="page host">
    <nav className="host-nav" aria-label="Host">
      {Object.entries(PAGES).map(([path, name]) => (
        <a key={path} href={path ? `/host/${path}` : '/host'} aria-current={path === at ? 'page' : undefined}>
          {name}
        </a>
      ))}
    </nav>
    {children}
  </main>
);

/**
 * The host's window. `/host` lists every game and `/host/<game>` shows one, for looking and never for playing.
 * `/host/cards` and `/host/rules` change what new games are made of. Games have longer ids, so they can't be confused.
 */
export function HostWindow({ at }: { at: string }) {
  const [hostKey, setHostKey] = useState(savedHostKey);
  const [wrong, setWrong] = useState(false);
  if (!hostKey)
    return (
      <Page at={at}>
        <h1>For the host</h1>
        <AskForKey
          wrong={wrong}
          onKey={(key) => {
            saveHostKey(key);
            setHostKey(key);
          }}
        />
      </Page>
    );
  const props: HostPageProps = {
    hostKey,
    explain(error) {
      if (error instanceof RequestFailed && error.code === 'unauthorized') {
        forget(HOST_KEY);
        setHostKey('');
        setWrong(true);
      }
      return (error as Error).message;
    },
  };
  const page =
    at === '' ? (
      <GameList {...props} />
    ) : at === 'cards' ? (
      <CardsPage {...props} />
    ) : at === 'rules' ? (
      <RulesPage {...props} />
    ) : (
      <WatchGame id={at} {...props} />
    );
  return <Page at={at}>{page}</Page>;
}
