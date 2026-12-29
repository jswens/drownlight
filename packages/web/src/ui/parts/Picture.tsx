import { amountKey } from '@drownlight/content';
import type { Amounts as AmountsOf } from '@drownlight/engine';
import { Fragment } from 'react';
import { useGame } from '../game-context.tsx';

/** An item's picture. A custom one that can't be loaded falls back to the original. */
function Image({ item }: { item: string }) {
  const { theme } = useGame();
  const picture = theme.picture(item);
  if (!picture) return null;
  const at = `${picture.x}% ${picture.y}%`;
  const original = theme.originalSrc(item);
  return (
    <img
      key={picture.src}
      src={picture.src}
      alt=""
      draggable={false}
      style={
        picture.custom ? { objectPosition: at, transformOrigin: at, transform: `scale(${picture.zoom})` } : undefined
      }
      onError={(e) => {
        if (picture.custom && original && !e.currentTarget.src.endsWith(original)) {
          e.currentTarget.removeAttribute('style');
          e.currentTarget.src = original;
        }
      }}
    />
  );
}

export const Picture = ({ item }: { item: string }) => (
  <span className="picture">
    <Image item={item} />
  </span>
);

/** A small symbol for a resource or faction. Custom pictures are cropped to a round token or a flag. */
export function Token({ item }: { item: string }) {
  const { theme } = useGame();
  const shape = item.startsWith('faction.') ? 'token-flag' : 'token';
  return (
    <span
      className={`${shape} ${theme.picture(item)?.custom ? 'token-custom' : ''}`}
      role="img"
      aria-label={theme.name(item)}
    >
      <Image item={item} />
    </span>
  );
}

export function Amount({ id, n, sign = '' }: { id: string; n: number; sign?: string }) {
  const { pack } = useGame();
  return (
    <span className="amount">
      <Token item={amountKey(pack, id)} />
      {sign}
      {n}
    </span>
  );
}

/** Rewards or costs as symbols with numbers. */
export function Amounts({ of }: { of: AmountsOf }) {
  return (
    <span className="amounts">
      {Object.entries(of).map(([id, n]) => (
        <Fragment key={id}>
          <Amount id={id} n={n} />
        </Fragment>
      ))}
    </span>
  );
}
