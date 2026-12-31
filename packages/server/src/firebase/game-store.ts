import type { GameState, Move } from '@drownlight/engine';
import { FieldPath, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { GameStore, ListedGame, ListPosition, MoveRecord, NewMove, StoredGame } from '../games/store.ts';

const now = () => new Date().toISOString();
/** Keeps moves in order when they are listed by name. */
const moveId = (seq: number) => String(seq).padStart(8, '0');

/**
 * Games in Firestore: `games/<id>`, with one record per move in `games/<id>/moves`.
 * Nested parts are stored as JSON text, because Firestore can't hold a list inside a list.
 *
 * `live/<id>` holds only the move number. It is the one record browsers may read, and tells them to ask for their view.
 */
export class FirestoreGameStore implements GameStore {
  readonly #db: Firestore;

  constructor(db: Firestore) {
    this.#db = db;
  }

  #game = (id: string) => this.#db.collection('games').doc(id);

  #log(tx: Transaction, id: string, after: number, moves: readonly NewMove[]): void {
    const log = this.#game(id).collection('moves');
    for (const [i, { seat, move }] of moves.entries()) {
      const seq = after + i + 1;
      tx.create(log.doc(moveId(seq)), { seq, seat, move: JSON.stringify(move), at: now() });
    }
    tx.set(this.#db.collection('live').doc(id), { seq: after + moves.length });
  }

  async create(game: StoredGame, moves: readonly NewMove[]): Promise<void> {
    await this.#db.runTransaction(async (tx) => {
      tx.create(this.#game(game.id), {
        theme: game.theme,
        pack: JSON.stringify(game.pack),
        setup: JSON.stringify(game.setup),
        seats: JSON.stringify(game.seats),
        state: JSON.stringify(game.state),
        seq: game.seq,
        createdAt: now(),
        updatedAt: now(),
      });
      this.#log(tx, game.id, 0, moves);
    });
  }

  async get(id: string): Promise<(StoredGame & ListedGame) | null> {
    // Ids come from web addresses. One with a slash in it would name some other record.
    if (!/^[\w-]+$/.test(id)) return null;
    const data = (await this.#game(id).get()).data();
    if (!data) return null;
    const json = (field: string) => JSON.parse(data[field] as string);
    return {
      id,
      theme: data.theme as string,
      pack: json('pack'),
      setup: json('setup'),
      seats: json('seats'),
      state: json('state'),
      seq: data.seq as number,
      createdAt: data.createdAt as string,
      updatedAt: data.updatedAt as string,
    };
  }

  async list(limit: number, after?: ListPosition): Promise<ListedGame[]> {
    const latest = this.#db
      .collection('games')
      .orderBy('updatedAt', 'desc')
      .orderBy(FieldPath.documentId(), 'desc')
      .select('theme', 'seats', 'state', 'seq', 'createdAt', 'updatedAt');
    const { docs } = await (after ? latest.startAfter(after.updatedAt, after.id) : latest).limit(limit).get();
    return docs.map((doc) => ({
      id: doc.id,
      theme: doc.get('theme') as string,
      seats: JSON.parse(doc.get('seats') as string),
      state: JSON.parse(doc.get('state') as string),
      seq: doc.get('seq') as number,
      createdAt: doc.get('createdAt') as string,
      updatedAt: doc.get('updatedAt') as string,
    }));
  }

  async append(id: string, after: number, moves: readonly NewMove[], state: GameState): Promise<boolean> {
    return this.#db.runTransaction(async (tx) => {
      const game = await tx.get(this.#game(id));
      if (game.get('seq') !== after) return false;
      tx.update(this.#game(id), { state: JSON.stringify(state), seq: after + moves.length, updatedAt: now() });
      this.#log(tx, id, after, moves);
      return true;
    });
  }

  async moves(id: string): Promise<MoveRecord[]> {
    const { docs } = await this.#game(id).collection('moves').orderBy('seq').get();
    return docs.map((doc) => {
      const { seq, seat, move, at } = doc.data() as { seq: number; seat: number; move: string; at: string };
      return { seq, seat, move: JSON.parse(move) as Move, at };
    });
  }

  async close(): Promise<void> {
    await this.#db.terminate();
  }
}
