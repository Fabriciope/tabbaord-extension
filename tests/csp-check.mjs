/**
 * Verificação em navegador real (Chrome headless via playwright-core):
 *  1. serve o build de produção (dist/) com a MESMA CSP declarada no manifest;
 *  2. grava dados maliciosos direto no armazenamento (como se viessem de versão antiga/corrompida);
 *  3. confirma que a página funciona, que nenhum link perigoso é renderizado e que não há
 *     violações de CSP nem execução de script injetado.
 *
 * Rodar depois de `npm run build:store`:  npm run test:csp
 * Limitação: fora da extensão as APIs chrome.* não existem (usa o fallback em localStorage).
 */
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { buildManifest } from '../manifest.config.ts'

const csp = buildManifest('store').content_security_policy.extension_pages
const server = await preview({ preview: { port: 5198, strictPort: true, headers: { 'Content-Security-Policy': csp } }, logLevel: 'error' })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })

const violations = []
const errors = []
await page.exposeFunction('__report', (v) => violations.push(v))
await page.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => window.__report(`${e.violatedDirective} ${e.blockedURI}`))
  window.__pwned = false
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('dialog', async (d) => {
  errors.push(`dialog aberto: ${d.message()}`)
  await d.dismiss()
})

const T = Date.now()
const P = 'tabboard:'
const evilData = {
  meta: { schemaVersion: 1, deviceId: 'd_test' },
  settings: { lastPageId: 'p_home', layout: 'sides', wallpaper: 'aurora', accent: 'red;background:url(https://evil.example/t)', updatedAt: 1 },
  wallpaper: { dataUrl: 'data:image/png;base64,AA"),url(https://evil.example/w', accent: '#ff0000' },
  'p:p_home': { id: 'p_home', type: 'page', title: '<img src=x onerror="window.__pwned=true">', order: 1, createdAt: 0, updatedAt: 0, deletedAt: null },
  'b:b_inbox': { id: 'b_inbox', type: 'board', pageId: 'p_home', title: '<script>window.__pwned=true</script>', color: 'blue', collapsed: false, order: 1, createdAt: 0, updatedAt: 0, deletedAt: null },
  'b:b_btc': { id: 'b_btc', type: 'board', pageId: 'p_home', title: 'Bitcoin', color: 'amber', collapsed: false, order: 2, createdAt: 0, updatedAt: 0, deletedAt: null, widget: 'bitcoin', config: { currency: 'usd', range: '1' } },
  'b:b_goo': { id: 'b_goo', type: 'board', pageId: 'p_home', title: 'Google', color: 'blue', collapsed: false, order: 3, createdAt: 0, updatedAt: 0, deletedAt: null, widget: 'google', config: { apps: ['gmail', 'drive', 'docs'] } },
  'b:b_wx': { id: 'b_wx', type: 'board', pageId: 'p_home', title: 'Clima', color: 'blue', collapsed: false, order: 4, createdAt: 0, updatedAt: 0, deletedAt: null, widget: 'weather', config: { city: 'São Paulo', lat: -23.55, lon: -46.63, unit: 'c' } },
  'b:b_fx': { id: 'b_fx', type: 'board', pageId: 'p_home', title: 'Cotações', color: 'green', collapsed: false, order: 5, createdAt: 0, updatedAt: 0, deletedAt: null, widget: 'fx', config: { codes: ['USD'] } },
  'c:c_ok': { id: 'c_ok', type: 'card', boardId: 'b_inbox', title: 'Exemplo', url: 'https://example.com/', note: '', order: 1, createdAt: T, updatedAt: T, deletedAt: null },
  'c:c_js': { id: 'c_js', type: 'card', boardId: 'b_inbox', title: 'JS', url: 'javascript:window.__pwned=true', note: '', order: 2, createdAt: T, updatedAt: T, deletedAt: null },
  'c:c_data': { id: 'c_data', type: 'card', boardId: 'b_inbox', title: 'DATA', url: 'data:text/html,<script>alert(1)</script>', note: '', order: 3, createdAt: T, updatedAt: T, deletedAt: null },
}

try {
  await page.goto('http://localhost:5198/newtab.html')
  await page.evaluate(
    ([data, prefix]) => {
      localStorage.clear()
      for (const [k, v] of Object.entries(data)) localStorage.setItem(prefix + k, JSON.stringify(v))
    },
    [evilData, P],
  )
  await page.reload()
  await page.waitForSelector('section', { timeout: 10_000 })
  await page.waitForTimeout(500)

  // Widget do Bitcoin: a CSP precisa permitir api.coingecko.com (e só ela).
  const btcOk = await page
    .waitForFunction(
      () => {
        const sec = [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === 'Bitcoin')
        return /US\$/.test(sec?.querySelector('.text-2xl')?.textContent ?? '')
      },
      null,
      { timeout: 15_000 },
    )
    .then(() => true)
    .catch(() => false)

  // Widget do Google: ícones oficiais carregam sob a CSP (img-src restrita ao CDN de marca).
  const googleIcons = await page
    .waitForFunction(() => {
      const imgs = [...document.querySelectorAll('img[src^="https://www.gstatic.com/"]')]
      return imgs.length === 3 && imgs.every((i) => i.complete && i.naturalWidth > 0) ? imgs.length : false
    }, null, { timeout: 15_000 })
    .then((h) => h.jsonValue())
    .catch(() => 0)

  // Clima e cotações também precisam passar pela CSP (connect-src).
  const online = await page
    .waitForFunction(() => {
      const t = (title) => [...document.querySelectorAll('section')].find((s) => s.querySelector('h2')?.textContent === title)?.textContent ?? ''
      return /\d+°/.test(t('Clima')) && /R\$/.test(t('Cotações'))
    }, null, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false)
  if (!online) console.warn('⚠ clima/cotações sem dados (sem internet?)')

  const result = await page.evaluate(() => ({
    pwned: window.__pwned,
    hrefs: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
    titles: [...document.querySelectorAll('section h2')].map((h) => h.textContent),
    pageTab: document.querySelector('nav button')?.textContent,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    scripts: document.querySelectorAll('script:not([src])').length,
    injectedImg: document.querySelectorAll('img[src="x"]').length,
  }))

  // Funciona: o card válido aparece
  assert.ok(result.hrefs.includes('https://example.com/'), 'card válido renderizado')
  // Nenhum link perigoso
  assert.ok(result.hrefs.every((h) => /^(https?|ftp|file):/.test(h)), `hrefs seguros: ${result.hrefs}`)
  // HTML em títulos é texto, não marcação
  assert.equal(result.injectedImg, 0)
  assert.equal(result.scripts, 0)
  assert.equal(result.titles[0], '<script>window.__pwned=true</script>')
  // CSS injetado ignorado: volta à cor do preset
  assert.equal(result.accent, '#ff5a5f')

  // Tentativas de navegação perigosa pela própria página também são barradas pela CSP
  await page.evaluate(() => {
    const a = document.createElement('a')
    a.href = 'javascript:window.__pwned=true'
    document.body.appendChild(a)
    a.click()
  })
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(() => window.__pwned), false, 'javascript: bloqueado pela CSP')
  assert.ok(violations.some((v) => v.startsWith('script-src')), 'CSP reportou o bloqueio do javascript:')

  // Interação normal: busca funciona sob a CSP
  await page.keyboard.press('/')
  await page.keyboard.type('exem')
  await page.waitForSelector('.fixed ul a')
  assert.equal(await page.locator('.fixed ul a').count(), 1)

  assert.ok(!violations.some((v) => v.startsWith('connect-src')), 'CSP não bloqueia a API de preços')
  assert.ok(!violations.some((v) => v.startsWith('img-src')), 'CSP não bloqueia os ícones oficiais do Google')
  if (!googleIcons) console.warn('⚠ ícones do Google não carregaram (sem internet?)')
  if (!btcOk) console.warn('⚠ widget do Bitcoin sem dados (sem internet?) — verificação de rede pulada')
  const unexpected = violations.filter((v) => !v.startsWith('script-src'))
  assert.deepEqual(unexpected, [], 'nenhuma outra violação de CSP no uso normal')
  assert.deepEqual(errors, [], 'nenhum erro de página')
  console.log('✓ CSP e renderização seguras:', JSON.stringify({ hrefs: result.hrefs, accent: result.accent, violations, bitcoin: btcOk, googleIcons, weatherFx: online }))
} finally {
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}
