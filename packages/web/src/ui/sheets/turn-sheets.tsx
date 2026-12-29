import { maxCrew, revealTotal, settingsFor, spaceCost, type TrickOrder } from '@drownlight/engine';
import { useState } from 'react';
import { useGame } from '../game-context.tsx';
import { HandCard, StillSpaceCard, tilt } from '../parts/Card.tsx';
import { Amount, Amounts, Token } from '../parts/Picture.tsx';
import { Choices, Main, Row, Second, Sheet, Stepper } from './Sheet.tsx';

/** Panels for making a move. */

export function SendSheet({ card, space }: { card: string; space: string }) {
  const { pack, theme, view, t, busy, error, act, open, close } = useGame();
  const most = maxCrew(pack, view, view.seat, card, space);
  const [crew, setCrew] = useState(most);
  const cost = spaceCost(pack, view, view.seat, space);
  const def = pack.cards[card]!;
  const send = async () => {
    if (!(await act({ type: 'place', card, space, crew }))) return;
    if (def.manual) open({ kind: 'adjust' });
    else close();
  };
  return (
    <Sheet
      title={t('Send your {word.captain}?')}
      actions={
        <>
          <Second onClick={close}>Back</Second>
          <Main disabled={busy} onClick={send}>
            {t('Send {word.captain}')}
          </Main>
        </>
      }
    >
      <div className="pair">
        <HandCard id={card} style={{ rotate: '-3deg', fontSize: 15 }} />
        <StillSpaceCard id={space} style={{ rotate: '2deg', fontSize: 16, width: '10.5em', height: '8.6em' }} />
      </div>
      <div>
        <Row label="You pay">{Object.keys(cost).length ? <Amounts of={cost} /> : 'Nothing'}</Row>
        <Row label="You gain">
          <Amounts of={pack.spaces[space]!.gain} />
          {Object.keys(def.gain).length > 0 && (
            <>
              <span>and</span>
              <Amounts of={def.gain} />
            </>
          )}
        </Row>
        {pack.spaces[space]!.sendsCrew && (
          <Row
            label={
              <>
                {t(`{resource.crew+} to the {prize.${view.prize}}`)}
                <br />
                <span className="soft">{most} at most</span>
              </>
            }
          >
            <Stepper value={crew} min={0} max={most} onChange={setCrew} />
          </Row>
        )}
      </div>
      {def.manual && <p>{theme.rulesText(`card.${card}`)} You’ll do this by hand next.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}

const TRICK_ORDERS: { id: TrickOrder; name: string }[] = [
  { id: 'win', name: 'Play it if it wins a better place' },
  { id: 'ask', name: 'Ask me first' },
  { id: 'never', name: 'Save it' },
];

export function RaiseSailsSheet() {
  const { pack, theme, view, t, busy, error, act, close } = useGame();
  const [bought, setBought] = useState<number[]>([]);
  const [trickOrder, setTrickOrder] = useState<TrickOrder>(view.own.trickOrder);
  const me = view.players[view.seat]!;
  const price = (i: number) => pack.cards[view.market[i]!]?.cost ?? 0;
  const left = revealTotal(pack, view.own.hand, 'sway') - bought.reduce((total, i) => total + price(i), 0);
  const cannon = revealTotal(pack, view.own.hand, 'cannon');
  const present = me.battle.crew > 0 || me.battle.beast > 0;
  const toggle = (i: number) => setBought(bought.includes(i) ? bought.filter((x) => x !== i) : [...bought, i]);
  const finish = async () => {
    if (await act({ type: 'raiseSails', buy: bought.map((i) => view.market[i]!), trickOrder })) close();
  };
  return (
    <Sheet
      title={t('{word.sail}')}
      actions={
        <>
          <Second onClick={close}>Back</Second>
          <Main disabled={busy} onClick={finish}>
            End my round
          </Main>
        </>
      }
    >
      <p>
        {me.captains > 0 && t(`This ends your round with {word.captain*${me.captains}} unused. `)}The cards left in your
        hand give you:
      </p>
      <div className="totals">
        <span className="amount">
          <Token item="resource.sway" />
          {left} to spend
        </span>
        <span className="amount">
          <Token item="resource.cannon" />
          {cannon} {present ? 'in battle' : 'unused'}
        </span>
      </div>
      {cannon > 0 && !present && (
        <p className="soft">
          {t('{resource.cannon} only counts if you have {resource.crew+} or a {resource.beast} at the {word.wreck}.')}
        </p>
      )}
      <div className="shop">
        {view.market.map((id, i) => {
          const mine = bought.includes(i);
          return (
            <button key={i} aria-pressed={mine} disabled={!mine && price(i) > left} onClick={() => toggle(i)}>
              <HandCard id={id} style={tilt(`${id}${i}`)} />
              <span className="tag">{mine ? 'Bought' : <Amount id="sway" n={price(i)} />}</span>
            </button>
          );
        })}
      </div>
      {present && view.own.tricks.length > 0 && (
        <div className="stack">
          <h3>If the battle runs while you’re away</h3>
          <p className="soft">
            You hold{' '}
            {view.own.tricks.map((id) => `${theme.name(`trick.${id}`)} (+${pack.tricks[id]?.strength})`).join(', ')}.
          </p>
          <Choices value={trickOrder} options={TRICK_ORDERS} onChange={setTrickOrder} />
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}

const MOST = 99;

export function AdjustSheet() {
  const { pack, theme, view, t, who, busy, error, act, close } = useGame();
  const [seat, setSeat] = useState(view.seat);
  const now = (s: number, key: string) =>
    key === 'battle' ? view.players[s]!.battle.crew : (view.players[s]!.stores[key] ?? 0);
  const [draft, setDraft] = useState<Record<string, number>>({});
  const value = (s: number, key: string) => draft[`${s}/${key}`] ?? now(s, key);
  const changes = Object.entries(draft)
    .map(([id, to]) => {
      const [s, key] = id.split('/') as [string, string];
      return { seat: Number(s), key, to };
    })
    .filter((c) => c.to !== now(c.seat, c.key));
  const { crewResource } = settingsFor(pack, view.variants);
  const rows = [
    { key: 'battle', label: t(`{resource.${crewResource}} at the {word.wreck}`) },
    ...pack.resources.map((key) => ({ key, label: t(`{resource.${key}}`) })),
  ];
  const save = async () => {
    if (await act({ type: 'adjust', changes })) close();
  };
  return (
    <Sheet
      title="Adjust by hand"
      actions={
        <>
          <Second onClick={close}>Cancel</Second>
          <Main disabled={busy || !changes.length} onClick={save}>
            Save changes
          </Main>
        </>
      }
    >
      <p>
        {view.manualCard
          ? theme.rulesText(`card.${view.manualCard}`)
          : 'For homebrew cards and rules the game doesn’t know yet. Everyone sees the change in the log.'}
      </p>
      <Choices value={seat} options={view.players.map((_, id) => ({ id, name: who(id) }))} onChange={setSeat} />
      <div>
        {rows.map(({ key, label }) => (
          <Row key={key} label={label}>
            <Stepper
              value={value(seat, key)}
              min={0}
              max={MOST}
              onChange={(n) => setDraft({ ...draft, [`${seat}/${key}`]: n })}
            />
          </Row>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}
