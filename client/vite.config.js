import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
    name: 'krikbuzz-offline-shell',
    apply: 'build',
    generateBundle(_, bundle) {
      const assets = ['/', '/manifest.webmanifest', '/app-icon-192.png', '/app-icon-512.png',
        ...Object.keys(bundle).filter(name => name.startsWith('assets/')).map(name => '/' + name)];
      const version = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 12);
      const template = readFileSync(new URL('./src/sw-template.js', import.meta.url), 'utf8');
      this.emitFile({ type: 'asset', fileName: 'sw.js',
        source: template.replace('__VERSION__', version)
          .replace('/* assets injected at build */ []', JSON.stringify(assets)) });
    },
  }],
})
