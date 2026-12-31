import { OVERRIDES_FILE, type ThemeOverrides } from '@drownlight/content';
import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';
import type { Storage } from 'firebase-admin/storage';
import { extname } from 'node:path';
import type { ThemeEdits } from '../themes/edits.ts';

type Bucket = ReturnType<Storage['bucket']>;

const TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

const read = (doc: DocumentSnapshot): ThemeOverrides =>
  doc.exists ? OVERRIDES_FILE.parse(JSON.parse(doc.get('overrides') as string)) : {};

/** Changed names in Firestore, in `themes/<id>`. Pictures in Cloud Storage, in `themes/<id>/uploads/`. */
export class FirebaseThemeEdits implements ThemeEdits {
  readonly #db: Firestore;
  readonly #bucket: Bucket;

  constructor(db: Firestore, bucket: Bucket) {
    this.#db = db;
    this.#bucket = bucket;
  }

  #theme = (id: string) => this.#db.collection('themes').doc(id);
  #picture = (theme: string, file: string) => this.#bucket.file(`themes/${theme}/${file}`);

  async overrides(theme: string): Promise<ThemeOverrides> {
    return read(await this.#theme(theme).get());
  }

  async update(theme: string, change: (overrides: ThemeOverrides) => ThemeOverrides): Promise<ThemeOverrides> {
    return this.#db.runTransaction(async (tx) => {
      const overrides = change(read(await tx.get(this.#theme(theme))));
      tx.set(this.#theme(theme), { overrides: JSON.stringify(overrides) });
      return overrides;
    });
  }

  async hasPicture(theme: string, file: string): Promise<boolean> {
    return (await this.#picture(theme, file).exists())[0];
  }

  async addPicture(theme: string, file: string, bytes: Uint8Array): Promise<void> {
    await this.#picture(theme, file).save(Buffer.from(bytes), {
      resumable: false,
      contentType: TYPES[extname(file)]!,
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
  }

  async removePicture(theme: string, file: string): Promise<void> {
    await this.#picture(theme, file).delete({ ignoreNotFound: true });
  }

  /** Browsers fetch pictures from Cloud Storage itself, which has a far larger free allowance than Hosting. */
  pictureUrl(theme: string, file: string): string {
    const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
    const base = emulator ? `http://${emulator}` : 'https://firebasestorage.googleapis.com';
    return `${base}/v0/b/${this.#bucket.name}/o/${encodeURIComponent(`themes/${theme}/${file}`)}?alt=media`;
  }
}
