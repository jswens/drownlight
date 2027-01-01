import { createGame, publicView } from '@drownlight/engine';
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { GameProvider } from '../../ui/game-context.tsx';
import { ProblemList } from './FieldInput.tsx';
import type { HostPageProps } from './HostWindow.tsx';
import { lookingOn } from './looking-on.ts';
import { undoAll, useRules, type Rules, type SaveRules } from './use-rules.ts';

type Body = (props: { rules: Rules; save: SaveRules }) => ReactNode;

function Ready({ rules, save, Body }: { rules: Rules; save: SaveRules; Body: Body }) {
  const { pack, themes, theme: themeId, broken } = rules;
  const theme = useSyncExternalStore(themes.subscribe, themes.getTheme);
  const [problems, setProblems] = useState<string[]>([]);
  // Cards draw themselves from a game, so they get one that nobody plays.
  const view = useMemo(
    () => publicView(createGame(pack, { seed: 1, players: pack.players.min, variants: {} })),
    [pack],
  );
  const game = lookingOn({ game: { id: 'rules', theme: themeId, players: [] }, pack, view, themes, theme });
  return (
    <GameProvider value={game}>
      {broken.length > 0 && (
        <section className="panel">
          <h2>Your changes are not in use</h2>
          <p>
            They don’t fit the newest version of the rules files, so new games use those files as they are. Put these
            right with an import, or undo your changes.
          </p>
          <ProblemList problems={broken} />
          <button className="button" onClick={() => void save(undoAll(rules)).then(setProblems)}>
            Undo all my changes
          </button>
          <ProblemList problems={problems} />
        </section>
      )}
      <Body rules={rules} save={save} />
    </GameProvider>
  );
}

/** What the cards page and the rules page share: loading the rules, and choosing which ones if there are several. */
export function RulesFrame({
  title,
  intro,
  Body,
  ...props
}: HostPageProps & { title: string; intro: string; Body: Body }) {
  const { info, chosen, choose, rules, error, save } = useRules(props);
  const themes = info?.packs.find((p) => p.id === chosen?.pack)?.themes ?? [];
  const pick = (label: string, value: string, ids: string[], onChange: (id: string) => void) =>
    ids.length > 1 && (
      <label className="field">
        {label}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {ids.map((id) => (
            <option key={id}>{id}</option>
          ))}
        </select>
      </label>
    );
  return (
    <>
      <h1>{title}</h1>
      <p>{intro}</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {info && chosen && (
        <>
          {pick(
            'Rules',
            chosen.pack,
            info.packs.map((p) => p.id),
            (id) => {
              const next = info.packs.find((p) => p.id === id)!;
              choose({ pack: id, theme: next.themes.includes(id) ? id : (next.themes[0] ?? id) });
            },
          )}
          {pick('Names and art', chosen.theme, themes, (theme) => choose({ ...chosen, theme }))}
        </>
      )}
      {rules ? <Ready rules={rules} save={save} Body={Body} /> : !error && <p>Loading…</p>}
    </>
  );
}
