import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { buildManifest } from './manifest.config'

/** Gera dist/manifest.json a partir de manifest.config.ts (versão vem do package.json). */
function manifest(mode: string): Plugin {
  return {
    name: 'tabboard-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(buildManifest(mode), null, 2),
      })
    },
  }
}

// Duas entradas: a página da Nova Aba e o service worker (que precisa sair como `background.js`).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), manifest(mode)],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        newtab: 'newtab.html',
        background: 'src/background/index.ts',
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
}))
