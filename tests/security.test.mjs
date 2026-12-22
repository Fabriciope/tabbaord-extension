/**
 * Testes de segurança (node:test). Os módulos TypeScript são carregados pelo próprio Vite
 * (ssrLoadModule), sem dependências extras.  Rodar: `npm run test:security`
 */
import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

let server, V, repo, sync, W, btc
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
  V = await server.ssrLoadModule('/src/shared/validate.ts')
  repo = await server.ssrLoadModule('/src/shared/repo.ts')
  sync = await server.ssrLoadModule('/src/shared/sync.ts')
  W = await server.ssrLoadModule('/src/shared/widgets.ts')
  btc = await server.ssrLoadModule('/src/newtab/widgets/bitcoinData.ts')
})
after(() => server?.close())

const T = Date.now()
const card = (extra = {}) => ({
  id: 'c_test1', type: 'card', boardId: 'b_inbox', title: 'ok', url: 'https://example.com/', note: '',
  order: 1000, createdAt: T, updatedAt: T, deletedAt: null, ...extra,
})

/** KV em memória com a mesma interface do adaptador real. */
const memKV = (init = {}) => {
  const d = structuredClone(init)
  return {
    d,
    getAll: async () => structuredClone(d),
    get: async (k) => structuredClone(d[k]),
    set: async (i) => void Object.assign(d, structuredClone(i)),
    remove: async (ks) => ks.forEach((k) => delete d[k]),
    clear: async () => Object.keys(d).forEach((k) => delete d[k]),
    subscribe: () => () => {},
  }
}

// --------------------------------------------------------------- SEC-01 URLs
describe('SEC-01 esquemas de URL perigosos', () => {
  const evil = [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(document.domain)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'blob:https://example.com/uuid',
    'chrome://settings',
    'chrome-extension://abc/page.html',
    'filesystem:https://x.com/temporary/a',
    'https://user:senha@example.com/',
    'https://' + 'a'.repeat(5000) + '.com',
    '',
    null,
    42,
  ]
  for (const u of evil) test(`rejeita ${String(u).slice(0, 40)}`, () => assert.equal(V.safeUrl(u), null))

  for (const u of ['https://github.com/', 'http://localhost:3000/x?y=1#z', 'ftp://ftp.example.org/f', 'file:///home/a.pdf'])
    test(`aceita ${u}`, () => assert.ok(V.safeUrl(u)))

  test('card com javascript: é descartado na validação', () => {
    assert.equal(V.sanitizeEntity(card({ url: 'javascript:alert(1)' })), null)
  })
  test('tombstone com URL inválida ainda propaga a exclusão', () => {
    const e = V.sanitizeEntity(card({ url: 'javascript:x', deletedAt: T }))
    assert.ok(e && e.deletedAt === T && e.url === 'about:blank')
  })
})

// --------------------------------------------------------------- SEC-02 backup
describe('SEC-02 restauração de backup não confiável', () => {
  const page = { id: 'p_home', type: 'page', title: 'Home', order: 1, createdAt: T, updatedAt: T, deletedAt: null }
  const board = { id: 'b_inbox', type: 'board', pageId: 'p_home', title: 'Inbox', color: 'blue', collapsed: false, order: 1, createdAt: T, updatedAt: T, deletedAt: null }
  const base = { app: 'tabboard', schemaVersion: 1, exportedAt: T, settings: {}, pages: [page], boards: [board], cards: [] }

  test('remove cards com URL javascript:/data:', () => {
    const { entities } = repo.parseBackup({
      ...base,
      cards: [card(), card({ id: 'c_evil1', url: 'javascript:fetch("//evil")' }), card({ id: 'c_evil2', url: 'data:text/html,x' })],
    })
    assert.deepEqual(entities.filter((e) => e.type === 'card').map((e) => e.id), ['c_test1'])
  })
  test('rejeita arquivo que não é backup (sem apagar nada antes)', () => {
    assert.throws(() => repo.parseBackup({ app: 'outro', pages: [] }))
    assert.throws(() => repo.parseBackup('texto'))
    assert.throws(() => repo.parseBackup({ ...base, pages: [] }))
  })
  test('IDs maliciosos (__proto__, path, script) são descartados', () => {
    const { entities } = repo.parseBackup({
      ...base,
      pages: [page, { ...page, id: '__proto__' }, { ...page, id: 'p_../../x' }, { ...page, id: 'p_<img onerror=1>' }],
    })
    assert.deepEqual(entities.filter((e) => e.type === 'page').map((e) => e.id), ['p_home'])
    assert.equal({}.polluted, undefined)
  })
  test('injeção de CSS na cor de destaque é ignorada', () => {
    const { settings } = repo.parseBackup({
      ...base,
      settings: { accent: 'red; background: url(https://evil.example/track)', layout: 'free', wallpaper: 'x"); }' },
    })
    assert.equal(settings.accent, null)
    assert.equal(settings.layout, 'free')
    assert.equal(settings.wallpaper, 'aurora')
  })
  test('títulos gigantes e caracteres de controle/bidi são limpos', () => {
    const { entities } = repo.parseBackup({
      ...base,
      cards: [card({ title: 'a‮gnp.exe\u0000' + 'x'.repeat(10_000) })],
    })
    const t = entities.find((e) => e.type === 'card').title
    assert.ok(t.length <= V.LIMITS.title && !/[\u0000‮]/.test(t))
  })
  test('números absurdos em posição/tamanho são limitados', () => {
    const { entities } = repo.parseBackup({
      ...base,
      boards: [{ ...board, pos: { x: 1e300, y: -5 }, size: { w: Infinity, h: 'x' } }],
    })
    const b = entities.find((e) => e.type === 'board')
    assert.deepEqual(b.pos, { x: 1, y: 0 })
    assert.ok(b.size.w <= 900 && b.size.h >= 96)
  })
  test('cards órfãos (board inexistente) são descartados', () => {
    const { entities } = repo.parseBackup({ ...base, cards: [card({ boardId: 'b_naoexiste' })] })
    assert.equal(entities.filter((e) => e.type === 'card').length, 0)
  })
  test('backup acima do limite de entidades é recusado', () => {
    assert.throws(() => repo.parseBackup({ ...base, cards: new Array(V.LIMITS.entities + 1).fill(card()) }))
  })
})

// --------------------------------------------------------------- SEC-03 sync
describe('SEC-03 payload remoto do chrome.storage.sync', () => {
  test('sanitizePayload descarta entidades inválidas e chaves que não batem com o conteúdo', () => {
    const p = sync.sanitizePayload({
      v: 1,
      settings: { accent: 'url(https://evil)', privacy: true, updatedAt: T },
      entities: {
        'c:c_test1': card(),
        'c:c_evil1': card({ id: 'c_evil1', url: 'javascript:alert(1)' }),
        'c:c_mismatch': card(), // chave diz c_mismatch, conteúdo diz c_test1
        __proto__: card(),
        'x:y': card(),
      },
    })
    assert.deepEqual(Object.keys(p.entities), ['c:c_test1'])
    assert.equal(p.settings.accent, null)
    assert.equal(p.settings.privacy, true)
  })

  test('ciclo completo: dado malicioso no remoto não chega ao storage local', async () => {
    const remote = memKV()
    const R = { get: remote.getAll, set: remote.set, remove: remote.remove }
    const meta = (dev) => ({ meta: { schemaVersion: 1, deviceId: dev } })
    // Dispositivo "atacante" grava direto no storage local (contornando a UI) e sincroniza.
    // O próprio envio já valida: o card malicioso nem sai do dispositivo.
    const A = memKV({ ...meta('A'), 'c:c_test1': card(), 'c:c_evil1': card({ id: 'c_evil1', url: 'javascript:alert(1)' }) })
    await sync.syncNow(A, R)
    const B = memKV(meta('B'))
    await sync.syncNow(B, R)
    assert.ok(B.d['c:c_test1'])
    assert.equal(B.d['c:c_evil1'], undefined)
  })

  test('bomba de gzip é recusada sem travar (teto de descompressão)', async () => {
    const big = JSON.stringify({ v: 1, settings: null, entities: { pad: 'x'.repeat(40 * 1024 * 1024) } })
    const gz = new Uint8Array(await new Response(new Blob([big]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
    let bin = ''
    for (let i = 0; i < gz.length; i += 0x8000) bin += String.fromCharCode(...gz.subarray(i, i + 0x8000))
    const b64 = btoa(bin)
    const remote = memKV({ m: { v: 1, n: 1, hash: 'x', by: 'Z', at: T }, c0: b64 })
    const local = memKV({ meta: { schemaVersion: 1, deviceId: 'B' } })
    const status = await sync.syncNow(local, { get: remote.getAll, set: remote.set, remove: remote.remove })
    // O payload ilegível é ignorado e substituído pelo estado local válido.
    assert.equal(status.state, 'ok')
    assert.ok(remote.d.m.hash !== 'x')
  })
})

// --------------------------------------------------------------- SEC-04 settings/tema
describe('SEC-04 valores usados em CSS', () => {
  test('cor de destaque só aceita #rrggbb', () => {
    for (const v of ['red', '#fff', 'var(--x)', '#12345g', 'url(x)', '#ff0000; x:y']) assert.equal(V.isHexColor(v), false)
    assert.equal(V.isHexColor('#FF5A5F'), true)
  })
  test('imagem de fundo só aceita data URL de imagem sem caracteres de escape', () => {
    assert.equal(V.isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true)
    for (const v of [
      'data:image/png;base64,AAA"); background:url(https://evil)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'https://evil.example/x.png',
      'data:text/html;base64,PHNjcmlwdD4=',
    ])
      assert.equal(V.isSafeImageDataUrl(v), false)
  })
  test('preferências com tipos errados voltam ao padrão', () => {
    const s = V.sanitizeSettings(
      { privacy: 'yes', openInNewTab: 1, layout: 'evil', lastPageId: '__proto__', updatedAt: NaN },
      repo.defaultSettings(),
    )
    assert.equal(s.privacy, false)
    assert.equal(s.openInNewTab, false)
    assert.equal(s.layout, 'sides')
    assert.equal(s.lastPageId, null)
    assert.equal(s.updatedAt, 0)
    assert.equal(V.sanitizeSettings({ focusSearch: 'sim' }, repo.defaultSettings()).focusSearch, true)
    assert.equal(V.sanitizeSettings({ focusSearch: false }, repo.defaultSettings()).focusSearch, false)
  })
})

// --------------------------------------------------------------- SEC-05 snapshot
describe('SEC-05 leitura do storage local (dados antigos/corrompidos)', () => {
  test('parseSnapshot ignora cards perigosos já gravados por versões anteriores', () => {
    const snap = repo.parseSnapshot({
      settings: { accent: 'url(//evil)' },
      'p:p_home': { id: 'p_home', type: 'page', title: 'Home', order: 1, createdAt: 0, updatedAt: 0, deletedAt: null },
      'c:c_test1': card(),
      'c:c_evil1': card({ id: 'c_evil1', url: 'javascript:alert(1)' }),
      'c:__proto__': card(),
    })
    assert.deepEqual(Object.keys(snap.cards), ['c_test1'])
    assert.equal(snap.settings.accent, null)
    assert.equal(Object.getPrototypeOf(snap.cards), Object.prototype)
  })
})

// --------------------------------------------------------------- SEC-06 widgets
describe('SEC-06 widgets (configuração e dados externos)', () => {
  const board = { id: 'b_w1', type: 'board', pageId: 'p_home', title: 'W', color: 'amber', collapsed: false, order: 1, createdAt: T, updatedAt: T, deletedAt: null }

  test('tipo de widget desconhecido é ignorado (vira board comum)', () => {
    const b = V.sanitizeEntity({ ...board, widget: '<script>' })
    assert.equal(b.widget, undefined)
  })
  test('config do Bitcoin só aceita moedas e períodos da lista', () => {
    const b = V.sanitizeEntity({ ...board, widget: 'bitcoin', config: { currency: 'usd&x=1', range: '9999' } })
    assert.deepEqual(b.config, { currency: 'brl', range: '7' })
    assert.deepEqual(W.sanitizeWidgetConfig('bitcoin', { currency: 'eur', range: '30' }), { currency: 'eur', range: '30' })
  })
  test('config do Google só aceita apps do catálogo, sem duplicatas', () => {
    const c = W.sanitizeWidgetConfig('google', { apps: ['gmail', 'gmail', 'javascript:alert(1)', '__proto__', 42, 'drive'] })
    assert.deepEqual(c.apps, ['gmail', 'drive'])
  })
  test('todos os links do catálogo do Google são HTTPS em domínios do Google', () => {
    for (const a of W.GOOGLE_APPS) {
      const u = new URL(a.url)
      assert.equal(u.protocol, 'https:')
      assert.match(u.hostname, /(^|\.)(google|youtube)\.com$/)
    }
  })
  test('ícones oficiais só vêm do caminho de marca do gstatic, liberado na CSP', () => {
    const base = new URL(W.GOOGLE_ICON_BASE)
    assert.equal(base.href, 'https://www.gstatic.com/images/branding/product/2x/')
    for (const a of W.GOOGLE_APPS) {
      assert.match(a.icon, /^[a-z0-9_]+\.png$/)
      assert.ok(new URL(a.icon, base).href.startsWith(base.href))
    }
  })
  test('resposta da API de preços é validada (lixo, NaN, negativos, tamanho)', () => {
    assert.throws(() => btc.parsePrices(null))
    assert.throws(() => btc.parsePrices({ prices: 'x' }))
    assert.throws(() => btc.parsePrices({ prices: [[1, 2]] }))
    assert.throws(() => btc.parsePrices({ prices: new Array(10_001).fill([1, 1]) }))
    const pts = btc.parsePrices({ prices: [[3, 30], [1, 10], [2, NaN], ['x', 5], [4, -1], [5, '<img>'], [6, 60]] })
    assert.deepEqual(pts, [{ t: 1, p: 10 }, { t: 3, p: 30 }, { t: 6, p: 60 }])
  })
  test('série longa é reduzida a no máximo 200 pontos, preservando as pontas', () => {
    const pts = btc.parsePrices({ prices: Array.from({ length: 2000 }, (_, i) => [i + 1, 100 + i]) })
    assert.ok(pts.length <= 200)
    assert.deepEqual(pts[0], { t: 1, p: 100 })
    assert.deepEqual(pts.at(-1), { t: 2000, p: 2099 })
  })
  test('Quick Save nunca grava num widget', async () => {
    const src = await import('node:fs').then((fs) => fs.readFileSync('src/shared/repo.ts', 'utf8'))
    assert.match(src, /snap\.boards\[boardId\]\.widget/)
  })
})

// --------------------------------------------------------------- SEC-07 novos widgets
describe('SEC-07 widgets: relógio, clima, cotações, calendário, notas, pomodoro, pesquisa', () => {
  let wx, fx, remote
  before(async () => {
    wx = await server.ssrLoadModule('/src/newtab/widgets/WeatherWidget.tsx')
    fx = await server.ssrLoadModule('/src/newtab/widgets/FxWidget.tsx')
    remote = await server.ssrLoadModule('/src/newtab/widgets/remote.ts')
  })

  test('todos os tipos são aceitos e tipos desconhecidos rejeitados', () => {
    for (const k of W.WIDGET_KINDS) assert.equal(W.isWidgetKind(k), true)
    for (const k of ['evil', '__proto__', '', null]) assert.equal(W.isWidgetKind(k), false)
  })
  test('notas: mantém quebras de linha, remove controles/bidi e limita o tamanho', () => {
    const c = W.sanitizeWidgetConfig('notes', { text: 'linha 1\nlinha 2\u0000‮' + 'x'.repeat(10_000) })
    assert.ok(c.text.startsWith('linha 1\nlinha 2'))
    assert.ok(!/[\u0000‮]/.test(c.text))
    assert.ok(c.text.length <= W.NOTES_MAX)
  })
  test('relógio: fuso inválido ou malicioso vira null', () => {
    for (const tz of ['Mars/Olympus', '../../etc', 'America/Sao_Paulo"); x', 42]) assert.equal(W.sanitizeWidgetConfig('clock', { tz2: tz }).tz2, null)
    assert.equal(W.sanitizeWidgetConfig('clock', { tz2: 'Asia/Tokyo' }).tz2, 'Asia/Tokyo')
  })
  test('clima: coordenadas fora da faixa descartam a cidade; nome é limpo', () => {
    assert.equal(W.sanitizeWidgetConfig('weather', { city: 'X', lat: 200, lon: 0 }).city, undefined)
    const ok = W.sanitizeWidgetConfig('weather', { city: 'BH\u0000\n<b>', lat: -19.9, lon: -43.9, unit: 'k' })
    assert.equal(ok.city, 'BH <b>')
    assert.equal(ok.unit, 'c')
  })
  test('cotações e pesquisa: só valores das listas fechadas', () => {
    assert.deepEqual(W.sanitizeWidgetConfig('fx', { codes: ['USD', 'BTC', 'usd', '../', 'EUR'] }).codes, ['USD', 'EUR'])
    assert.equal(W.sanitizeWidgetConfig('search', { engine: 'javascript:alert(1)' }).engine, 'default')
    for (const e of Object.values(W.SEARCH_ENGINES)) if (e.url) assert.match(e.url, /^https:\/\/[^/]+\/.*q=$/)
  })
  test('pomodoro: durações e timestamps limitados', () => {
    const c = W.sanitizeWidgetConfig('pomodoro', { focusMin: 1e9, breakMin: -5, endsAt: 'x', remaining: 1e12, mode: 'hack' })
    assert.deepEqual(c, { focusMin: 25, breakMin: 5, mode: 'focus', endsAt: null, remaining: null })
  })
  test('fetchJson recusa hosts fora da allowlist e HTTP', async () => {
    await assert.rejects(remote.fetchJson('https://evil.example/api'), /não permitido/)
    await assert.rejects(remote.fetchJson('http://api.open-meteo.com/v1/forecast'), /não permitido/)
  })
  test('clima: resposta inválida é rejeitada e campos lixo saneados', () => {
    assert.throws(() => wx.parseForecast({ current: { temperature_2m: 'quente' } }))
    const f = wx.parseForecast({
      current: { temperature_2m: 21.4, weather_code: 999, wind_speed_10m: NaN },
      daily: { time: ['2026-12-22', '<img>', '2026-12-24'], weather_code: [1, 2, 3], temperature_2m_max: [28, 27, 'x'], temperature_2m_min: [18, 17, 16] },
    })
    assert.equal(f.code, 3)
    assert.equal(f.wind, 0)
    assert.deepEqual(f.daily.map((d) => d.date), ['2026-12-22'])
  })
  test('geocodificação: limita resultados e descarta coordenadas inválidas', () => {
    const p = wx.parsePlaces({ results: [{ name: 'A‮', latitude: 1, longitude: 2, country: 'BR' }, { name: 'B', latitude: 999, longitude: 0 }, ...Array(20).fill({ name: 'C', latitude: 0, longitude: 0 })] })
    assert.equal(p[0].name, 'A, BR')
    assert.ok(p.length <= 8 && p.every((x) => Math.abs(x.lat) <= 90))
  })
  test('cotações: só moedas pedidas, números finitos e positivos', () => {
    const q = fx.parseQuotes({ USDBRL: { bid: '5.64', pctChange: '-0.6' }, EURBRL: { bid: 'NaN' }, EVILBRL: { bid: '1' } }, ['USD', 'EUR'])
    assert.deepEqual(q, [{ code: 'USD', bid: 5.64, pct: -0.6 }])
    assert.throws(() => fx.parseQuotes({}, ['USD']))
  })
})
