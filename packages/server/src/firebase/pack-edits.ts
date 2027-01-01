import { PACK_EDITS, type PackEdits } from '@drownlight/content';
import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';
import type { PackEditStore } from '../packs/edits.ts';

const read = (doc: DocumentSnapshot): PackEdits =>
  doc.exists ? PACK_EDITS.parse(JSON.parse(doc.get('edits') as string)) : {};

/** Changed rules in Firestore, in `packs/<id>`. */
export class FirestorePackEdits implements PackEditStore {
  readonly #db: Firestore;

  constructor(db: Firestore) {
    this.#db = db;
  }

  #pack = (id: string) => this.#db.collection('packs').doc(id);

  async get(pack: string): Promise<PackEdits> {
    return read(await this.#pack(pack).get());
  }

  async update(pack: string, change: (edits: PackEdits) => PackEdits): Promise<PackEdits> {
    return this.#db.runTransaction(async (tx) => {
      const edits = change(read(await tx.get(this.#pack(pack))));
      tx.set(this.#pack(pack), { edits: JSON.stringify(edits) });
      return edits;
    });
  }
}
