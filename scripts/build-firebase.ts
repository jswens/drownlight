/** Prepares `dist-firebase/` for `firebase deploy`: the web app with its content, and the server as one function. */
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const out = join(root, 'dist-firebase');
const webApp = join(root, 'packages/web/dist');
/** Installed by Firebase when it deploys, at the versions used here. Everything else goes in the bundle. */
const INSTALLED = ['firebase-admin', 'firebase-functions'];

if (!existsSync(webApp)) throw new Error('Build the web app first: npm run build');
rmSync(out, { recursive: true, force: true });

const content = join(root, 'content');
/** Changes made in the app live in Firestore and Cloud Storage, so ones made on this computer stay here. */
const deployed = (path: string) =>
  !/^(schema|packs\/[^/]+\/edits\.json(\.tmp)?|themes\/[^/]+\/(uploads|overrides\.json(\.tmp)?))$/.test(
    relative(content, path),
  );
cpSync(webApp, join(out, 'public'), { recursive: true });
for (const target of ['public/content', 'functions/content'])
  cpSync(content, join(out, target), { recursive: true, filter: deployed });

mkdirSync(join(out, 'functions'), { recursive: true });
await build({
  entryPoints: [join(root, 'packages/server/src/firebase/function.ts')],
  outfile: join(out, 'functions/index.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  external: INSTALLED.flatMap((name) => [name, `${name}/*`]),
});

const version = (name: string): string =>
  JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version;
writeFileSync(
  join(out, 'functions/package.json'),
  `${JSON.stringify(
    {
      name: 'drownlight-functions',
      private: true,
      type: 'module',
      main: 'index.js',
      dependencies: Object.fromEntries(INSTALLED.map((name) => [name, version(name)])),
    },
    null,
    2,
  )}\n`,
);

const settings = join(root, 'firebase/.env');
if (existsSync(settings)) cpSync(settings, join(out, 'functions/.env'));
console.log('dist-firebase/ is ready to deploy');
