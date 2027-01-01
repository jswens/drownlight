import { tableToCsv, themeKind, type Table } from '@drownlight/content';
import { useState } from 'react';
import { useGame } from '../../ui/game-context.tsx';
import { ItemCard } from '../../ui/parts/Card.tsx';
import { download } from './download.ts';
import { ItemForm, SINGULAR } from './ItemForm.tsx';
import type { Rules, SaveRules } from './use-rules.ts';

const MANY = 12;

/** Every card, or everything else of one kind, with buttons to change them and to add one. */
export function ItemList({ table, rules, save }: { table: Table; rules: Rules; save: SaveRules }) {
  const { pack, theme, t } = useGame();
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [search, setSearch] = useState('');
  const kind = themeKind(table);
  const ids = Object.keys(pack[table]);
  const found = ids.filter((id) =>
    `${theme.name(`${kind}.${id}`)} ${id}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const notes = (id: string): string => {
    const edited = id in (rules.edits[table] ?? {});
    const state = !edited ? '' : id in (rules.files[table] as object) ? 'Changed. ' : 'Added. ';
    if (table !== 'cards') return state;
    const { cost, copies } = pack.cards[id]!;
    const start = pack.start.deck[id] ?? 0;
    const shop = cost !== undefined && copies ? `Price ${cost}, ${copies} in the shop. ` : '';
    return state + shop + (start ? `${start} to start.` : shop ? '' : 'Not in play.');
  };

  return (
    <>
      <div className="side-by-side wrap">
        <button className="button go" onClick={() => setEditing({ id: null })}>
          {t(`Add a ${SINGULAR[table]}`)}
        </button>
        <button className="button" onClick={() => download(`${pack.id}-${table}.csv`, tableToCsv(pack, theme, table))}>
          Download as a spreadsheet
        </button>
      </div>
      {ids.length > MANY && (
        <label className="field">
          Find
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      )}
      {!found.length && <p>Nothing has that name.</p>}
      <div className={`host-items ${table}`}>
        {found.map((id) => (
          <button
            key={id}
            className={`pick-${kind}`}
            aria-label={`Change ${theme.name(`${kind}.${id}`)}`}
            onClick={() => setEditing({ id })}
          >
            <ItemCard item={`${kind}.${id}`} />
            {notes(id) && <small>{notes(id)}</small>}
          </button>
        ))}
      </div>
      {editing && (
        <ItemForm
          key={editing.id}
          table={table}
          id={editing.id}
          rules={rules}
          save={save}
          onDone={(made) => setEditing(made ? { id: made } : null)}
        />
      )}
    </>
  );
}
