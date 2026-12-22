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
    homepage_url: 'https://github.com/Fabriciope/tabboard-extension',
    icons,
    chrome_url_overrides: { newtab: 'newtab.html' },
    background: { service_worker: 'background.js', type: 'module' },
    action: {
      default_title: 'Salvar aba no TabBoard (Ctrl+B)',
      default_icon: { 16: icons[16], 32: icons[32], 48: icons[48] },
    },
    // alarms: aviso do Pomodoro com a aba fechada · search: widget de pesquisa no buscador padrão do usuário.
    // Nenhuma das duas gera aviso na instalação.
    permissions: ['storage', 'unlimitedStorage', 'favicon', 'activeTab', 'alarms', 'search'],
    // CSP explícita e mais restrita que o padrão do MV3: só scripts do pacote, sem plugins, sem <base>,
    // sem frames, sem envio de formulários, imagens apenas locais (favicons via _favicon) ou data: (fundo).
    // Rede (só widgets opcionais): CoinGecko (Bitcoin), Open-Meteo (clima e busca de cidade),
    // AwesomeAPI (cotações) e ícones oficiais do Google no CDN de marca, restrito ao caminho das imagens.
    content_security_policy: {
      extension_pages:
        "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'none'; " +
        "form-action 'none'; img-src 'self' data: https://www.gstatic.com/images/branding/product/; connect-src 'self' https://api.coingecko.com https://api.open-meteo.com https://geocoding-api.open-meteo.com https://economia.awesomeapi.com.br; style-src 'self' 'unsafe-inline'",
    },
    // externally_connectable é omitido de propósito: sem ele, páginas web não conseguem se conectar,
    // e mensagens de outras extensões só chegariam a onMessageExternal, que a extensão não escuta.
    // (Declarar `{ ids: [] }` gera o aviso "nothing will be able to connect" em chrome://extensions.)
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
