import {
  comparePacks,
  decidedByOptions,
  getAt,
  packToJson,
  RULE_FIELDS,
  setAt,
  settingsToCsv,
  type Field,
  type PackEdits,
} from '@drownlight/content';
import type { GamePack } from '@drownlight/engine';
import { useState } from 'react';
import { EditorSheet } from '../../ui/editor/EditorSheet.tsx';
import { GameProvider, useGame } from '../../ui/game-context.tsx';
import { download } from './download.ts';
import { FieldInput, ProblemList } from './FieldInput.tsx';
import type { HostPageProps } from './HostWindow.tsx';
import { ImportPanel } from './ImportPanel.tsx';
import { ItemList } from './ItemList.tsx';
import { RulesFrame } from './RulesFrame.tsx';
import { undoAll, type Rules, type SaveRules } from './use-rules.ts';

interface Props {
  rules: Rules;
  save: SaveRules;
}

/** Changes not saved yet, by where they go in the pack. Kept apart, so saving something else doesn't lose them. */
type Draft = Record<string, { path: Field['path']; value: unknown }>;

function withDraft(pack: GamePack, draft: Draft): GamePack {
  return Object.values(draft).reduce((result, { path, value }) => setAt(result, path, value), pack);
}
/** Takes out amounts of nothing, which are only there while typing. */
const withoutZeros = (pack: GamePack): GamePack =>
  RULE_FIELDS.flatMap((g) => g.fields)
    .filter((f) => f.kind === 'amounts')
    .reduce((result, { path }) => {
      const amounts = Object.entries(getAt(result, path) as Record<string, number>);
      return amounts.every(([, n]) => n)
        ? result
        : setAt(result, path, Object.fromEntries(amounts.filter(([, n]) => n)));
    }, pack);

function Settings({ save }: Props) {
  const { pack, t } = useGame();
  const [draft, setDraft] = useState<Draft>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const shown = withDraft(pack, draft);
  const decided = decidedByOptions(pack);
  const change = comparePacks(pack, withoutZeros(shown));
  const dirty = Object.keys(change).length > 0;
  const set = (path: Field['path'], value: unknown) => setDraft({ ...draft, [path.join('.')]: { path, value } });

  const noteFor = ({ path }: Field): string | undefined => {
    const variant = path[0] === 'settings' && pack.variants.find((v) => v.id === decided[path[1]!]);
    return variant ? `Decided by “${t(variant.name)}” under Options.` : undefined;
  };
  const apply = async () => {
    setBusy(true);
    const found = await save(change);
    setBusy(false);
    setProblems(found);
    if (!found.length) setDraft({});
  };

  return (
    <>
      <section className="panel">
        <h2>Options</h2>
        <p>Players can switch these during a game. Choose what a new game starts with.</p>
        {shown.variants.map((variant, i) => (
          <label key={variant.id} className="field">
            {t(variant.name)}
            <select value={variant.default} onChange={(e) => set(['variants', i, 'default'], e.target.value)}>
              {variant.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {t(o.name)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>
      {RULE_FIELDS.map(({ title, fields }) => (
        <section key={title} className="panel">
          <h2>{t(title)}</h2>
          {fields.map((field) => (
            <FieldInput
              key={field.column}
              field={field}
              note={noteFor(field)}
              value={getAt(shown, field.path)}
              onChange={(value) => set(field.path, value)}
            />
          ))}
        </section>
      ))}
      {(dirty || problems.length > 0) && (
        <div className="panel host-save">
          <ProblemList problems={problems} />
          <div className="side-by-side">
            <button
              className="button"
              onClick={() => {
                setDraft({});
                setProblems([]);
              }}
            >
              Discard
            </button>
            <button className="button go" disabled={busy || !dirty} onClick={() => void apply()}>
              {busy ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const asText = ({ resources, factions, variants }: GamePack) =>
  JSON.stringify({ resources, factions, variants }, null, 2);

/** The parts with no form of their own. */
function AsText({ save }: Props) {
  const { pack } = useGame();
  const [typed, setTyped] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const apply = async () => {
    let game: PackEdits['game'];
    try {
      game = JSON.parse(typed!) as PackEdits['game'];
    } catch (error) {
      return setProblems([`This isn’t valid JSON: ${(error as Error).message}`]);
    }
    setBusy(true);
    const found = await save({ game });
    setBusy(false);
    setProblems(found);
    if (!found.length) setTyped(null);
  };
  return (
    <details className="panel">
      <summary>Factions, resources and options, as text</summary>
      <p>
        For adding a faction, a resource or an option players can switch. New ones can be named under Names and art.
      </p>
      <textarea
        className="host-code"
        aria-label="Factions, resources and options"
        rows={18}
        spellCheck={false}
        value={typed ?? asText(pack)}
        onChange={(e) => setTyped(e.target.value)}
      />
      <ProblemList problems={problems} />
      <button className="button go" disabled={busy || typed === null} onClick={() => void apply()}>
        {busy ? 'Saving…' : 'Save text'}
      </button>
    </details>
  );
}

function Files({ rules, save }: Props) {
  const game = useGame();
  const { pack, theme } = game;
  const [names, setNames] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const changed = Object.keys(rules.edits).length > 0;
  const undo = async () => {
    setProblems(await save(undoAll(rules)));
    setAsking(false);
  };
  return (
    <section className="panel">
      <h2>Everything together</h2>
      <p>
        Download all rules, cards and names as one file, to keep as a backup or to change and import. Pictures are not
        in it.
      </p>
      <div className="side-by-side wrap">
        <button className="button" onClick={() => download(`${pack.id}-rules.json`, packToJson(pack, theme))}>
          Download everything
        </button>
        <button className="button" onClick={() => download(`${pack.id}-settings.csv`, settingsToCsv(pack, theme))}>
          Download settings as a spreadsheet
        </button>
        <button className="button" onClick={() => setNames(true)}>
          Names and art
        </button>
      </div>
      {changed &&
        (asking ? (
          <>
            <p>
              Every card and rule goes back to how it came, and cards you added are removed. Names and pictures stay.
              Download everything first if you may want this back.
            </p>
            <div className="side-by-side">
              <button className="button" onClick={() => setAsking(false)}>
                Keep my changes
              </button>
              <button className="button go" onClick={() => void undo()}>
                Undo everything
              </button>
            </div>
          </>
        ) : (
          <button className="button" onClick={() => setAsking(true)}>
            Undo all changes to cards and rules
          </button>
        ))}
      <ProblemList problems={problems} />
      {names && (
        <GameProvider value={{ ...game, close: () => setNames(false) }}>
          <EditorSheet item={null} />
        </GameProvider>
      )}
    </section>
  );
}

const LISTS = { spaces: '{word.harbour+}', prizes: 'Prizes', tricks: '{resource.trick+}' } as const;

function AllRules(props: Props) {
  const { t } = useGame();
  return (
    <>
      <ImportPanel expected="spaces" {...props}>
        Use any file you can download on this page or the cards page, or cells copied from a spreadsheet. What isn’t in
        the import stays as it is.
      </ImportPanel>
      <Settings {...props} />
      {(Object.keys(LISTS) as (keyof typeof LISTS)[]).map((table) => (
        <section key={table} className="panel">
          <h2>{t(LISTS[table])}</h2>
          <ItemList table={table} {...props} />
        </section>
      ))}
      <AsText {...props} />
      <Files {...props} />
    </>
  );
}

/** Settings, and everything else a game is made of apart from its cards. */
export const RulesPage = (props: HostPageProps) => (
  <RulesFrame
    {...props}
    title="Rules"
    intro="Changes reach new games only. Games in progress keep the rules they started with."
    Body={AllRules}
  />
);
