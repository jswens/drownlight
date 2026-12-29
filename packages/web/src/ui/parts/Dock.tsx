import { whyBlocked } from '@drownlight/engine';
import { describeAmounts } from '@drownlight/content';
import type { CSSProperties } from 'react';
import { useGame, type Game } from '../game-context.tsx';
import { HandCardFace } from './Card.tsx';
import { Amount, Picture } from './Picture.tsx';

function Stores() {
  const { view, pack } = useGame();
  const me = view.players[view.seat]!;
  return (
    <div className="stores">
      {pack.resources
        .filter((id) => id !== pack.settings.winResource)
        .map((id) => (
          <Amount key={id} id={id} n={me.stores[id] ?? 0} />
        ))}
      <Amount id="trick" n={view.own.tricks.length} />
      {Object.entries(me.standing).map(([id, n]) => (
        <Amount key={id} id={id} n={n} />
      ))}
    </div>
  );
}

/** Why a space can't be used, in words. */
function explainSpace({ pack, theme, view, who, selection }: Game, id: string): string {
  const name = theme.name(`space.${id}`);
  const flag = theme.name(`faction.${pack.spaces[id]!.flag}`);
  const blocked = whyBlocked(pack, view, view.seat, id);
  switch (blocked?.reason) {
    case 'closed':
      return `${name} is closed this round.`;
    case 'yours':
      return theme.text(`{space.${id}} already has your {word.captain}.`);
    case 'taken':
      return `${name} is taken by ${who(blocked.by)}.`;
    case 'needs':
      return `${name} needs ${describeAmounts(pack, theme, blocked.needs)}.`;
    case 'cost':
      return `${name} costs ${describeAmounts(pack, theme, blocked.cost)}.`;
    default:
      return selection.card === null
        ? `${name}: play a card with the ${flag} flag.`
        : `${name} needs the ${flag} flag.`;
  }
}

function promptFor(game: Game): { text: string; look?: string; alert?: boolean } {
  const { view, pack, theme, who, t, selection, myTurn, error, canSend } = game;
  if (error) return { text: error, alert: true };
  if (view.winner !== null) return { text: `${who(view.winner)} won the game.` };
  if (selection.space) return { text: explainSpace(game, selection.space), look: `space.${selection.space}` };
  const id = selection.card === null ? undefined : view.own.hand[selection.card];
  if (id) {
    const card = pack.cards[id]!;
    const name = theme.name(`card.${id}`);
    const extra = card.manual
      ? ' has a rule you do by hand.'
      : Object.keys(card.gain).length
        ? ` also gives ${describeAmounts(pack, theme, card.gain)}.`
        : '.';
    if (!myTurn) return { text: `${name}${extra}`, look: `card.${id}` };
    const usable = Object.keys(pack.spaces).some((space) => canSend(id, space));
    return {
      text: usable
        ? t(`${name}${extra} Tap a lit {word.harbour}.`)
        : `${name} has nowhere to go. Keep it for the end of your round.`,
      look: `card.${id}`,
    };
  }
  if (!myTurn) return { text: `Waiting for ${view.waitingFor.map(who).join(' and ')}.` };
  if (view.phase === 'placed') {
    return {
      text: t(
        view.canUndo
          ? '{word.captain} sent. End your turn, or undo it.'
          : '{word.captain} sent. You saw new cards, so this can\u2019t be undone.',
      ),
    };
  }
  const { captains } = view.players[view.seat]!;
  return {
    text: t(
      captains
        ? `Your turn, {word.captain*${captains}} left. Pick a card to send one.`
        : 'No {word.captain+} left. {word.sail} to use the rest of your hand.',
    ),
  };
}

function Prompt() {
  const game = useGame();
  const { text, look, alert } = promptFor(game);
  return (
    <div className="prompt" aria-live="polite">
      <span className={alert ? 'error' : undefined}>{text}</span>
      {look && <button onClick={() => game.open({ kind: 'look', item: look })}>Look closer</button>}
    </div>
  );
}

function Hand() {
  const { view, selection, canSend, pickCard } = useGame();
  const { hand } = view.own;
  return (
    <div className="hand">
      {hand.map((id, i) => {
        const peeking = selection.space !== null && selection.card === null;
        const state =
          selection.card === i ? 'selected' : peeking ? (canSend(id, selection.space!) ? 'raised' : 'faded') : '';
        const turn = { '--r': `${((i - (hand.length - 1) / 2) * 1.3).toFixed(1)}deg` } as CSSProperties;
        return (
          <div key={`${id}-${i}`} className="slot">
            <button
              className={`card card-hand ${state}`}
              style={turn}
              aria-pressed={selection.card === i}
              onClick={() => pickCard(i)}
            >
              <HandCardFace id={id} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Pile({ pile }: { pile: 'deck' | 'discard' }) {
  const { view, open } = useGame();
  const cards = view.own[pile];
  const top = pile === 'deck' ? 'table.back' : `card.${cards.at(-1)}`;
  return (
    <button
      className={`pile ${cards.length ? '' : 'empty'}`}
      onClick={() => open({ kind: 'pile', pile })}
      aria-label={`Your ${pile}, ${cards.length} cards`}
    >
      {cards.length > 0 && <Picture item={top} />}
      <em>{cards.length}</em>
    </button>
  );
}

function Actions() {
  const { view, myTurn, busy, t, act, open } = useGame();
  const captains = view.players[view.seat]!.captains;
  const mayAct = myTurn && !busy && (view.phase === 'place' || view.phase === 'placed');
  return (
    <div className="actions">
      <Pile pile="deck" />
      {view.canUndo && (
        <button className="button" disabled={busy} onClick={() => act({ type: 'undo' })}>
          Undo
        </button>
      )}
      <button className="button" disabled={!mayAct} onClick={() => open({ kind: 'adjust' })}>
        Adjust
      </button>
      {view.phase === 'placed' && myTurn ? (
        <button className="button go" disabled={busy} onClick={() => act({ type: 'endTurn' })}>
          End turn
        </button>
      ) : (
        <button
          className={`button ${captains || !myTurn ? 'alt' : 'go'}`}
          disabled={!mayAct}
          onClick={() => open({ kind: 'raiseSails' })}
        >
          {t('{word.sail}')}
        </button>
      )}
      <Pile pile="discard" />
    </div>
  );
}

/** The player's own area at the bottom of the screen. */
export const Dock = () => (
  <section className="dock" aria-label="Your hand">
    <Stores />
    <Prompt />
    <Hand />
    <Actions />
  </section>
);
