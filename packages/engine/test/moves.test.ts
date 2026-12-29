import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyMove, IllegalMove, type GameState, type IllegalReason, type Move } from '../src/index.ts';
import { newGame, pack, withHand } from './helpers.ts';

const play = (state: GameState, move: Move, seat = state.turn) => applyMove(pack, state, seat, move);
const rejects = (reason: IllegalReason, run: () => unknown) =>
  assert.throws(run, (e) => e instanceof IllegalMove && e.reason === reason);

describe('place', () => {
  it('pays, gains and sends crew', () => {
    const state = withHand(['storm-pilot', 'clerk']);
    const next = play(state, { type: 'place', card: 'storm-pilot', space: 'pearl-beds', crew: 3 });
    const me = next.players[0]!;
    assert.deepEqual(me.stores, { coin: 2, oil: 1, pearl: 1, crew: 3 + 1 + 1 - 3, renown: 0 });
    assert.equal(me.battle.crew, 3);
    assert.deepEqual(me.hand, ['clerk']);
    assert.deepEqual(next.occupied['pearl-beds'], [0]);
    assert.equal(next.phase, 'placed');
  });

  it('never changes the state it was given', () => {
    const state = withHand(['deckhand']);
    const before = structuredClone(state);
    play(state, { type: 'place', card: 'deckhand', space: 'oil-slick', crew: 1 });
    assert.deepEqual(state, before);
  });

  it('rejects moves that break the rules', () => {
    const state = withHand(['deckhand', 'bell-ringer']);
    const place = (card: string, space: string, crew = 0): Move => ({ type: 'place', card, space, crew });
    rejects('notInHand', () => play(state, place('clerk', 'exchange')));
    rejects('wrongFlag', () => play(state, place('deckhand', 'chapel')));
    rejects('spaceBlocked', () => play(state, place('deckhand', 'storm-gate')));
    rejects('spaceBlocked', () => play(state, place('bell-ringer', 'bell-trench')));
    rejects('badCrew', () => play(state, place('deckhand', 'oil-slick', 4)));
    rejects('badCrew', () => play(state, place('deckhand', 'oil-slick', -1)));
    rejects('badCrew', () => play(state, place('bell-ringer', 'chapel', 1)));
    rejects('notYourTurn', () => play(state, place('deckhand', 'oil-slick'), 1));
    rejects('wrongPhase', () => play(state, { type: 'endTurn' }));
  });

  it('gives the standing reward once, when it is reached', () => {
    const state = withHand(['clerk'], (s) => (s.players[0]!.standing.toll = 2));
    const next = play(state, { type: 'place', card: 'clerk', space: 'toll-bridge', crew: 0 });
    assert.equal(next.players[0]!.stores.renown, 1);
    assert.equal(next.log.filter((e) => e.type === 'standingReward').length, 1);
  });
});

describe('undo', () => {
  it('goes back to exactly the earlier state, one step at a time', () => {
    const start = withHand(['deckhand']);
    const placed = play(start, { type: 'place', card: 'deckhand', space: 'oil-slick', crew: 2 });
    const adjusted = play(placed, { type: 'adjust', changes: [{ seat: 1, key: 'coin', to: 9 }] });
    assert.deepEqual(play(adjusted, { type: 'undo' }), placed);
    assert.deepEqual(play(play(adjusted, { type: 'undo' }), { type: 'undo' }), start);
  });

  it('stops at anything that showed the player new cards', () => {
    const next = play(withHand(['lamp-tender']), { type: 'place', card: 'lamp-tender', space: 'lamp-hall', crew: 0 });
    rejects('nothingToUndo', () => play(next, { type: 'undo' }));
  });

  it('stops at the end of the turn', () => {
    const placed = play(withHand(['deckhand']), { type: 'place', card: 'deckhand', space: 'oil-slick', crew: 0 });
    rejects('nothingToUndo', () => play(play(placed, { type: 'endTurn' }), { type: 'undo' }));
  });
});

describe('raiseSails', () => {
  it('buys from the shop with sway and refills it', () => {
    const state = withHand(['lamp-tender', 'deckhand', 'cutlass'], (s) => (s.market = ['storm-pilot', 'pearl-diver']));
    const next = play(state, { type: 'raiseSails', buy: ['storm-pilot'], trickOrder: 'never' });
    assert.ok(next.players[0]!.discard.includes('storm-pilot'));
    assert.equal(next.market.length, pack.settings.marketSize);
    assert.equal(next.players[0]!.battle.cannon, 1);
    assert.equal(next.turn, 1);
  });

  it('rejects cards that are too expensive or not for sale', () => {
    const state = withHand(['deckhand'], (s) => (s.market = ['storm-pilot']));
    rejects('tooExpensive', () => play(state, { type: 'raiseSails', buy: ['storm-pilot'], trickOrder: 'win' }));
    rejects('notForSale', () => play(state, { type: 'raiseSails', buy: ['pearl-diver'], trickOrder: 'win' }));
    rejects('notForSale', () => play(state, { type: 'raiseSails', buy: ['deckhand'], trickOrder: 'win' }));
  });
});

describe('adjust', () => {
  it('names the manual card it was made for', () => {
    const placed = play(withHand(['siren-song']), { type: 'place', card: 'siren-song', space: 'oil-slick', crew: 1 });
    const next = play(placed, {
      type: 'adjust',
      changes: [
        { seat: 0, key: 'battle', to: 0 },
        { seat: 1, key: 'battle', to: 1 },
      ],
    });
    assert.equal(next.players[1]!.battle.crew, 1);
    const event = next.log.at(-1)!;
    assert.ok(event.type === 'adjusted' && event.card === 'siren-song' && event.changes.length === 2);
  });

  it('rejects nonsense', () => {
    for (const change of [
      { seat: 9, key: 'coin', to: 1 },
      { seat: 0, key: 'gold', to: 1 },
      { seat: 0, key: 'coin', to: -1 },
      { seat: 0, key: 'coin', to: 1.5 },
    ]) {
      rejects('badValue', () => play(newGame(), { type: 'adjust', changes: [change] }));
    }
  });
});
