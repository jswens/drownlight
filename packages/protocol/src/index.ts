/** The contract between the server and the web app: what is sent, and how requests are checked. */
import type { GamePack, Move, OwnCards, Phase, PlayerView, PublicView, Seat } from '@drownlight/engine';
import { PACK_EDITS, THEME_NAMES, type PackEdits, type PackFiles, type ThemeOverrides } from '@drownlight/content';
import { z } from 'zod';

const id = z.string().min(1).max(60);

export const MOVE = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('place'), card: id, space: id, crew: z.int().min(0).max(999) }),
  z.strictObject({ type: z.literal('endTurn') }),
  z.strictObject({
    type: z.literal('raiseSails'),
    buy: z.array(id).max(20),
    trickOrder: z.enum(['win', 'ask', 'never']),
  }),
  z.strictObject({ type: z.literal('answerTrick'), trick: id.nullable() }),
  z.strictObject({
    type: z.literal('adjust'),
    changes: z
      .array(z.strictObject({ seat: z.int().min(0).max(7), key: id, to: z.int().min(0).max(999) }))
      .min(1)
      .max(100),
  }),
  z.strictObject({ type: z.literal('setVariant'), variant: id, option: id }),
  z.strictObject({ type: z.literal('undo') }),
]) satisfies z.ZodType<Move>;

/** `seq` is the number of moves the player had seen, so two moves made at once can't both land. */
export const SUBMIT_MOVE = z.strictObject({ seq: z.int().min(0), move: MOVE });
export type SubmitMove = z.output<typeof SUBMIT_MOVE>;

export type PlayerKind = 'human' | 'bot';

export const CREATE_GAME = z.strictObject({
  pack: id,
  theme: id,
  players: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(20), kind: z.enum(['human', 'bot']) }))
    .min(2)
    .max(8),
  variants: z.record(id, id).default({}),
});
export type CreateGame = z.input<typeof CREATE_GAME>;

export interface GameInfo {
  id: string;
  theme: string;
  players: { name: string; kind: PlayerKind }[];
}

export interface GameSnapshot {
  seq: number;
  view: PlayerView;
}

/** Everything a player's screen needs when it opens a game. */
export interface GameOpened extends GameSnapshot {
  game: GameInfo;
  pack: GamePack;
  /** How to hear about new moves: the server's own stream, or the record `live/<game>` in Firestore. */
  live: 'stream' | 'firestore';
}

/** `path` is the player's private link. Anyone who has it can play as them. */
export interface GameCreated {
  id: string;
  links: { seat: Seat; name: string; kind: PlayerKind; path: string | null }[];
}

/** One line in the host's list of games. Nothing in it is hidden from players. */
export interface GameSummary extends GameInfo {
  round: number;
  phase: Phase;
  waitingFor: Seat[];
  winner: Seat | null;
  seq: number;
  createdAt: string;
  /** When the last move was made, or the game was created. */
  updatedAt: string;
}

/** Games with the latest move first. `next` asks for the page after this one, if there is one. */
export interface GameList {
  games: GameSummary[];
  next: string | null;
}

/** One game as the host's window shows it, without hidden cards. */
export interface GameWatched {
  game: GameSummary;
  pack: GamePack;
  view: PublicView;
  live: GameOpened['live'];
}

/** Every player's hidden cards, by seat. Sent only when the host asks to see them. */
export interface HiddenCards {
  seq: number;
  players: OwnCards[];
}

export interface ServerInfo {
  packs: { id: string; pack: GamePack; themes: string[] }[];
}

/** A pack's own files, and what the host changed in them. */
export interface PackRules {
  files: PackFiles;
  edits: PackEdits;
}

/** New values for cards, settings and so on, with wording to go with them. All of `change` is saved, or none of it. */
export const CHANGE_RULES = z.strictObject({
  change: PACK_EDITS.default({}),
  theme: id,
  names: THEME_NAMES.default({}),
});
export type ChangeRules = z.input<typeof CHANGE_RULES>;

export interface RulesChanged extends PackRules {
  overrides: ThemeOverrides;
}

export type ApiErrorCode =
  'badRequest' | 'unauthorized' | 'notFound' | 'outOfDate' | 'illegalMove' | 'tooLarge' | 'internal';

export interface ApiError {
  error: { code: ApiErrorCode; message: string; problems?: string[] | undefined };
}
