import { useState, type ReactNode } from 'react';
import { forget } from '../../storage.ts';
import { RequestFailed } from '../api.ts';
import { HOST_KEY, saveHostKey, savedHostKey } from '../server-theme-store.ts';
import { GameList } from './GameList.tsx';
import './host.css';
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

const Page = ({ children }: { children: ReactNode }) => <main className="page host">{children}</main>;

/** The host's window: every game at `/host`, and one of them at `/host/<game>`. Only for looking, never for playing. */
export function HostWindow({ gameId }: { gameId: string | null }) {
  const [hostKey, setHostKey] = useState(savedHostKey);
  const [wrong, setWrong] = useState(false);
  if (!hostKey)
    return (
      <Page>
        <h1>All games</h1>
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
  return <Page>{gameId ? <WatchGame id={gameId} {...props} /> : <GameList {...props} />}</Page>;
}
