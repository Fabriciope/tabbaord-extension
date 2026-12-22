/**
 * Repositório: única camada que escreve no storage.
 * Cada entidade fica numa chave própria (p:<id>, b:<id>, c:<id>), então o service worker
 * (Quick Save) e a Nova Aba podem gravar ao mesmo tempo sem sobrescrever o estado inteiro.
 */
import { kv } from './storage'
import { newId } from './ids'
import { byOrder, orderBetween } from './order'
import type {
  BackupFile, Board, BoardColor, BoardView, Card, Entity, Meta, Page, Settings, Snapshot,
} from './types'
import { WIDGET_DEFAULTS, type WidgetConfig, type WidgetKind } from './widgets'
import { LIMITS, cleanText, safeUrl, sanitizeEntity, sanitizeKeyedEntity, sanitizeSettings } from './validate'

export const SCHEMA_VERSION = 1

const PREFIX = { page: 'p:', board: 'b:', card: 'c:' } as const
export const keyOf = (e: Pick<Entity, 'type' | 'id'>) => PREFIX[e.type] + e.id

export const defaultSettings = (): Settings => ({
  lastPageId: null,
  quickSaveBoardId: null,
  privacy: false,
  openInNewTab: false,
  wallpaper: 'aurora',
  accent: null,
  layout: 'sides',
  focusSearch: true,
  updatedAt: 0,
})

/** Converte o dump cru do storage num snapshot sem tombstones. */
export function parseSnapshot(raw: Record<string, unknown>): Snapshot {
  const snap: Snapshot = { pages: {}, boards: {}, cards: {}, settings: defaultSettings() }
  for (const [k, v] of Object.entries(raw)) applyChange(snap, k, v)
  return snap
}

/**
 * Aplica uma alteração de chave (vinda do onChanged) ao snapshot, in-place.
 * Tudo é validado na leitura: dados antigos ou corrompidos nunca chegam à interface.
 */
export function applyChange(snap: Snapshot, key: string, value: unknown) {
  if (key === 'settings') {
    snap.settings = sanitizeSettings(value, defaultSettings())
    return
  }
  const map =
    key.startsWith(PREFIX.page) ? snap.pages
    : key.startsWith(PREFIX.board) ? snap.boards
    : key.startsWith(PREFIX.card) ? snap.cards
    : null
  if (!map) return
  const id = key.slice(2)
  const e = value === undefined ? null : sanitizeKeyedEntity(key, value)
  if (!e || e.deletedAt) delete (map as Record<string, Entity>)[id]
  else (map as Record<string, Entity>)[e.id] = e
}

export async function loadSnapshot(): Promise<Snapshot> {
  return parseSnapshot(await kv.getAll())
}

const now = () => Date.now()

/** Grava entidades validadas. Recusa (lança erro) qualquer entidade inválida. */
async function put<T extends Entity>(...entities: T[]): Promise<T[]> {
  const t = now()
  const clean = entities.map((e) => {
    const c = sanitizeEntity({ ...e, updatedAt: t }, e.type)
    if (!c) throw new Error('Dados inválidos')
    return c as T
  })
  await kv.set(Object.fromEntries(clean.map((e) => [keyOf(e), e])))
  return clean
}

async function patch<T extends Entity>(type: T['type'], id: string, changes: Partial<T>) {
  const cur = sanitizeKeyedEntity(PREFIX[type] + id, await kv.get(PREFIX[type] + id)) as T | null
  if (!cur || cur.deletedAt) return
  // id e type nunca mudam por patch.
  await put({ ...cur, ...changes, id: cur.id, type: cur.type } as T)
}

const lastOrder = (items: { order: number }[]) =>
  items.length ? Math.max(...items.map((i) => i.order)) : undefined

// ---------------------------------------------------------------- settings

export async function updateSettings(changes: Partial<Settings>) {
  const cur = sanitizeSettings(await kv.get('settings'), defaultSettings())
  // Trocar de página é preferência local: não conta como alteração para a sincronização.
  const localOnly = Object.keys(changes).every((k) => k === 'lastPageId')
  const next = { ...cur, ...changes, updatedAt: localOnly ? cur.updatedAt : now() }
  await kv.set({ settings: sanitizeSettings(next, cur) })
}

// ---------------------------------------------------------------- seed

/**
 * Cria a estrutura inicial (página Home + board Inbox) se o storage estiver vazio.
 * Usa IDs fixos: se o service worker e a Nova Aba rodarem o seed ao mesmo tempo,
 * ambos gravam as mesmas chaves e nada é duplicado.
 */
export async function ensureSeed() {
  const meta = await kv.get<Meta>('meta')
  if (meta) return
  // updatedAt = 0: num dispositivo novo, qualquer dado já sincronizado vence o seed.
  const t = 0
  const page: Page = {
    id: 'p_home', type: 'page', title: 'Home', order: 1000,
    createdAt: t, updatedAt: t, deletedAt: null,
  }
  const inbox: Board = {
    id: 'b_inbox', type: 'board', pageId: page.id, title: 'Inbox', color: 'blue',
    collapsed: false, order: 1000, createdAt: t, updatedAt: t, deletedAt: null,
  }
  const samples: Card[] = [
    ['MDN Web Docs', 'https://developer.mozilla.org/'],
    ['GitHub', 'https://github.com/'],
  ].map(([title, url], i) => ({
    id: `c_seed${i}`, type: 'card', boardId: inbox.id, title, url, note: '',
    order: (i + 1) * 1000, createdAt: t, updatedAt: t, deletedAt: null,
  }))
  await kv.set({
    meta: { schemaVersion: SCHEMA_VERSION, deviceId: newId('d') } satisfies Meta,
    settings: { ...defaultSettings(), lastPageId: page.id, quickSaveBoardId: inbox.id, updatedAt: 0 },
    ...Object.fromEntries([page, inbox, ...samples].map((e) => [keyOf(e), e])),
  })
}

// ---------------------------------------------------------------- pages

export async function createPage(title: string): Promise<Page> {
  const snap = await loadSnapshot()
  const t = now()
  const page: Page = {
    id: newId('p'), type: 'page', title,
    order: orderBetween(lastOrder(Object.values(snap.pages))),
    createdAt: t, updatedAt: t, deletedAt: null,
  }
  return (await put(page))[0]
}

export const updatePage = (id: string, changes: Partial<Page>) => patch<Page>('page', id, changes)

/** Exclusão em cascata (tombstones em boards e cards da página). */
export async function deletePage(id: string) {
  const snap = await loadSnapshot()
  const t = now()
  const page = snap.pages[id]
  if (!page) return
  const boards = Object.values(snap.boards).filter((b) => b.pageId === id)
  const boardIds = new Set(boards.map((b) => b.id))
  const cards = Object.values(snap.cards).filter((c) => boardIds.has(c.boardId))
  await put(...[page, ...boards, ...cards].map((e) => ({ ...e, deletedAt: t })))
}

// ---------------------------------------------------------------- boards

export async function createBoard(
  pageId: string,
  title: string,
  color: BoardColor = 'slate',
  view: BoardView = 'list',
  widget?: WidgetKind,
) {
  const snap = await loadSnapshot()
  const siblings = Object.values(snap.boards).filter((b) => b.pageId === pageId)
  const t = now()
  const board: Board = {
    id: newId('b'), type: 'board', pageId, title, color, collapsed: false, view,
    ...(widget ? { widget, config: WIDGET_DEFAULTS[widget].config } : {}),
    order: orderBetween(lastOrder(siblings)), createdAt: t, updatedAt: t, deletedAt: null,
  }
  return (await put(board))[0]
}

export const updateBoard = (id: string, changes: Partial<Board>) =>
  patch<Board>('board', id, changes)

let configQueue: Promise<unknown> = Promise.resolve()
/**
 * Mescla parte da configuração de um widget. `guard` permite compare-and-set: a alteração só é aplicada
 * se a configuração atual passar no teste (ex.: duas abas concluindo o mesmo pomodoro). Devolve se aplicou.
 */
export function updateWidgetConfig(id: string, changes: WidgetConfig, guard?: (cur: WidgetConfig) => boolean): Promise<boolean> {
  // Fila: duas alterações seguidas (ex.: período e moeda) nunca leem o mesmo valor antigo.
  const job = configQueue.then(async () => {
    const cur = sanitizeKeyedEntity(PREFIX.board + id, await kv.get(PREFIX.board + id)) as Board | null
    if (!cur?.widget) return false
    if (guard && !guard(cur.config ?? {})) return false
    await patch<Board>('board', id, { config: { ...cur.config, ...changes } })
    return true
  })
  configQueue = job.catch(() => {})
  return job
}

export async function deleteBoard(id: string) {
  const snap = await loadSnapshot()
  const board = snap.boards[id]
  if (!board) return
  const t = now()
  const cards = Object.values(snap.cards).filter((c) => c.boardId === id)
  await put(...[board, ...cards].map((e) => ({ ...e, deletedAt: t })))
}

// ---------------------------------------------------------------- cards

export async function createCard(boardId: string, data: { title: string; url: string }) {
  const url = safeUrl(data.url)
  if (!url) throw new Error('URL não permitida')
  const snap = await loadSnapshot()
  const siblings = Object.values(snap.cards).filter((c) => c.boardId === boardId)
  const t = now()
  const card: Card = {
    id: newId('c'), type: 'card', boardId, title: cleanText(data.title) || url, url, note: '',
    order: orderBetween(lastOrder(siblings)), createdAt: t, updatedAt: t, deletedAt: null,
  }
  return (await put(card))[0]
}

export const updateCard = (id: string, changes: Partial<Card>) => patch<Card>('card', id, changes)

export async function deleteCard(id: string) {
  await patch<Card>('card', id, { deletedAt: now() })
}

/** Move o card para o fim de outro board (ex.: soltar numa aba de página). */
export async function moveCardToBoardEnd(cardId: string, boardId: string) {
  const snap = await loadSnapshot()
  const siblings = Object.values(snap.cards).filter((c) => c.boardId === boardId && c.id !== cardId)
  await updateCard(cardId, { boardId, order: orderBetween(lastOrder(siblings)) })
}

// ---------------------------------------------------------------- quick save

export type QuickSaveResult = 'saved' | 'duplicate' | 'invalid'

/** Usado pelo service worker no Ctrl+B. Garante um board de destino válido. */
export async function quickSave(rawUrl: string | undefined, rawTitle: string | undefined) {
  // URL e título vêm da página aberta (controlados por terceiros): valida esquema e tamanho.
  const url = safeUrl(rawUrl)
  if (!url) return 'invalid' satisfies QuickSaveResult
  const title = cleanText(rawTitle)
  await ensureSeed()
  const snap = await loadSnapshot()
  let boardId = snap.settings.quickSaveBoardId
  if (!boardId || !snap.boards[boardId] || snap.boards[boardId].widget) {
    const page =
      Object.values(snap.pages).sort(byOrder)[0] ?? (await createPage('Home'))
    const inbox =
      Object.values(snap.boards).find((b) => b.pageId === page.id && b.title === 'Inbox' && !b.widget) ??
      (await createBoard(page.id, 'Inbox', 'blue'))
    boardId = inbox.id
    await updateSettings({ quickSaveBoardId: boardId })
  }
  const dup = Object.values(snap.cards).some((c) => c.boardId === boardId && c.url === url)
  if (dup) return 'duplicate' satisfies QuickSaveResult
  await createCard(boardId, { url, title: title || url })
  return 'saved' satisfies QuickSaveResult
}

// ---------------------------------------------------------------- backup

export async function exportBackup(): Promise<BackupFile> {
  const s = await loadSnapshot()
  return {
    app: 'tabboard',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now(),
    settings: s.settings,
    pages: Object.values(s.pages),
    boards: Object.values(s.boards),
    cards: Object.values(s.cards),
  }
}

/**
 * Valida um arquivo de backup por completo, SEM tocar no storage.
 * Arquivos de backup podem vir de qualquer lugar: tudo é tratado como entrada não confiável.
 */
export function parseBackup(raw: unknown): { settings: Settings; entities: Entity[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Arquivo inválido')
  const f = raw as Partial<Record<keyof BackupFile, unknown>>
  if (f.app !== 'tabboard') throw new Error('Este arquivo não é um backup do TabBoard')
  if (typeof f.schemaVersion === 'number' && f.schemaVersion > SCHEMA_VERSION)
    throw new Error('Backup criado por uma versão mais nova do TabBoard')
  if (!Array.isArray(f.pages) || !Array.isArray(f.boards) || !Array.isArray(f.cards))
    throw new Error('Arquivo inválido')
  if (f.pages.length + f.boards.length + f.cards.length > LIMITS.entities)
    throw new Error('Backup grande demais')

  const live = (e: Entity | null): e is Entity => !!e && e.deletedAt === null
  const pages = f.pages.map((e) => sanitizeEntity(e, 'page')).filter(live) as Page[]
  if (!pages.length) throw new Error('Backup sem páginas válidas')
  const pageIds = new Set(pages.map((p) => p.id))
  const boards = (f.boards.map((e) => sanitizeEntity(e, 'board')).filter(live) as Board[]).filter((b) =>
    pageIds.has(b.pageId),
  )
  const boardIds = new Set(boards.map((b) => b.id))
  const cards = (f.cards.map((e) => sanitizeEntity(e, 'card')).filter(live) as Card[]).filter((c) =>
    boardIds.has(c.boardId),
  )

  const settings = sanitizeSettings(f.settings, defaultSettings())
  if (settings.lastPageId && !pageIds.has(settings.lastPageId)) settings.lastPageId = pages[0].id
  if (settings.quickSaveBoardId && !boardIds.has(settings.quickSaveBoardId)) settings.quickSaveBoardId = null
  return { settings, entities: [...pages, ...boards, ...cards] }
}

/** Substitui todos os dados pelo conteúdo do backup (validado antes de apagar qualquer coisa). */
export async function importBackup(raw: unknown) {
  const { settings, entities } = parseBackup(raw)
  const keep = await kv.get<Meta>('meta')
  const wallpaper = await kv.get('wallpaper') // a imagem de fundo não faz parte do backup
  await kv.clear()
  await kv.set({
    meta: keep ?? { schemaVersion: SCHEMA_VERSION, deviceId: newId('d') },
    settings: { ...settings, updatedAt: now() },
    ...(wallpaper ? { wallpaper } : {}),
  })
  await put(...entities)
}
