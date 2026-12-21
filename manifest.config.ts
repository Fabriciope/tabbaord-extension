/**
 * Fonte única do manifest.json (gerado no build pelo plugin em vite.config.ts).
 *
 * - `npm run build` (modo development): inclui `key`, que fixa o ID da extensão
 *   (mjaeiajpbelemnhdmabdpbgkjkgakgfl) em qualquer máquina onde ela for carregada sem compactação.
 *   Sem isso a sincronização entre dispositivos não funciona em instalações locais.
 * - `npm run package` (modo store): SEM `key` — a Chrome Web Store recusa esse campo e atribui o ID dela.
 */
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export function buildManifest(mode: string) {
  const icons = { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' }
  const manifest: Record<string, unknown> = {
    manifest_version: 3,
    name: 'TabBoard',
    short_name: 'TabBoard',
    version: pkg.version,
    description:
      'Organize seus favoritos em boards e widgets arrastáveis na Nova Aba, com fundos personalizados e sincronização.',
    minimum_chrome_version: '116',
    icons,
    chrome_url_overrides: { newtab: 'newtab.html' },
    background: { service_worker: 'background.js', type: 'module' },
    action: {
      default_title: 'Salvar aba no TabBoard (Ctrl+B)',
      default_icon: { 16: icons[16], 32: icons[32], 48: icons[48] },
    },
    permissions: ['storage', 'unlimitedStorage', 'favicon', 'activeTab'],
    optional_permissions: ['bookmarks'],
    commands: {
      'quick-save': {
        suggested_key: { default: 'Ctrl+B', mac: 'Command+B' },
        description: 'Salvar a aba atual no board de Quick Save',
      },
    },
  }
  if (mode !== 'store') {
    manifest.key = readFileSync(new URL('./dev-key.txt', import.meta.url), 'utf8').trim()
  }
  return manifest
}
