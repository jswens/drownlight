import {
  adviseCard,
  BLANK_ITEMS,
  getAt,
  setAt,
  TABLE_FIELDS,
  themeKind,
  tidyItem,
  toId,
  type Table,
} from '@drownlight/content';
import type { GamePack } from '@drownlight/engine';
import { useState } from 'react';
import { EditorSheet } from '../../ui/editor/EditorSheet.tsx';
import { GameProvider, useGame } from '../../ui/game-context.tsx';
import { ItemCard } from '../../ui/parts/Card.tsx';
import { Main, Second, Sheet } from '../../ui/sheets/Sheet.tsx';
import { FieldInput, ProblemList } from './FieldInput.tsx';
import type { Rules, SaveRules } from './use-rules.ts';

export const SINGULAR: Record<Table, string> = {
  cards: 'card',
  spaces: '{word.harbour}',
  prizes: 'prize',
  tricks: '{resource.trick}',
};
type Item = Record<string, unknown>;

/** Takes out amounts of nothing. */
function withoutZeros(table: Table, item: Item): Item {
  return TABLE_FIELDS[table].reduce((result, { kind, path }) => {
    const amounts = getAt(result, path) as Record<string, number> | undefined;
    if (kind !== 'amounts' || !amounts) return result;
    return setAt(result, path, Object.fromEntries(Object.entries(amounts).filter(([, n]) => n)));
  }, item);
}

/** Changes one card, board space, prize or trick, or makes a new one when `id` is null. */
export function ItemForm({
  table,
  id,
  rules,
  save,
  onDone,
}: {
  table: Table;
  id: string | null;
  rules: Rules;
  save: SaveRules;
  /** Called with the id of an item that was just made. */
  onDone: (made?: string) => void;
}) {
  const game = useGame();
  const { pack, theme, t } = game;
  const kind = themeKind(table);
  const blank = { ...BLANK_ITEMS[table], ...(table === 'spaces' && { flag: pack.factions[0]!.id }) };
  const [item, setItem] = useState<Item>(() => (id === null ? blank : (pack[table][id] as unknown as Item)));
  // Null until typed in, so that a name changed with the picture isn't put back.
  const [name, setName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [picture, setPicture] = useState(false);

  const newId = toId(name ?? '');
  const key = `${kind}.${id ?? (newId || 'new')}`;
  const shownName = name ?? (id === null ? '' : theme.name(key));
  const shownText = text ?? (id === null ? '' : (theme.item(key).text ?? ''));
  const original = id === null ? undefined : (rules.files[table] as Record<string, unknown>)[id];
  const changed = id !== null && id in (rules.edits[table] ?? {});

  const draft = tidyItem(table, item);
  const preview = {
    ...game,
    pack: { ...pack, [table]: { ...pack[table], [key.slice(kind.length + 1)]: draft } } as GamePack,
    theme: theme.with({
      ...theme.overrides,
      [key]: { ...theme.overrides[key], name: shownName.trim() || t(`New ${SINGULAR[table]}`) },
    }),
  };
  const places = ((item.places as unknown[] | undefined) ?? []).length;
  const fields = table === 'prizes' ? TABLE_FIELDS.prizes.slice(0, places + 1) : TABLE_FIELDS[table];
  const advice = table === 'cards' ? adviseCard(item, shownText) : null;

  const send = async (value: unknown, done: () => void) => {
    setBusy(true);
    const wording = {
      ...(name !== null && { name: name.trim() }),
      ...(text !== null && { text: text.trim() }),
    };
    const names = value && Object.keys(wording).length ? { [key]: wording } : {};
    const found = await save({ [table]: { [id ?? newId]: value } }, names);
    setBusy(false);
    setRemoving(false);
    setProblems(found);
    if (!found.length) done();
  };
  const submit = () => {
    if (id === null && !newId) return setProblems(['Give it a name first.']);
    if (id === null && Object.hasOwn(pack[table], newId))
      return setProblems([`There is already one called ${theme.name(key)}.`]);
    void send(withoutZeros(table, draft), () => onDone(id === null ? newId : undefined));
  };

  return (
    <>
      <Sheet
        fixed
        title={id === null ? t(`New ${SINGULAR[table]}`) : theme.name(key)}
        actions={
          <>
            <Second onClick={() => onDone()}>Back</Second>
            <Main disabled={busy} onClick={submit}>
              {busy ? 'Saving…' : 'Save'}
            </Main>
          </>
        }
      >
        <div className="big">
          <GameProvider value={preview}>
            <ItemCard item={key} />
          </GameProvider>
        </div>
        {id === null ? (
          <p className="soft">You can add a picture once it is saved.</p>
        ) : (
          <Second onClick={() => setPicture(true)}>Change picture</Second>
        )}
        <label className="field">
          Name
          <input maxLength={40} autoComplete="off" value={shownName} onChange={(e) => setName(e.target.value)} />
        </label>
        {fields.map((field) => (
          <FieldInput
            key={field.column}
            field={field}
            value={getAt(item, field.path)}
            onChange={(value) => setItem(setAt(item, field.path, value))}
          />
        ))}
        {table === 'cards' && (
          <label className="field">
            Text
            <textarea rows={3} maxLength={240} value={shownText} onChange={(e) => setText(e.target.value)} />
            <small className="soft">Shown to players if they carry the card out by hand.</small>
          </label>
        )}
        {advice && <p className="note">{advice}</p>}
        {changed && original !== undefined && (
          <Second disabled={busy} onClick={() => void send(original, () => onDone())}>
            Put the original rules back
          </Second>
        )}
        {id !== null &&
          (removing ? (
            <div className="stack">
              <p>Remove it from new games? Games in progress keep it.</p>
              <div className="side-by-side">
                <Second onClick={() => setRemoving(false)}>Keep it</Second>
                <Main disabled={busy} onClick={() => void send(null, () => onDone())}>
                  Remove
                </Main>
              </div>
            </div>
          ) : (
            <Second onClick={() => setRemoving(true)}>{t(`Remove this ${SINGULAR[table]}`)}</Second>
          ))}
        <ProblemList problems={problems} />
      </Sheet>
      {picture && (
        <GameProvider value={{ ...game, close: () => setPicture(false) }}>
          <EditorSheet item={key} />
        </GameProvider>
      )}
    </>
  );
}
