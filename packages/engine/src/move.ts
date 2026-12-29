import type { Seat, TrickOrder } from './state.ts';

/** Everything a player can do. The move log is a list of these. */
export type Move =
  | { type: 'place'; card: string; space: string; crew: number }
  | { type: 'endTurn' }
  | { type: 'raiseSails'; buy: string[]; trickOrder: TrickOrder }
  | { type: 'answerTrick'; trick: string | null }
  | { type: 'adjust'; changes: { seat: Seat; key: string; to: number }[] }
  | { type: 'setVariant'; variant: string; option: string }
  | { type: 'undo' };

export type MoveType = Move['type'];

export type IllegalReason =
  | 'notYourTurn'
  | 'wrongPhase'
  | 'notInHand'
  | 'wrongFlag'
  | 'spaceBlocked'
  | 'noCaptains'
  | 'badCrew'
  | 'notForSale'
  | 'tooExpensive'
  | 'nothingToUndo'
  | 'badValue';

/** Thrown when a move breaks the rules. The state is never changed when this happens. */
export class IllegalMove extends Error {
  readonly reason: IllegalReason;
  constructor(reason: IllegalReason, message: string) {
    super(message);
    this.name = 'IllegalMove';
    this.reason = reason;
  }
}
