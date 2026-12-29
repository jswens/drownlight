import { Theme } from '@drownlight/content';
import { checkTheme, listPacks, listThemes, loadPack } from '@drownlight/content/node';
import { serve, type ServerType } from '@hono/node-server';
import { join } from 'node:path';
import type { Config } from './config.ts';
import { GameService } from './games/service.ts';
import { SqliteGameStore } from './games/sqlite-store.ts';
import { createApp } from './http/app.ts';
import { LiveUpdates } from './live.ts';
import { channelsFrom, type Channel } from './notify/channels.ts';
import { TurnAlerts } from './notify/turn-alerts.ts';
import { ThemeService } from './themes/service.ts';

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

/** Puts the parts together. This is the only place that knows which store, alerts and web server are used. */
export async function startServer(config: Config, channels: Channel[] = channelsFrom(config)): Promise<RunningServer> {
  const { contentDir } = config;
  for (const id of listPacks(contentDir)) loadPack(contentDir, id); // stop now, with a clear message, if a pack is broken

  const store = new SqliteGameStore(join(config.dataDir, 'games.db'));
  const themes = new ThemeService(contentDir);
  const live = new LiveUpdates();
  const alerts = new TurnAlerts({
    channels,
    publicUrl: config.publicUrl,
    loadTheme: (id): Theme => themes.load(id),
    log: console.warn,
  });
  const games = new GameService({
    store,
    loadPack: (id) => loadPack(contentDir, id),
    onChange(game) {
      live.publish(game.id, game.seq);
      void alerts.gameChanged(game).catch(console.error);
    },
  });
  const app = createApp({
    games,
    themes,
    live,
    contentDir,
    hostKey: config.hostKey,
    webDir: config.webDir,
    info: () => ({
      packs: listPacks(contentDir).map((id) => {
        const pack = loadPack(contentDir, id);
        return {
          id,
          pack,
          themes: listThemes(contentDir).filter((theme) => !checkTheme(contentDir, theme, pack).length),
        };
      }),
    }),
  });

  const { server, port } = await new Promise<{ server: ServerType; port: number }>((ready) => {
    const s: ServerType = serve({ fetch: app.fetch, port: config.port }, (address) =>
      ready({ server: s, port: address.port }),
    );
  });
  return {
    port,
    close: () =>
      new Promise((done) => {
        if ('closeAllConnections' in server) server.closeAllConnections();
        server.close(() => {
          store.close();
          done();
        });
      }),
  };
}
