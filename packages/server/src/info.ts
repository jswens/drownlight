import { checkTheme, listPacks, listThemes, loadPack } from '@drownlight/content/node';
import type { ServerInfo } from '@drownlight/protocol';

/** The packs and themes a new game can use. Themes with something missing are left out. */
export const serverInfo = (contentDir: string): ServerInfo => ({
  packs: listPacks(contentDir).map((id) => {
    const pack = loadPack(contentDir, id);
    return { id, pack, themes: listThemes(contentDir).filter((theme) => !checkTheme(contentDir, theme, pack).length) };
  }),
});
