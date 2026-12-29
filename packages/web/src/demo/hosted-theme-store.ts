import { OVERRIDES_FILE, type ThemeOverride, type ThemeOverrides } from '@drownlight/content';
import { fetchTheme } from '../content.ts';
import { Observable } from '../session.ts';
import { recall, remember } from '../storage.ts';
import type { ThemeAccess, ThemeStore } from '../theme-store.ts';

/** The parts used here of the storage a page gets when it is hosted on claude.ai. */
interface Snapshot {
  docs: { id: string; data(): unknown }[];
  metadata: { fromCache: boolean };
}
interface Database {
  doc(path: string): { set(data: object): Promise<void>; delete(): Promise<void> };
  collection(path: string): { onSnapshot(next: (s: Snapshot) => void, error?: () => void): () => void };
}
interface Pictures {
  upload(blob: Blob): Promise<{ id: string }>;
  delete(id: string): Promise<unknown>;
}
interface Host {
  use(name: 'db'): Promise<Database | null>;
  use(name: 'assets'): Promise<Pictures | null>;
}

const COLLECTION = 'skin';
const SAVE_KEY = 'theme-changes';
const PICTURE_PATH = '/_blob/';

const fileOf = (change: ThemeOverride | undefined) => (typeof change?.art === 'object' ? change.art.file : undefined);
const pictureId = (change: ThemeOverride | undefined) =>
  fileOf(change)?.startsWith(PICTURE_PATH) ? fileOf(change)!.slice(PICTURE_PATH.length) : undefined;
/** Hosted pictures live outside the theme folder, so they are checked under a stand-in path the schema accepts. */
const toStored = (change: ThemeOverride): object =>
  pictureId(change)
    ? { ...change, art: { ...(change.art as object), file: `hosted/${pictureId(change)}.png` } }
    : change;
function fromStored(data: unknown): ThemeOverride | null {
  const parsed = OVERRIDES_FILE.safeParse({ 'card.any': data });
  const change = parsed.success ? parsed.data['card.any']! : null;
  const id = /^hosted\/(.+)\.png$/.exec(fileOf(change ?? undefined) ?? '')?.[1];
  return change && id
    ? { ...change, art: { ...(change.art as { x: number; y: number; zoom: number }), file: PICTURE_PATH + id } }
    : change;
}

/** Keeps names and pictures with the hosted page when it can, and in this browser otherwise. */
export async function createHostedThemeStore(themeId: string): Promise<ThemeStore> {
  const base = await fetchTheme(themeId, OVERRIDES_FILE.safeParse(recall(SAVE_KEY)).data ?? {});
  const state = new Observable<{ theme: typeof base; access: ThemeAccess }>({ theme: base, access: 'temporary' });
  const apply = (overrides: ThemeOverrides) => {
    state.set({ ...state.get(), theme: state.get().theme.with(overrides) });
    const names = Object.entries(overrides).map(([key, { art: _, ...change }]) => [key, change]);
    remember(SAVE_KEY, Object.fromEntries(names));
  };
  let database: Database | null = null;
  let pictures: Pictures | null = null;

  const connect = async (host: Host) => {
    [database, pictures] = await Promise.all([host.use('db'), host.use('assets')]);
    database?.collection(COLLECTION).onSnapshot(
      (snapshot) => {
        if (snapshot.metadata.fromCache && !snapshot.docs.length) return;
        const changes = snapshot.docs.flatMap((doc) => {
          const change = fromStored(doc.data());
          return change ? [[doc.id, change] as const] : [];
        });
        state.set({ ...state.get(), access: pictures ? 'all' : 'names' });
        apply(Object.fromEntries(changes));
      },
      () => state.set({ ...state.get(), access: 'temporary' }),
    );
  };
  const host = (window as { claude?: Partial<Host> }).claude;
  if (host?.use) void connect(host as Host);

  return {
    getTheme: () => state.get().theme,
    getAccess: () => state.get().access,
    subscribe: state.subscribe,
    async save(key, change, picture) {
      const before = state.get().theme.overrides;
      let saved = change;
      try {
        if (picture && pictures && typeof change.art === 'object') {
          const { id } = await pictures.upload(picture);
          saved = { ...change, art: { ...change.art, file: PICTURE_PATH + id } };
        } else if (picture && typeof change.art === 'object') {
          saved = { ...change, art: { ...change.art, file: URL.createObjectURL(picture) } };
        }
        const doc = database?.doc(`${COLLECTION}/${key}`);
        if (doc) await (Object.keys(saved).length ? doc.set(toStored(saved)) : doc.delete());
      } catch {
        throw new Error('This wasn’t saved. Check your connection and press Save again.');
      }
      const { [key]: _, ...others } = before;
      apply(Object.keys(saved).length ? { ...others, [key]: saved } : others);
      const old = pictureId(before[key]);
      if (old && old !== pictureId(saved)) void pictures?.delete(old).catch(() => {});
    },
  };
}
