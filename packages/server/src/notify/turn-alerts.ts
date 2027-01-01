import { describeEvent, type Theme } from '@drownlight/content';
import { waitingFor } from '@drownlight/engine';
import type { StoredGame } from '../games/store.ts';
import type { Channel } from './channels.ts';

const RECENT = 4;

export interface TurnAlertOptions {
  channels: Channel[];
  publicUrl: string;
  loadTheme(id: string): Promise<Theme>;
  /** Remembers what was last said about each game. False if this was said already. In memory if left out. */
  isNews?(gameId: string, turn: string): Promise<boolean>;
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
  readonly #isNews: NonNullable<TurnAlertOptions['isNews']>;

  constructor(options: TurnAlertOptions) {
    this.#options = options;
    this.#isNews =
      options.isNews ??
      (async (gameId, turn) => {
        const news = this.#told.get(gameId) !== turn;
        this.#told.set(gameId, turn);
        return news;
      });
  }

  async gameChanged(game: StoredGame): Promise<void> {
    if (!this.#options.channels.length) return;
    const text = await this.#message(game);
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

  async #message(game: StoredGame): Promise<string | null> {
    const { state, seats, pack } = game;
    const people = waitingFor(state).filter((seat) => seats[seat]?.kind === 'human');
    if (!people.length && state.phase !== 'over') return null;
    const turn = [state.round, state.phase === 'tricks', state.phase === 'over', ...people].join();
    if (!(await this.#isNews(game.id, turn))) return null;

    const theme = await this.#options.loadTheme(game.theme);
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
