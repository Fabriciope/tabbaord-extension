/**
 * Gera os ícones da extensão e as imagens da Chrome Web Store usando o Chrome instalado
 * (playwright-core, sem baixar navegador).
 *
 *   npm run assets                 → ícones + banners + capturas
 *   npm run assets -- icons        → só ícones (public/icons)
 *   npm run assets -- store        → só banners e capturas (store-assets/)
 *
 * Chrome usado: $CHROME_PATH ou /usr/bin/google-chrome.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const CHROME = process.env.CHROME_PATH ?? '/usr/bin/google-chrome'
const only = process.argv[2]
const iconSvg = readFileSync('assets/icon.svg', 'utf8')

const browser = await chromium.launch({ executablePath: CHROME, headless: true })

// ------------------------------------------------------------------ ícones
async function icons() {
  mkdirSync('public/icons', { recursive: true })
  // Diretriz da Web Store: no 128 px a arte ocupa 96 px, com 16 px de margem transparente.
  const sizes = [
    { n: 16, pad: 0 },
    { n: 32, pad: 1 },
    { n: 48, pad: 2 },
    { n: 128, pad: 16 },
  ]
  const page = await browser.newPage()
  for (const { n, pad } of sizes) {
    await page.setViewportSize({ width: n, height: n })
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><div style="padding:${pad}px;width:${n - 2 * pad}px;height:${n - 2 * pad}px">${iconSvg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
    )
    await page.screenshot({ path: `public/icons/icon-${n}.png`, omitBackground: true })
  }
  // Logo grande para README, redes e materiais de divulgação.
  await page.setViewportSize({ width: 512, height: 512 })
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${iconSvg.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`,
  )
  await page.screenshot({ path: 'assets/logo-512.png', omitBackground: true })
  await page.close()
  console.log('✓ public/icons/icon-{16,32,48,128}.png · assets/logo-512.png')
}

// ------------------------------------------------------------------ banners
async function promoTiles() {
  mkdirSync('store-assets', { recursive: true })
  const tile = (w, h, big) => `
    <html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:Inter,ui-sans-serif,system-ui,sans-serif;
      background:radial-gradient(ellipse 45% 80% at 78% 30%, rgb(255 90 95 / .55), transparent 70%),radial-gradient(ellipse 50% 85% at 92% 90%, rgb(124 58 237 / .65), transparent 70%),linear-gradient(160deg,#1c1026,#0a0710);color:#fff;
      display:flex;align-items:center;gap:${big ? 48 : 22}px;padding:0 ${big ? 90 : 34}px;box-sizing:border-box">
      <div style="width:${big ? 170 : 96}px;height:${big ? 170 : 96}px;flex-shrink:0;filter:drop-shadow(0 10px 30px rgba(0,0,0,.5))">
        ${iconSvg.replace('<svg ', '<svg width="100%" height="100%" ')}
      </div>
      <div>
        <div style="font-size:${big ? 76 : 40}px;font-weight:800;letter-spacing:-1px">Tab<span style="background:linear-gradient(90deg,#FF5A5F,#A78BFA);-webkit-background-clip:text;color:transparent">Board</span></div>
        <div style="font-size:${big ? 30 : 15}px;opacity:.85;margin-top:${big ? 12 : 6}px;line-height:1.35;white-space:nowrap">
          Seus favoritos em boards<br/>e widgets na Nova Aba
        </div>
      </div>
    </body></html>`
  const page = await browser.newPage()
  for (const [w, h, name] of [
    [440, 280, 'promo-small-440x280.png'],
    [1400, 560, 'promo-marquee-1400x560.png'],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await page.setContent(tile(w, h, w > 1000))
    await page.screenshot({ path: `store-assets/${name}` })
  }
  await page.close()
  console.log('✓ store-assets/promo-*.png')
}

// ------------------------------------------------------------------ capturas
const DEMO = {
  pages: ['Home', 'Trabalho', 'Estudos', 'Lazer'],
  boards: [
    { title: 'Desenvolvimento', color: 'blue', links: [['GitHub', 'https://github.com'], ['Stack Overflow', 'https://stackoverflow.com'], ['MDN Web Docs', 'https://developer.mozilla.org'], ['Vercel', 'https://vercel.com'], ['npm', 'https://www.npmjs.com']] },
    { title: 'Streaming', color: 'rose', links: [['YouTube', 'https://www.youtube.com'], ['Netflix', 'https://www.netflix.com'], ['Twitch', 'https://www.twitch.tv'], ['Spotify', 'https://open.spotify.com']] },
    { title: 'Notícias', color: 'green', links: [['Hacker News', 'https://news.ycombinator.com'], ['The Verge', 'https://www.theverge.com'], ['Ars Technica', 'https://arstechnica.com'], ['TechCrunch', 'https://techcrunch.com']] },
    { title: 'Atalhos', color: 'amber', view: 'icons', links: [['Gmail', 'https://gmail.com'], ['WhatsApp', 'https://www.whatsapp.com'], ['Discord', 'https://discord.com'], ['Notion', 'https://www.notion.so'], ['Figma', 'https://www.figma.com'], ['Slack', 'https://slack.com'], ['Trello', 'https://trello.com'], ['Reddit', 'https://www.reddit.com']] },
    { title: 'Design', color: 'violet', links: [['Dribbble', 'https://dribbble.com'], ['Behance', 'https://www.behance.net'], ['Unsplash', 'https://unsplash.com']] },
  ],
}

async function screenshots() {
  mkdirSync('store-assets', { recursive: true })
  const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' })
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto('http://localhost:5199/newtab.html')
  await page.waitForSelector('section')

  // Popula dados de demonstração pela mesma camada de repositório da extensão.
  await page.evaluate(async (demo) => {
    const repo = await import('/src/shared/repo.ts')
    const { kv } = await import('/src/shared/storage.ts')
    await kv.clear()
    await repo.ensureSeed()
    const snap = await repo.loadSnapshot()
    for (const b of Object.values(snap.boards)) await repo.deleteBoard(b.id)
    const home = Object.values(snap.pages)[0]
    for (const t of demo.pages.slice(1)) await repo.createPage(t)
    for (const b of demo.boards) {
      const board = await repo.createBoard(home.id, b.title, b.color, b.view ?? 'list')
      for (const [title, url] of b.links) await repo.createCard(board.id, { title, url })
    }
    await repo.updateSettings({ lastPageId: home.id, wallpaper: 'aurora', layout: 'sides', accent: null })
  }, DEMO)

  const settle = () => page.waitForTimeout(1500) // favicons e transições
  const shot = async (name) => {
    await settle()
    await page.screenshot({ path: `store-assets/${name}` })
    console.log(`✓ store-assets/${name}`)
  }
  const settings = (s) =>
    page.evaluate(async (s) => (await import('/src/shared/repo.ts')).updateSettings(s), s)

  // 1. Layout laterais, fundo carmesim
  await shot('screenshot-1-boards.png')

  // 2. Layout livre com widget de ícones redimensionado, fundo áureo
  await page.evaluate(async () => {
    const repo = await import('/src/shared/repo.ts')
    const s = await repo.loadSnapshot()
    const pos = { Desenvolvimento: [0.0, 0.02], Streaming: [0.0, 0.5], 'Notícias': [0.77, 0.02], Atalhos: [0.34, 0.68], Design: [0.77, 0.5] }
    for (const b of Object.values(s.boards)) {
      const p = pos[b.title]
      if (p) await repo.updateBoard(b.id, { pos: { x: p[0], y: p[1] }, ...(b.title === 'Atalhos' ? { size: { w: 470, h: 100 } } : {}) })
    }
  })
  await settings({ layout: 'free', wallpaper: 'aurum' })
  await shot('screenshot-2-widgets.png')

  // 3. Busca em overlay, fundo abismo
  await settings({ wallpaper: 'abyss' })
  await settle()
  await page.keyboard.press('/')
  await page.keyboard.type('git')
  await shot('screenshot-3-search.png')
  await page.keyboard.press('Escape')

  // 4. Painel de aparência, fundo floresta
  await settings({ wallpaper: 'forest' })
  await page.click('[aria-label="Papel de parede e cor"]')
  await shot('screenshot-4-appearance.png')

  await page.close()
  await server.close()
}

try {
  if (!only || only === 'icons') await icons()
  if (!only || only === 'store') {
    await promoTiles()
    await screenshots()
  }
} finally {
  await browser.close()
}
