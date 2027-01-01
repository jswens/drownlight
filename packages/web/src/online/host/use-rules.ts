import { ContentError, parsePack, SECTIONS, withEdits, type PackEdits, type ThemeNames } from '@drownlight/content';
import type { GamePack } from '@drownlight/engine';
import type { PackRules, ServerInfo } from '@drownlight/protocol';
import { useCallback, useEffect, useState } from 'react';
import type { ThemeStore } from '../../theme-store.ts';
import { api, RequestFailed } from '../api.ts';
import { createServerThemeStore } from '../server-theme-store.ts';
import type { HostPageProps } from './HostWindow.tsx';

/** The rules new games get, as the host changes them. */
export interface Rules extends PackRules {
  /** The rules with the changes in them. If those no longer fit, the rules as they came. */
  pack: GamePack;
  /** Why the changes don't fit the rules any more, if so. */
  broken: string[];
  theme: string;
  themes: ThemeStore;
}

/** What is wrong, one thing per line. Empty if all is well. */
export type Problems = string[];
export type SaveRules = (change: PackEdits, names?: ThemeNames) => Promise<Problems>;

function read({ files, edits }: PackRules): Pick<Rules, 'files' | 'edits' | 'pack' | 'broken'> {
  try {
    return { files, edits, pack: parsePack(withEdits(files, edits)), broken: [] };
  } catch (error) {
    if (!(error instanceof ContentError)) throw error;
    return { files, edits, pack: parsePack(files), broken: error.problems };
  }
}

/** A change that puts everything back as it was in the files. */
export function undoAll({ files, edits }: PackRules): PackEdits {
  const game = files.game as Record<string, unknown>;
  const original = { ...files, settings: game.settings } as Record<string, Record<string, unknown>>;
  return Object.fromEntries(
    SECTIONS.map((s) => [
      s,
      Object.fromEntries(Object.keys(edits[s] ?? {}).map((id) => [id, original[s]![id] ?? null])),
    ]),
  );
}

export function useRules({ hostKey, explain }: HostPageProps) {
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [chosen, choose] = useState<{ pack: string; theme: string } | null>(null);
  const [rules, setRules] = useState<Rules | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const start = async () => {
      const found = await api.info();
      const first = found.packs[0];
      if (!current || !first) return;
      setInfo(found);
      choose({ pack: first.id, theme: first.themes.includes(first.id) ? first.id : (first.themes[0] ?? first.id) });
    };
    start().catch((e) => current && setError(explain(e)));
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!chosen) return;
    let current = true;
    setRules(null);
    setError(null);
    Promise.all([api.rules(hostKey, chosen.pack), createServerThemeStore(chosen.theme)]).then(
      ([found, themes]) => current && setRules({ ...read(found), theme: chosen.theme, themes }),
      (e) => current && setError(explain(e)),
    );
    return () => {
      current = false;
    };
    // `explain` only sets state, so an older copy of it does the same.
  }, [chosen, hostKey]);

  const save = useCallback<SaveRules>(
    async (change, names = {}) => {
      if (!chosen) return [];
      try {
        const saved = await api.changeRules(hostKey, chosen.pack, { change, theme: chosen.theme, names });
        const themes = await createServerThemeStore(chosen.theme);
        setRules({ ...read(saved), theme: chosen.theme, themes });
        return [];
      } catch (e) {
        const message = explain(e);
        return e instanceof RequestFailed && e.problems.length ? e.problems : [message];
      }
    },
    [chosen, hostKey],
  );
  return { info, chosen, choose, rules, error, save };
}
