import { requiredKeys } from '@drownlight/content';
import { useState, useSyncExternalStore } from 'react';
import type { ThemeAccess } from '../../theme-store.ts';
import { useGame } from '../game-context.tsx';
import { ItemCard } from '../parts/Card.tsx';
import { Main, Sheet } from '../sheets/Sheet.tsx';
import { ItemEditor } from './ItemEditor.tsx';

const TABS = {
  card: 'Cards',
  space: 'Board spaces',
  prize: 'Prizes',
  trick: 'Tricks',
  resource: 'Resources',
  faction: 'Factions',
  word: 'Words',
  table: 'Table',
} as const;
type Tab = keyof typeof TABS;

const WORD_HINTS: Record<string, string> = {
  'word.title': 'The name of the game',
  'word.captain': 'The piece you send to a board space',
  'word.harbour': 'A board space',
  'word.wreck': 'What everyone fights over each round',
  'word.sail': 'The button that ends your round',
};

const NOTES: Record<ThemeAccess, string> = {
  all: 'Tap anything to change it. Changes are saved for everyone in this theme.',
  names: 'Tap anything to rename it. You can’t add pictures here.',
  temporary: 'Tap anything to change it. Pictures you add last until you close the page.',
  locked: 'Enter the host key to change names and pictures.',
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Unlock({ unlock }: { unlock: (key: string) => void }) {
  const [key, setKey] = useState('');
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (key.trim()) unlock(key.trim());
      }}
    >
      <label className="field">
        Host key
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      <button className="button">Unlock</button>
    </form>
  );
}

/** Browse and change every name and picture in the theme. */
export function EditorSheet({ item }: { item: string | null }) {
  const { pack, theme, themes, close } = useGame();
  const access = useSyncExternalStore(themes.subscribe, themes.getAccess);
  const [tab, setTab] = useState<Tab>('card');
  const [editing, setEditing] = useState(item);

  if (editing && access !== 'locked') {
    return (
      <ItemEditor key={editing} item={editing} access={access} onDone={() => (item ? close() : setEditing(null))} />
    );
  }
  const items = requiredKeys(pack).filter((key) => key.startsWith(`${tab}.`));
  const asCards = tab === 'card' || tab === 'space' || tab === 'prize' || tab === 'trick';
  return (
    <Sheet title="Names and art" actions={<Main onClick={close}>Done</Main>}>
      <p className="soft">{NOTES[access]}</p>
      {access === 'locked' && themes.unlock && <Unlock unlock={(key) => themes.unlock!(key)} />}
      <div className="tabs">
        {(Object.keys(TABS) as Tab[]).map((id) => (
          <button key={id} aria-pressed={id === tab} onClick={() => setTab(id)}>
            {TABS[id]}
          </button>
        ))}
      </div>
      {tab === 'word' ? (
        <div>
          {items.map((key) => (
            <button key={key} className="row word-row" disabled={access === 'locked'} onClick={() => setEditing(key)}>
              <span>
                <b>{capital(theme.name(key))}</b>
                <br />
                <span className="soft">{WORD_HINTS[key]}</span>
              </span>
              <span className="link">Change</span>
            </button>
          ))}
        </div>
      ) : (
        <div className={tab === 'prize' ? 'grid2' : 'grid3'}>
          {items.map((key) => (
            <button
              key={key}
              className={asCards ? `pick-${tab}` : 'tile'}
              disabled={access === 'locked'}
              aria-label={`Change ${theme.name(key)}`}
              onClick={() => setEditing(key)}
            >
              <ItemCard item={key} />
              {!asCards && capital(theme.name(key))}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
