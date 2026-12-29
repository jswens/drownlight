import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { replay, viewFor, type GameState } from '../src/index.ts';
import { newGame, pack, playToEnd } from './helpers.ts';

const cardsInPlay = (s: GameState) =>
  s.market.length +
  s.marketDeck.length +
  s.players.reduce((n, p) => n + p.hand.length + p.deck.length + p.discard.length + p.played.length, 0);

const combinations = pack.variants.reduce<Record<string, string>[]>(
  (all, v) => all.flatMap((chosen) => v.options.map((o) => ({ ...chosen, [v.id]: o.id }))),
  [{}],
);

describe('whole games', () => {
  it('finish under every combination of rules, without losing cards or going into debt', () => {
    for (const [i, variants] of combinations.entries()) {
      for (let players = pack.players.min; players <= pack.players.max; players++) {
        const total = cardsInPlay(newGame(i, players, variants));
        const { state } = playToEnd(i * 10 + players, players, variants, (s) => {
          assert.equal(cardsInPlay(s), total);
          for (const p of s.players)
            for (const [key, n] of Object.entries(p.stores)) assert.ok(n >= 0, `${key} is ${n}`);
        });
        assert.equal(state.phase, 'over');
        assert.ok(state.players[state.winner!]!.stores.renown! >= pack.settings.winAt);
      }
    }
  });

  it('can be rebuilt exactly from the setup and the move log', () => {
    const { setup, moves, state } = playToEnd(42, 4, { 'closed-spaces': 'one' });
    assert.deepEqual(replay(pack, setup, moves), state);
  });

  it('survive being saved as JSON', () => {
    const { state } = playToEnd(7, 3, {});
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
  });
});

describe('player views', () => {
  it('hold nothing that player should not know', () => {
    playToEnd(3, 3, {}, (state) => {
      const view = viewFor(state, 0);
      assert.ok(!('rng' in view) && !('marketDeck' in view) && !('prizeDeck' in view) && !('checkpoints' in view));
      for (const player of view.players)
        assert.ok(!('hand' in player) && !('deck' in player) && !('tricks' in player) && !('trickOrder' in player));
      assert.deepEqual(view.own.deck, [...state.players[0]!.deck].sort());
    });
  });
});
