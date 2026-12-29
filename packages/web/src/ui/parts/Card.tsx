import type { Amounts as AmountsOf } from '@drownlight/engine';
import type { CSSProperties } from 'react';
import { useGame } from '../game-context.tsx';
import { Mat } from './Mat.tsx';
import { Amounts, Picture, Token } from './Picture.tsx';
import { Boat } from './Pieces.tsx';

const LONG_WORD = 11;
const LONG_LINE = 17;

/** A name on a card, made a little smaller when it has a long word or must fit on one line. */
function CardName({ item, oneLine = false }: { item: string; oneLine?: boolean }) {
  const { theme } = useGame();
  const name = theme.name(item);
  const length = oneLine ? name.length : Math.max(...name.split(/\s+/).map((word) => word.length));
  const most = oneLine ? LONG_LINE : LONG_WORD;
  const fontSize = length > most ? `${Math.max(0.72, most / length).toFixed(2)}em` : undefined;
  return (
    <span className="card-name" style={{ fontSize }}>
      {name}
    </span>
  );
}

/** A slight, steady tilt per card, so the table looks laid out by hand. */
export function tilt(id: string): CSSProperties {
  let hash = 7;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) % 997;
  return { '--r': `${((hash % 25) / 10 - 1.2).toFixed(1)}deg` } as CSSProperties;
}

export const Cost = ({ amounts }: { amounts: AmountsOf }) =>
  Object.keys(amounts).length ? (
    <span className="card-cost">
      <Amounts of={amounts} />
    </span>
  ) : null;

export function HandCardFace({ id }: { id: string }) {
  const card = useGame().pack.cards[id]!;
  const reveal = Object.fromEntries(Object.entries(card.reveal).filter(([, n]) => n > 0));
  return (
    <>
      <Picture item={`card.${id}`} />
      <span className="card-flags">
        {card.flags.map((f) => (
          <Token key={f} item={`faction.${f}`} />
        ))}
      </span>
      <CardName item={`card.${id}`} />
      <span className="card-effects">
        {card.homebrew ? <span className="homebrew">Homebrew</span> : <Amounts of={card.gain} />}
      </span>
      <span className="card-reveal">
        <Amounts of={reveal} />
      </span>
    </>
  );
}

export const HandCard = ({ id, style }: { id: string; style?: CSSProperties }) => (
  <div className="card card-hand" style={style}>
    <HandCardFace id={id} />
  </div>
);

export function TrickCard({ id, style }: { id: string; style?: CSSProperties }) {
  const { pack } = useGame();
  return (
    <div className="card card-hand card-trick" style={style}>
      <Picture item={`trick.${id}`} />
      <CardName item={`trick.${id}`} />
      <span className="card-effects" />
      <span className="card-reveal">+{pack.tricks[id]?.strength} strength</span>
    </div>
  );
}

function SpaceFace({ id }: { id: string }) {
  const { pack, t } = useGame();
  const space = pack.spaces[id]!;
  const hint = t('Can send {resource.crew+} to the {word.wreck}');
  return (
    <>
      <Picture item={`space.${id}`} />
      <span className="card-flags">
        <Token item={`faction.${space.flag}`} />
      </span>
      {space.sendsCrew && (
        <span className="go" title={hint}>
          <svg width="1.1em" height="1em" viewBox="0 0 18 16" role="img" aria-label={hint}>
            <path d="M2 2h7v7H2z" fill="#2b86a5" stroke="#13222b" />
            <path d="M8 13h8M13 9.5l3.5 3.5-3.5 3" fill="none" stroke="#c4167a" strokeWidth="2.2" />
          </svg>
        </span>
      )}
      <CardName item={`space.${id}`} oneLine />
      <span className="card-effects">
        <Cost amounts={space.pay} />
        <Amounts of={space.gain} />
      </span>
    </>
  );
}

export const StillSpaceCard = ({ id, style }: { id: string; style?: CSSProperties }) => (
  <div className="card card-space" style={style}>
    <SpaceFace id={id} />
  </div>
);

/** A space on the board, with the captains on it. */
export function SpaceCard({ id }: { id: string }) {
  const { view, selection, canSend, pickSpace } = useGame();
  const card = selection.card === null ? undefined : view.own.hand[selection.card];
  const state = card ? (canSend(card, id) ? 'lit' : 'dim') : '';
  return (
    <button className={`card card-space ${state}`} style={tilt(id)} onClick={() => pickSpace(id)}>
      {view.closed.includes(id) ? (
        <>
          <Picture item="table.back" />
          <span className="card-name">Closed</span>
        </>
      ) : (
        <SpaceFace id={id} />
      )}
      {(view.occupied[id] ?? []).map((seat) => (
        <Boat key={seat} seat={seat} />
      ))}
    </button>
  );
}

const PLACES = ['1st', '2nd', '3rd', '4th', '5th'];

export function PrizeCard({ id, onClick }: { id: string; onClick?: () => void }) {
  const { pack, theme } = useGame();
  const face = (
    <>
      <Picture item={`prize.${id}`} />
      <span className="card-plate">{theme.name(`prize.${id}`)}</span>
      <span className="card-places">
        {pack.prizes[id]?.places.map((reward, i) => (
          <span key={i}>
            <i>{PLACES[i]}</i>
            <Amounts of={reward} />
          </span>
        ))}
      </span>
    </>
  );
  return onClick ? (
    <button className="card card-prize" style={{ '--r': '.4deg' } as CSSProperties} onClick={onClick}>
      {face}
    </button>
  ) : (
    <div className="card card-prize">{face}</div>
  );
}

/** Any item at any size, for the close-up and the editor. */
export function ItemCard({ item }: { item: string }) {
  const { theme } = useGame();
  const [kind, id] = item.split('.') as [string, string];
  switch (kind) {
    case 'card':
      return <HandCard id={id} />;
    case 'space':
      return <StillSpaceCard id={id} />;
    case 'prize':
      return <PrizeCard id={id} />;
    case 'trick':
      return <TrickCard id={id} />;
    case 'resource':
    case 'faction':
      return (
        <span className="token-big">
          <Token item={item} />
        </span>
      );
    case 'table':
      return (
        <div className={`card card-hand card-back ${id}`}>
          {id === 'mat' ? (
            <span className="picture mat-sample">
              <Mat />
            </span>
          ) : (
            <Picture item={item} />
          )}
        </div>
      );
    default:
      return <strong className="word-sample">{theme.name(item)}</strong>;
  }
}
