import react from '@vitejs/plugin-react';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const content = join(import.meta.dirname, '../../content');

/** The demo has no server, so it carries its own copy of the content folder. */
const copyContent = (outDir: string): Plugin => ({
  name: 'copy-content',
  apply: 'build',
  closeBundle: () =>
    cpSync(content, join(import.meta.dirname, outDir, 'content'), {
      recursive: true,
      filter: (path) => !/schema$|uploads$|(overrides|edits)\.json$/.test(path),
    }),
});

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : '/',
  plugins: [react(), ...(mode === 'demo' ? [copyContent('dist-demo')] : [])],
  build: { emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { proxy: { '/api': 'http://localhost:3000', '/content': 'http://localhost:3000' } },
}));
