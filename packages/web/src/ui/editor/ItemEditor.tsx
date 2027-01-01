import type { ThemeOverride } from '@drownlight/content';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { ThemeAccess } from '../../theme-store.ts';
import { GameProvider, useGame } from '../game-context.tsx';
import { ItemCard } from '../parts/Card.tsx';
import { Main, Second, Sheet } from '../sheets/Sheet.tsx';
import { shrinkPicture } from './shrink-picture.ts';

type PlacedArt = { file: string; x: number; y: number; zoom: number };
const placed = (art: ThemeOverride['art']): PlacedArt | null =>
  !art ? null : typeof art === 'string' ? { file: art, x: 50, y: 50, zoom: 1 } : art;
const percent = (n: number) => Math.round(Math.min(100, Math.max(0, n)));

/** Changes one name and picture, with a live preview. */
export function ItemEditor({
  item,
  access,
  onDone,
}: {
  item: string;
  access: Exclude<ThemeAccess, 'locked'>;
  onDone: () => void;
}) {
  const game = useGame();
  const { theme, themes } = game;
  const before = theme.overrides[item] ?? {};
  /** Something added in the app has no original, so its name can only be changed, not put back. */
  const base = theme.base[item] ?? { ...before, name: theme.name(item) };
  const [names, setNames] = useState({ name: before.name ?? '', plural: before.plural ?? '', text: before.text ?? '' });
  const [art, setArt] = useState(placed(before.art));
  const [picture, setPicture] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; art: PlacedArt } | null>(null);

  const [kind] = item.split('.');
  const canChangeArt = access !== 'names' && kind !== 'word';
  const canRename = kind !== 'table';
  const change = useMemo<ThemeOverride>(
    () => ({
      ...(names.name.trim() && { name: names.name.trim() }),
      ...(names.plural.trim() && { plural: names.plural.trim() }),
      ...(names.text.trim() && { text: names.text.trim() }),
      ...(art && { art }),
    }),
    [names, art],
  );
  const preview = useMemo(
    () => ({ ...game, theme: theme.with({ ...theme.overrides, [item]: change }) }),
    [game, theme, item, change],
  );

  useEffect(
    () => () => {
      if (art?.file.startsWith('blob:')) URL.revokeObjectURL(art.file);
    },
    [art?.file],
  );

  const choose = async (file: File | undefined) => {
    if (!file) return;
    try {
      const small = await shrinkPicture(file, kind === 'resource' || kind === 'faction' ? 'token' : 'card');
      setPicture(small);
      setArt({ file: URL.createObjectURL(small), x: 50, y: 50, zoom: 1 });
      setError(null);
    } catch {
      setError('That picture couldn’t be opened. Try a JPG or PNG.');
    }
  };
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await themes.save(item, change, picture);
      onDone();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };
  const startDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!art) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, art };
  };
  const moveDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { x, y, art: from } = drag.current;
    const speed = 110 / Math.max(1, from.zoom * 0.7);
    const box = e.currentTarget.querySelector('.picture, .token-custom')?.getBoundingClientRect();
    if (box)
      setArt({
        ...from,
        x: percent(from.x - ((e.clientX - x) / box.width) * speed),
        y: percent(from.y - ((e.clientY - y) / box.height) * speed),
      });
  };
  const field = (key: 'name' | 'plural', label: string, placeholder: string) => (
    <label className="field">
      {label}
      <input
        maxLength={40}
        autoComplete="off"
        value={names[key]}
        placeholder={placeholder}
        onChange={(e) => setNames({ ...names, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <Sheet
      title={canRename ? `Change name${canChangeArt ? ' and art' : ''}` : `Change ${base.name.toLowerCase()}`}
      actions={
        <>
          <Second onClick={onDone}>Back</Second>
          <Main disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Main>
        </>
      }
    >
      <div
        className={`big ${art ? 'draggable' : ''}`}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <GameProvider value={preview}>
          <ItemCard item={item} />
        </GameProvider>
      </div>
      {canChangeArt && (
        <div className="stack">
          <div className="side-by-side">
            <label className="button alt file-button">
              {art ? 'Choose another picture' : 'Choose a picture'}
              <input type="file" accept="image/*" onChange={(e) => void choose(e.target.files?.[0])} />
            </label>
            {art && (
              <Second
                onClick={() => {
                  setArt(null);
                  setPicture(null);
                }}
              >
                Original art
              </Second>
            )}
          </div>
          {art && (
            <>
              <label className="field zoom">
                Zoom
                <input
                  type="range"
                  min="1"
                  max="4"
                  step="0.05"
                  value={art.zoom}
                  onChange={(e) => setArt({ ...art, zoom: Number(e.target.value) })}
                />
              </label>
              <p className="soft">Drag the picture to move it inside the frame.</p>
            </>
          )}
        </div>
      )}
      {canRename && field('name', 'Name', base.name)}
      {base.plural && field('plural', 'More than one', base.plural)}
      {base.text && (
        <label className="field">
          Card text
          <textarea
            rows={3}
            maxLength={240}
            value={names.text}
            placeholder={theme.text(base.text)}
            onChange={(e) => setNames({ ...names, text: e.target.value })}
          />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}
