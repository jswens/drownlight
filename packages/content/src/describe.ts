import type { GameEvent, GamePack } from '@drownlight/engine';
import { amountKey, describeAmounts, type Theme } from './theme.ts';

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** One log line, without the player's name: "took Pearl beds and sent 2 crew to the wreck". Used by the UI and by turn alerts. */
export function describeEvent(pack: GamePack, theme: Theme, names: readonly string[], event: GameEvent): string {
  switch (event.type) {
    case 'roundStarted':
      return theme.text(`Round ${event.round} begins. The prize is the {prize.${event.prize}}.`)
        + event.closed.map((id) => theme.text(` {space.${id}} is closed.`)).join('');
    case 'placed': {
      const crew = event.crew ? ` and sent {resource.crew*${event.crew}} to the {word.wreck}` : '';
      const beast = event.beast ? ` and brought {resource.beast*${event.beast}}` : '';
      return theme.text(`took {space.${event.space}}${crew}${beast}`);
    }
    case 'standingReward':
      return theme.text(`earned the trust of the {faction.${event.faction}} and gained `) + describeAmounts(pack, theme, event.gained);
    case 'finished':
      return `finished the round${event.bought.length ? ` and bought ${list(event.bought.map((id) => theme.name(`card.${id}`)))}` : ''}`;
    case 'trickPlayed':
      return theme.text(`played {trick.${event.trick}} for ${event.strength} strength`);
    case 'prizeWon':
      return theme.text(`came ${PLACES[event.place] ?? `number ${event.place + 1}`} at the {prize.${event.prize}} and won `)
        + describeAmounts(pack, theme, event.gained);
    case 'adjusted': {
      const changes = event.changes.map(({ seat, key, from, to }) => {
        const what = key === 'battle' ? theme.text(' {resource.crew} at the {word.wreck}') : ` ${theme.name(amountKey(pack, key))}`;
        return `${names[seat]} ${to > from ? '+' : '\u2212'}${Math.abs(to - from)}${what}`;
      });
      return `adjusted by hand${event.card ? ` for ${theme.name(`card.${event.card}`)}` : ''}: ${changes.join(', ')}`;
    }
    case 'variantChanged': {
      const variant = pack.variants.find((v) => v.id === event.variant);
      const option = variant?.options.find((o) => o.id === event.option);
      return `changed a rule. ${theme.text(variant?.name ?? event.variant)}: ${theme.text(option?.name ?? event.option)}`;
    }
    case 'gameWon':
      return 'won the game';
  }
}
