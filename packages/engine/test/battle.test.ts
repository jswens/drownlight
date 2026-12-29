import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyMove,
  prizeFor,
  rankBattle,
  settingsFor,
  type BattlePieces,
  type GameState,
  type TrickOrder,
} from '../src/index.ts';
import { newGame, pack } from './helpers.ts';

const pieces = (p: Partial<BattlePieces>): BattlePieces => ({ crew: 0, beast: 0, cannon: 0, trick: 0, ...p });

describe('ranking', () => {
  it('ignores cannon without anyone there, and gives ties to whoever plays later', () => {
    const rows = rankBattle(pack.settings, {
      firstSeat: 1,
      players: [{ battle: pieces({ crew: 4 }) }, { battle: pieces({ beast: 1 }) }, { battle: pieces({ cannon: 9 }) }],
    });
    assert.deepEqual(rows, [
      { seat: 0, strength: 4 },
      { seat: 1, strength: 4 },
    ]);
  });
});

describe('the leviathan rule', () => {
  const places = [{ renown: 1, coin: 3 }];
  const prize = (option: string, beast = true) =>
    prizeFor(settingsFor(pack, { 'beast-prize': option }), places, 0, beast);

  it('follows the chosen variant', () => {
    assert.deepEqual(prize('all'), { renown: 2, coin: 6 });
    assert.deepEqual(prize('first'), { renown: 2, coin: 3 });
    assert.deepEqual(prize('none'), { renown: 1, coin: 3 });
    assert.deepEqual(prize('all', false), { renown: 1, coin: 3 });
  });
});

describe('tricks while a player is away', () => {
  /** Seat 0 is behind by two and is the last to finish. */
  function lastToFinish(trickOrder: TrickOrder): GameState {
    const state = newGame(1, 2);
    state.prize = 'gilded-barge';
    state.players[1]!.done = true;
    state.players[1]!.tricks = [];
    state.players[1]!.battle.crew = 3;
    state.players[0]!.battle.crew = 1;
    state.players[0]!.hand = [];
    state.players[0]!.tricks = ['boarding-hooks', 'fog-bank'];
    return applyMove(pack, state, 0, { type: 'raiseSails', buy: [], trickOrder });
  }

  it('plays the fewest that win a better place', () => {
    const state = lastToFinish('win');
    assert.equal(state.lastBattle?.rows[0]?.seat, 0);
    assert.deepEqual(state.players[0]!.tricks, ['boarding-hooks']);
  });

  it('keeps them when told to', () => {
    const state = lastToFinish('never');
    assert.equal(state.lastBattle?.rows[0]?.seat, 1);
    assert.equal(state.players[0]!.tricks.length, 2);
  });

  it('waits for the player when asked to', () => {
    const waiting = lastToFinish('ask');
    assert.equal(waiting.phase, 'tricks');
    const played = applyMove(pack, waiting, 0, { type: 'answerTrick', trick: 'fog-bank' });
    assert.equal(played.phase, 'tricks');
    const done = applyMove(pack, played, 0, { type: 'answerTrick', trick: null });
    assert.equal(done.lastBattle?.rows[0]?.seat, 0);
    assert.equal(done.round, 2);
  });
});
