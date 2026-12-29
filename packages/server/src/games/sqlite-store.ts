import type { GameState, Move, Seat } from '@drownlight/engine';
import { DatabaseSync } from 'node:sqlite';
import type { GameStore, MoveRecord, StoredGame } from './store.ts';

/** Schema changes, oldest first. Add new ones at the end; never edit one that has shipped. */
const MIGRATIONS = [
  `CREATE TABLE games (
     id         TEXT PRIMARY KEY,
     theme      TEXT NOT NULL,
     pack       TEXT NOT NULL,
     setup      TEXT NOT NULL,
     seats      TEXT NOT NULL,
     state      TEXT NOT NULL,
     seq        INTEGER NOT NULL,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   ) STRICT;
   CREATE TABLE moves (
     game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
     seq     INTEGER NOT NULL,
     seat    INTEGER NOT NULL,
     move    TEXT NOT NULL,
     at      TEXT NOT NULL,
     PRIMARY KEY (game_id, seq)
   ) STRICT;`,
];

const now = () => new Date().toISOString();

export class SqliteGameStore implements GameStore {
  readonly #db: DatabaseSync;

  /** `path` may be ":memory:" for tests. */
  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.#migrate();
  }

  #migrate(): void {
    const { user_version: version } = this.#db.prepare('PRAGMA user_version').get() as { user_version: number };
    for (const [i, sql] of MIGRATIONS.entries()) {
      if (i >= version) this.#transaction(() => this.#db.exec(`${sql} PRAGMA user_version = ${i + 1};`));
    }
  }

  #transaction(run: () => void): void {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      run();
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  create(game: StoredGame): void {
    this.#db
      .prepare(
        'INSERT INTO games (id, theme, pack, setup, seats, state, seq, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        game.id,
        game.theme,
        JSON.stringify(game.pack),
        JSON.stringify(game.setup),
        JSON.stringify(game.seats),
        JSON.stringify(game.state),
        game.seq,
        now(),
        now(),
      );
  }

  get(id: string): StoredGame | null {
    const row = this.#db.prepare('SELECT * FROM games WHERE id = ?').get(id) as
      Record<string, string | number> | undefined;
    if (!row) return null;
    const json = (column: string) => JSON.parse(row[column] as string);
    return {
      id,
      theme: row.theme as string,
      pack: json('pack'),
      setup: json('setup'),
      seats: json('seats'),
      state: json('state'),
      seq: row.seq as number,
    };
  }

  append(id: string, seq: number, seat: Seat, move: Move, state: GameState): void {
    this.#transaction(() => {
      const { changes } = this.#db
        .prepare('UPDATE games SET state = ?, seq = ?, updated_at = ? WHERE id = ? AND seq = ?')
        .run(JSON.stringify(state), seq, now(), id, seq - 1);
      if (changes !== 1) throw new Error(`Move ${seq} is not the next move in game ${id}`);
      this.#db
        .prepare('INSERT INTO moves (game_id, seq, seat, move, at) VALUES (?, ?, ?, ?, ?)')
        .run(id, seq, seat, JSON.stringify(move), now());
    });
  }

  moves(id: string): MoveRecord[] {
    const rows = this.#db.prepare('SELECT seq, seat, move, at FROM moves WHERE game_id = ? ORDER BY seq').all(id);
    return (rows as { seq: number; seat: number; move: string; at: string }[]).map((r) => ({
      ...r,
      move: JSON.parse(r.move) as Move,
    }));
  }

  close(): void {
    this.#db.close();
  }
}
