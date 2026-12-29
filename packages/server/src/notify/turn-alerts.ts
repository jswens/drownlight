import { describeEvent, type Theme } from '@drownlight/content';
import { waitingFor } from '@drownlight/engine';
import type { StoredGame } from '../games/store.ts';
import type { Channel } from './channels.ts';

const RECENT = 4;

export interface TurnAlertOptions {
  channels: Channel[];
  publicUrl: string;
  loadTheme(id: string): Theme;
  log?(message: string): void;
}

/**
 * Sends one message to the group chat when it becomes someone's turn.
 * The link has no private key in it, because everyone in the chat can see it. A player's device remembers their own.
 */
export class TurnAlerts {
  readonly #options: TurnAlertOptions;
  /** Who was last told about each game, so an undo or a second captain doesn't send it again. */
  readonly #told = new Map<string, string>();

  constructor(options: TurnAlertOptions) {
    this.#options = options;
  }

  async gameChanged(game: StoredGame): Promise<void> {
    const text = this.#message(game);
    if (!text) return;
    await Promise.all(
      this.#options.channels.map(async (channel) => {
        try {
          await channel.send(text);
        } catch (error) {
          // The channel's address holds a secret, so only the reason is logged.
          this.#options.log?.(`${channel.name} alert failed: ${(error as Error).message}`);
        }
      }),
    );
  }

  #message(game: StoredGame): string | null {
    const { state, seats, pack } = game;
    const people = waitingFor(state).filter((seat) => seats[seat]?.kind === 'human');
    if (!people.length && state.phase !== 'over') return null;
    const turn = [state.round, state.phase === 'tricks', state.phase === 'over', ...people].join();
    if (this.#told.get(game.id) === turn) return null;
    this.#told.set(game.id, turn);

    const theme = this.#options.loadTheme(game.theme);
    const names = seats.map((s) => s.name);
    const recent = state.log.slice(-RECENT).map((event) => {
      const line = describeEvent(pack, theme, names, event);
      return `• ${'seat' in event ? `${names[event.seat]} ${line}` : line}`;
    });
    const heading =
      state.winner !== null
        ? `${names[state.winner]} won ${theme.name('word.title')}!`
        : `${people.map((seat) => names[seat]).join(' and ')}, it's your turn in ${theme.name('word.title')} (round ${state.round}).`;
    return [heading, ...recent, `${this.#options.publicUrl}/g/${game.id}`].join('\n');
  }
}
