import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { manifest } from './manifest.ts';

const root = import.meta.dirname;

function emitManifest(mode: string): Plugin {
  return {
    name: 'emit-manifest',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.json', source: JSON.stringify(manifest(mode), null, 2) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [emitManifest(mode)],
  build: {
    outDir: mode === 'test' ? 'dist-test' : 'dist',
    target: 'chrome123',
    modulePreload: false,
    rolldownOptions: {
      input: {
        app: resolve(root, 'app.html'),
        devtools: resolve(root, 'devtools.html'),
        panel: resolve(root, 'panel.html'),
        background: resolve(root, 'src/background.ts'),
      },
      output: {
        // The manifest refers to background.js by name, so it can't have a hash.
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
}));
