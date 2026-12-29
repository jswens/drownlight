import { useSyncExternalStore, type ComponentType } from 'react';
import { Observable } from '../../session.ts';
import { recall, remember } from '../../storage.ts';
import { CompactMode } from './compact/CompactMode.tsx';
import { TableMode } from './table/TableMode.tsx';

/**
 * Ways to show a game. A mode is one component that draws what `useGame()` gives it.
 * To add one, write the component in its own folder and list it here.
 */
export const MODES = {
  table: { name: 'Tabletop', Mode: TableMode },
  compact: { name: 'Compact list', Mode: CompactMode },
} satisfies Record<string, { name: string; Mode: ComponentType }>;

export type ModeId = keyof typeof MODES;

const saved = recall<string>('mode');
const chosen = new Observable<ModeId>(saved && saved in MODES ? (saved as ModeId) : 'table');

export function setMode(id: ModeId): void {
  chosen.set(id);
  remember('mode', id);
}

export function useMode() {
  const id = useSyncExternalStore(chosen.subscribe, chosen.get);
  return { id, ...MODES[id] };
}
