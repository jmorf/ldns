import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import chromeManifest from './public/manifest.json' with { type: 'json' };
import firefoxManifest from './public/manifest.firefox.json' with { type: 'json' };
import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
  const firefox = mode === 'firefox';
  const outDir = firefox ? 'dist-firefox' : 'dist';
  const manifest = firefox ? firefoxManifest : chromeManifest;

  return {
    base: './',
    publicDir: false,
    plugins: [
      svelte(),
      {
        name: 'extension-assets',
        apply: 'build',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'manifest.json',
            source: JSON.stringify({ ...manifest, version: pkg.version }, null, 2)
          });
        },
        writeBundle() {
          cpSync('public/icons', resolve(outDir, 'icons'), { recursive: true });
          if (firefox) cpSync('public/background.js', resolve(outDir, 'background.js'));
        }
      }
    ],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    resolve: { alias: { '$lib': resolve('src/lib') } },
    build: {
      outDir,
      rolldownOptions: { input: { popup: resolve('src/popup/popup.html') } }
    }
  };
});
