import {
  comparePacks,
  ContentError,
  parsePack,
  readImport,
  SECTIONS,
  TABLES,
  themeKind,
  withEdits,
  type PackEdits,
  type Section,
  type Table,
} from '@drownlight/content';
import type { GamePack } from '@drownlight/engine';
import { useMemo, useState } from 'react';
import { useGame } from '../../ui/game-context.tsx';
import { ProblemList } from './FieldInput.tsx';
import type { Rules, SaveRules } from './use-rules.ts';

const TITLES: Record<Section, string> = {
  cards: 'Cards',
  spaces: '{word.harbour+}',
  prizes: 'Prizes',
  tricks: '{resource.trick+}',
  settings: 'Settings',
  game: 'Other rules',
};
const SHOWN = 8;
const isTable = (section: Section): section is Table => (TABLES as readonly string[]).includes(section);
const listed = (names: string[]) =>
  names.slice(0, SHOWN).join(', ') + (names.length > SHOWN ? ` and ${names.length - SHOWN} more` : '');

/** Brings in many changes at once, and shows what they come to before anything is saved. */
export function ImportPanel({
  rules,
  save,
  expected,
  children,
}: {
  rules: Rules;
  save: SaveRules;
  expected: Table;
  children: string;
}) {
  const { pack, theme, t } = useGame();
  const [text, setText] = useState('');
  const [replaced, setReplaced] = useState<Table[]>([]);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const result = useMemo(() => {
    if (!text.trim()) return null;
    const found = readImport(text, pack, theme, expected);
    const change: PackEdits = { ...found.change };
    for (const table of found.tables.filter((t) => replaced.includes(t)))
      change[table] = { ...Object.fromEntries(Object.keys(pack[table]).map((id) => [id, null])), ...change[table] };
    let after: GamePack | null = null;
    const problems = [...found.problems];
    if (!problems.length) {
      try {
        after = parsePack(withEdits(withEdits(rules.files, rules.edits), change));
      } catch (error) {
        if (!(error instanceof ContentError)) throw error;
        problems.push(...error.problems);
      }
    }
    const differences = after ? comparePacks(pack, after) : {};
    const names = Object.entries(found.names).filter(([key, wording]) => {
      const now = theme.item(key);
      return Object.entries(wording).some(
        ([part, value]) => (value || undefined) !== now[part as keyof typeof wording],
      );
    });
    return { ...found, change, problems, differences, names: Object.fromEntries(names) };
  }, [text, replaced, pack, theme, rules, expected]);

  const show = (next: string) => {
    setText(next);
    setReplaced([]);
    setRefused([]);
    setSaved(false);
  };
  const open = async (file: File | undefined) => file && show(await file.text());
  const apply = async () => {
    setBusy(true);
    const problems = await save(result!.change, result!.names);
    setBusy(false);
    setRefused(problems);
    if (problems.length) return;
    show('');
    setSaved(true);
  };

  const label = (section: Section, id: string) => {
    if (!isTable(section)) return id;
    const key = `${themeKind(section)}.${id}`;
    return result?.names[key]?.name || theme.name(key);
  };
  const lines = SECTIONS.flatMap((section) => {
    const entries = Object.entries(result?.differences[section] ?? {});
    const existing = isTable(section) ? pack[section] : null;
    const groups = {
      added: entries.filter(([id]) => existing && !Object.hasOwn(existing, id)),
      changed: entries.filter(([id, value]) => value !== null && (!existing || Object.hasOwn(existing, id))),
      removed: entries.filter(([, value]) => value === null),
    };
    return Object.entries(groups).flatMap(([what, group]) =>
      group.length
        ? [`${t(TITLES[section])} ${what}, ${group.length}: ${listed(group.map(([id]) => label(section, id)))}`]
        : [],
    );
  });
  const renamed = Object.keys(result?.names ?? {}).length;
  if (renamed) lines.push(`Names and texts set: ${renamed}`);

  return (
    <details className="panel host-import">
      <summary>Import many at once</summary>
      <p>{children}</p>
      <div className="side-by-side">
        <label className="button alt file-button">
          Choose a file
          <input
            type="file"
            accept=".csv,.tsv,.txt,.json"
            onChange={(e) => {
              void open(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {text && (
          <button className="button" onClick={() => show('')}>
            Clear
          </button>
        )}
      </div>
      <label className="field">
        Or paste it here
        <textarea
          className="host-code"
          rows={6}
          spellCheck={false}
          value={text}
          onChange={(e) => show(e.target.value)}
        />
      </label>
      {result && (
        <>
          {result.tables.map((table) => (
            <label key={table} className="check">
              <input
                type="checkbox"
                checked={replaced.includes(table)}
                onChange={(e) =>
                  setReplaced(e.target.checked ? [...replaced, table] : replaced.filter((other) => other !== table))
                }
              />
              <span>
                {t(`Remove ${TITLES[table].replace(/^[A-Z]/, (c) => c.toLowerCase())} that aren’t in the import`)}
              </span>
            </label>
          ))}
          <ProblemList problems={[...new Set(result.problems)]} />
          {result.warnings.length > 0 && (
            <ul className="note host-lines">
              {result.warnings.slice(0, SHOWN).map((w) => (
                <li key={w}>{w}</li>
              ))}
              {result.warnings.length > SHOWN && <li>and {result.warnings.length - SHOWN} more like these</li>}
            </ul>
          )}
          {!result.problems.length &&
            (lines.length ? (
              <>
                <h3>This will change</h3>
                <ul className="host-lines">
                  {lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Everything in it is already as it is now.</p>
            ))}
          <ProblemList problems={refused} />
          <button
            className="button go"
            disabled={busy || result.problems.length > 0 || !lines.length}
            onClick={() => void apply()}
          >
            {busy ? 'Saving…' : 'Save these changes'}
          </button>
        </>
      )}
      {saved && <p role="status">Saved. New games will use these.</p>}
    </details>
  );
}
