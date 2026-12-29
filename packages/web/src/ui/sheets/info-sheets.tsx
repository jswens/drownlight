import { describeAmounts } from '@drownlight/content';
import { prizeFor, settingsFor, type Seat } from '@drownlight/engine';
import { useGame } from '../game-context.tsx';
import { MODES, setMode, useMode, type ModeId } from '../modes/index.ts';
import { HandCard, ItemCard, TrickCard } from '../parts/Card.tsx';
import { Amount, Amounts, Token } from '../parts/Picture.tsx';
import { Choices, Main, Row, Second, Sheet } from './Sheet.tsx';

/** Panels for looking things up and changing options. */

function Explanation({ item }: { item: string }) {
  const { pack, theme, view, t } = useGame();
  const [kind, id] = item.split('.') as [string, string];
  const settings = settingsFor(pack, view.variants);
  const say = (amounts: Record<string, number>) => describeAmounts(pack, theme, amounts);
  if (kind === 'card') {
    const { flags, gain, reveal, manual } = pack.cards[id]!;
    const kept = Object.fromEntries(Object.entries(reveal).filter(([, n]) => n > 0));
    return (
      <>
        <p>
          Goes to spaces with{' '}
          {flags.map((f, i) => (
            <span key={f}>
              {i > 0 && ' or '}
              <Token item={`faction.${f}`} /> {theme.name(`faction.${f}`)}
            </span>
          ))}
          .
        </p>
        <p>When sent: {manual ? theme.rulesText(item) : `${say(gain)}.`}</p>
        <p>At the end of your round: {say(kept)}.</p>
      </>
    );
  }
  if (kind === 'trick') return <p>Adds {pack.tricks[id]?.strength} strength in a battle.</p>;
  const { pay, gain, needs, sendsCrew } = pack.spaces[id]!;
  return (
    <>
      <p>
        {Object.keys(pay).length > 0 && `Pay ${say(pay)}. `}Gain {say(gain)}.
      </p>
      {Object.keys(needs).length > 0 && <p>Needs {say(needs)}.</p>}
      {sendsCrew && (
        <p>{t(`You can send up to {resource.crew*${settings.maxCrewPerSend}} from here to the {word.wreck}.`)}</p>
      )}
    </>
  );
}

export function LookSheet({ item }: { item: string }) {
  const { theme, open, close } = useGame();
  return (
    <Sheet
      title={theme.name(item)}
      actions={
        <>
          <Second onClick={close}>Back</Second>
          <Main onClick={() => open({ kind: 'editor', item })}>Change name and art</Main>
        </>
      }
    >
      <div className="big">
        <ItemCard item={item} />
      </div>
      <div className="stack">
        <Explanation item={item} />
      </div>
    </Sheet>
  );
}

export function PileSheet({ pile }: { pile: 'deck' | 'discard' }) {
  const { view, close } = useGame();
  const cards = view.own[pile];
  return (
    <Sheet title={pile === 'deck' ? 'Your deck' : 'Your discard pile'} actions={<Main onClick={close}>Close</Main>}>
      <p>{pile === 'deck' ? 'In name order, not draw order.' : 'These shuffle back in when your deck runs out.'}</p>
      {cards.length ? (
        <div className="grid3">
          {cards.map((id, i) => (
            <HandCard key={i} id={id} />
          ))}
        </div>
      ) : (
        <p>No cards here.</p>
      )}
    </Sheet>
  );
}

export function PlayerSheet({ seat }: { seat: Seat }) {
  const { pack, theme, view, who, t, close } = useGame();
  const player = view.players[seat]!;
  const { standing, winAt, winResource } = settingsFor(pack, view.variants);
  const stores = Object.fromEntries(Object.entries(player.stores).filter(([id]) => id !== winResource));
  const mine = seat === view.seat;
  return (
    <Sheet title={who(seat)} actions={<Main onClick={close}>Close</Main>}>
      <p>{player.done ? 'Finished for this round.' : t(`{word.captain*${player.captains}} left this round.`)}</p>
      <div>
        <Row label={t(`{resource.${winResource}}, first to ${winAt}`)}>
          <Amount id={winResource} n={player.stores[winResource] ?? 0} />
        </Row>
        <Row label="Stores">
          <Amounts of={stores} />
        </Row>
        {Object.entries(player.standing).map(([id, n]) => (
          <Row
            key={id}
            label={
              <>
                <Token item={`faction.${id}`} /> {theme.name(`faction.${id}`)}
              </>
            }
          >
            {n} of {standing.rewardAt}
          </Row>
        ))}
        {!mine && <Row label={t('{resource.trick+}')}>{player.counts.tricks}</Row>}
      </div>
      {mine && view.own.tricks.length > 0 && (
        <div className="grid3">
          {view.own.tricks.map((id, i) => (
            <TrickCard key={i} id={id} />
          ))}
        </div>
      )}
      <p className="soft">
        Reaching {standing.rewardAt} standing with a faction gives {describeAmounts(pack, theme, standing.reward)}.
      </p>
    </Sheet>
  );
}

export function OptionsSheet() {
  const { pack, theme, view, t, myTurn, busy, error, act, session, close } = useGame();
  const mode = useMode();
  const canChange = myTurn && !busy && (view.phase === 'place' || view.phase === 'placed');
  const best = prizeFor(settingsFor(pack, view.variants), pack.prizes[view.prize]!.places, 0, true)!;
  const { restart } = session;
  return (
    <Sheet
      title="Options"
      actions={
        <>
          {restart && (
            <Second
              onClick={() => {
                restart();
                close();
              }}
            >
              New game
            </Second>
          )}
          <Main onClick={close}>Done</Main>
        </>
      }
    >
      <div className="stack">
        <h3>Show the game as</h3>
        <Choices<ModeId>
          value={mode.id}
          options={(Object.keys(MODES) as ModeId[]).map((id) => ({ id, name: MODES[id].name }))}
          onChange={setMode}
        />
      </div>
      {pack.variants.length > 0 && (
        <p>
          Homebrew rules.{' '}
          {canChange
            ? 'A change counts from the next move, and everyone sees it in the log.'
            : 'You can change these on your turn.'}
        </p>
      )}
      {pack.variants.map((variant) => (
        <div key={variant.id} className="stack">
          <h3>{t(variant.name)}</h3>
          <Choices
            value={view.variants[variant.id] ?? variant.default}
            disabled={!canChange}
            options={variant.options.map((o) => ({ id: o.id, name: t(o.name) }))}
            onChange={(option) => act({ type: 'setVariant', variant: variant.id, option })}
          />
        </div>
      ))}
      <p className="soft">
        {t(`Right now, winning the {prize.${view.prize}} with a {resource.beast} pays `)}
        {describeAmounts(pack, theme, best)}.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}
