import { fetchOverrides, fetchTheme } from '../content.ts';
import { Observable } from '../session.ts';
import { forget, recall, remember } from '../storage.ts';
import type { ThemeStore } from '../theme-store.ts';
import { api, RequestFailed } from './api.ts';

export const HOST_KEY = 'host-key';
export const savedHostKey = (): string => recall<string>(HOST_KEY) ?? '';
export const saveHostKey = (key: string): void => remember(HOST_KEY, key);

/** Names and pictures from the server's content folder. Changing them needs the host key. */
export async function createServerThemeStore(id: string): Promise<ThemeStore> {
  const state = new Observable({ theme: await fetchTheme(id, await fetchOverrides(id)), hostKey: savedHostKey() });
  return {
    getTheme: () => state.get().theme,
    getAccess: () => (state.get().hostKey ? 'all' : 'locked'),
    subscribe: state.subscribe,
    unlock(hostKey) {
      saveHostKey(hostKey);
      state.set({ ...state.get(), hostKey });
    },
    async save(key, change, picture) {
      const { theme, hostKey } = state.get();
      try {
        let saved = change;
        if (picture && change.art && typeof change.art !== 'string') {
          const { file } = await api.addPicture(hostKey, id, picture);
          saved = { ...change, art: { ...change.art, file } };
        }
        state.set({ hostKey, theme: theme.with(await api.saveItem(hostKey, id, key, saved)) });
      } catch (error) {
        if (error instanceof RequestFailed && error.code === 'unauthorized') {
          forget(HOST_KEY);
          state.set({ theme, hostKey: '' });
        }
        throw error;
      }
    },
  };
}
