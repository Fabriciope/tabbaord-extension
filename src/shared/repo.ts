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

export const SCHEMA_VERSION = 1

const PREFIX = { page: 'p:', board: 'b:', card: 'c:' } as const
export const keyOf = (e: Pick<Entity, 'type' | 'id'>) => PREFIX[e.type] + e.id

export const defaultSettings = (): Settings => ({
  lastPageId: null,
  quickSaveBoardId: null,
  privacy: false,
  openInNewTab: false,
  wallpaper: 'crimson',
  accent: null,
  layout: 'sides',
  updatedAt: 0,
})

/** Converte o dump cru do storage num snapshot sem tombstones. */
export function parseSnapshot(raw: Record<string, unknown>): Snapshot {
  const snap: Snapshot = { pages: {}, boards: {}, cards: {}, settings: defaultSettings() }
  for (const [k, v] of Object.entries(raw)) applyChange(snap, k, v)
  return snap
}

/** Aplica uma alteração de chave (vinda do onChanged) ao snapshot, in-place. */
export function applyChange(snap: Snapshot, key: string, value: unknown) {
  if (key === 'settings') {
    snap.settings = { ...defaultSettings(), ...(value as Settings) }
    return
  }
  const map =
    key.startsWith(PREFIX.page) ? snap.pages
    : key.startsWith(PREFIX.board) ? snap.boards
    : key.startsWith(PREFIX.card) ? snap.cards
    : null
  if (!map) return
  const id = key.slice(2)
  const e = value as Entity | undefined
  if (!e || e.deletedAt) delete (map as Record<string, Entity>)[id]
  else (map as Record<string, Entity>)[id] = e
}

export async function loadSnapshot(): Promise<Snapshot> {
  return parseSnapshot(await kv.getAll())
}

const now = () => Date.now()

async function put(...entities: Entity[]) {
  const t = now()
  await kv.set(Object.fromEntries(entities.map((e) => [keyOf(e), { ...e, updatedAt: t }])))
}

async function patch<T extends Entity>(type: T['type'], id: string, changes: Partial<T>) {
  const cur = await kv.get<T>(PREFIX[type] + id)
  if (!cur || cur.deletedAt) return
  await put({ ...cur, ...changes } as T)
}

const lastOrder = (items: { order: number }[]) =>
  items.length ? Math.max(...items.map((i) => i.order)) : undefined

// ---------------------------------------------------------------- settings

export async function updateSettings(changes: Partial<Settings>) {
  const cur = { ...defaultSettings(), ...(await kv.get<Settings>('settings')) }
  // Trocar de página é preferência local: não conta como alteração para a sincronização.
  const localOnly = Object.keys(changes).every((k) => k === 'lastPageId')
  await kv.set({ settings: { ...cur, ...changes, updatedAt: localOnly ? cur.updatedAt : now() } })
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
  await put(page)
  return page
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
) {
  const snap = await loadSnapshot()
  const siblings = Object.values(snap.boards).filter((b) => b.pageId === pageId)
  const t = now()
  const board: Board = {
    id: newId('b'), type: 'board', pageId, title, color, collapsed: false, view,
    order: orderBetween(lastOrder(siblings)), createdAt: t, updatedAt: t, deletedAt: null,
  }
  await put(board)
  return board
}

export const updateBoard = (id: string, changes: Partial<Board>) =>
  patch<Board>('board', id, changes)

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
  const snap = await loadSnapshot()
  const siblings = Object.values(snap.cards).filter((c) => c.boardId === boardId)
  const t = now()
  const card: Card = {
    id: newId('c'), type: 'card', boardId, title: data.title || data.url, url: data.url, note: '',
    order: orderBetween(lastOrder(siblings)), createdAt: t, updatedAt: t, deletedAt: null,
  }
  await put(card)
  return card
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
export async function quickSave(url: string | undefined, title: string | undefined) {
  if (!url || !/^(https?|file|ftp):/i.test(url)) return 'invalid' satisfies QuickSaveResult
  await ensureSeed()
  const snap = await loadSnapshot()
  let boardId = snap.settings.quickSaveBoardId
  if (!boardId || !snap.boards[boardId]) {
    const page =
      Object.values(snap.pages).sort(byOrder)[0] ?? (await createPage('Home'))
    const inbox =
      Object.values(snap.boards).find((b) => b.pageId === page.id && b.title === 'Inbox') ??
      (await createBoard(page.id, 'Inbox', 'blue'))
    boardId = inbox.id
    await updateSettings({ quickSaveBoardId: boardId })
  }
  const dup = Object.values(snap.cards).some((c) => c.boardId === boardId && c.url === url)
  if (dup) return 'duplicate' satisfies QuickSaveResult
  await createCard(boardId, { url, title: title ?? url })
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

/** Substitui todos os dados pelo conteúdo do backup. */
export async function importBackup(file: BackupFile) {
  if (file.app !== 'tabboard' || !Array.isArray(file.pages)) throw new Error('Arquivo inválido')
  const meta = await kv.get<Meta>('meta')
  await kv.clear()
  await kv.set({
    meta: meta ?? { schemaVersion: SCHEMA_VERSION, deviceId: newId('d') },
    settings: { ...defaultSettings(), ...file.settings },
  })
  await put(...file.pages, ...file.boards, ...file.cards)
}
