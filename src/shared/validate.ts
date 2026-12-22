/**
 * Validação e saneamento nas fronteiras de confiança.
 *
 * Tudo que entra por fora do código da própria extensão passa por aqui antes de ser gravado ou
 * renderizado: o que o usuário digita ou solta, títulos de páginas (Quick Save), favoritos importados,
 * arquivos de backup, dados vindos do chrome.storage.sync e dados antigos já salvos localmente.
 *
 * Regras: só esquemas de URL navegáveis e inofensivos, IDs e chaves com formato fixo, textos sem
 * caracteres de controle e com tamanho limitado, números finitos e dentro de faixas, enums fechados.
 */
import type { Board, BoardColor, Card, Entity, Layout, Page, Settings } from './types'
import { BOARD_COLORS } from './types'
import { isWidgetKind, sanitizeWidgetConfig } from './widgets'

export const LIMITS = {
  title: 500,
  url: 4096,
  note: 2000,
  /** Máximo de entidades aceitas num backup ou payload de sync. */
  entities: 50_000,
  /** Imagem de fundo (data URL), em caracteres. */
  wallpaper: 16 * 1024 * 1024,
} as const

/** Esquemas que podem virar links. Exclui javascript:, data:, vbscript:, blob:, chrome: etc. */
export const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'ftp:', 'file:'])

const ID_RE = /^[a-z]_[A-Za-z0-9_-]{1,64}$/
const ENTITY_KEY_RE = /^([pbc]):([a-z]_[A-Za-z0-9_-]{1,64})$/
const HEX_RE = /^#[0-9a-f]{6}$/i
const PRESET_RE = /^[a-z]{1,24}$/
// Caracteres de controle C0/C1, separadores de linha/parágrafo e marcas bidi (spoofing de texto).
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g

export const isId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v)
export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX_RE.test(v)

/** Devolve a URL normalizada se for segura para usar como link; senão, null. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (!s || s.length > LIMITS.url) return null
  let u: URL
  try {
    u = new URL(s)
  } catch {
    return null
  }
  if (!SAFE_URL_PROTOCOLS.has(u.protocol)) return null
  if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.hostname) return null
  // Credenciais embutidas (https://user:senha@host) não devem ser guardadas nem exibidas.
  if (u.username || u.password) return null
  return u.href.length > LIMITS.url ? null : u.href
}

/** Texto exibível: remove caracteres de controle, apara e limita o tamanho. */
export function cleanText(raw: unknown, max: number = LIMITS.title): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(CONTROL_RE, '').trim().slice(0, max)
}

const finite = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const timestamp = (v: unknown) => clamp(Math.round(finite(v, 0)), 0, 8.64e15)

/** Valida uma entidade (página, board ou card). Devolve uma cópia limpa ou null se inaceitável. */
export function sanitizeEntity(raw: unknown, expectedType?: Entity['type']): Entity | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!isId(r.id)) return null
  const type = r.type
  if (type !== 'page' && type !== 'board' && type !== 'card') return null
  if (expectedType && type !== expectedType) return null
  if (r.id[0] !== type[0]) return null // p_… / b_… / c_…

  const deletedAt = r.deletedAt === null || r.deletedAt === undefined ? null : timestamp(r.deletedAt)
  const base = {
    id: r.id,
    order: clamp(finite(r.order, 0), -1e15, 1e15),
    createdAt: timestamp(r.createdAt),
    updatedAt: timestamp(r.updatedAt),
    deletedAt,
  }

  if (type === 'page') {
    return { ...base, type, title: cleanText(r.title) || 'Página' } satisfies Page
  }

  if (type === 'board') {
    if (!isId(r.pageId)) return null
    const board: Board = {
      ...base,
      type,
      pageId: r.pageId,
      title: cleanText(r.title) || 'Board',
      color: (BOARD_COLORS as readonly string[]).includes(r.color as string) ? (r.color as BoardColor) : 'slate',
      collapsed: r.collapsed === true,
      view: r.view === 'icons' ? 'icons' : 'list',
    }
    const pos = r.pos as Record<string, unknown> | undefined
    if (pos && typeof pos === 'object') {
      board.pos = { x: clamp(finite(pos.x, 0), 0, 1), y: clamp(finite(pos.y, 0), 0, 1) }
    }
    const size = r.size as Record<string, unknown> | undefined
    if (size && typeof size === 'object') {
      board.size = { w: clamp(Math.round(finite(size.w, 256)), 200, 900), h: clamp(Math.round(finite(size.h, 200)), 96, 4000) }
    }
    if (isWidgetKind(r.widget)) {
      board.widget = r.widget
      board.config = sanitizeWidgetConfig(board.widget, r.config)
    }
    return board
  }

  if (!isId(r.boardId)) return null
  // Exclusões (tombstones) não precisam de URL válida: só propagam o deletedAt.
  const url = safeUrl(r.url)
  if (!url && deletedAt === null) return null
  return {
    ...base,
    type,
    boardId: r.boardId,
    url: url ?? 'about:blank',
    title: cleanText(r.title) || (url ? new URL(url).hostname : ''),
    note: cleanText(r.note, LIMITS.note),
  } satisfies Card
}

/** Valida a chave de storage de uma entidade e confere que bate com o conteúdo. */
export function sanitizeKeyedEntity(key: string, raw: unknown): Entity | null {
  const m = ENTITY_KEY_RE.exec(key)
  if (!m) return null
  const type = ({ p: 'page', b: 'board', c: 'card' } as const)[m[1] as 'p' | 'b' | 'c']
  const e = sanitizeEntity(raw, type)
  return e && e.id === m[2] ? e : null
}

export const isEntityStorageKey = (k: string) => ENTITY_KEY_RE.test(k)

const LAYOUTS: Layout[] = ['grid', 'sides', 'free']

/** Valida preferências. Campos inválidos voltam ao valor de `base`. */
export function sanitizeSettings(raw: unknown, base: Settings): Settings {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  return {
    lastPageId: r.lastPageId === null ? null : isId(r.lastPageId) ? r.lastPageId : base.lastPageId,
    quickSaveBoardId:
      r.quickSaveBoardId === null ? null : isId(r.quickSaveBoardId) ? r.quickSaveBoardId : base.quickSaveBoardId,
    privacy: typeof r.privacy === 'boolean' ? r.privacy : base.privacy,
    openInNewTab: typeof r.openInNewTab === 'boolean' ? r.openInNewTab : base.openInNewTab,
    wallpaper: typeof r.wallpaper === 'string' && PRESET_RE.test(r.wallpaper) ? r.wallpaper : base.wallpaper,
    accent: r.accent === null ? null : isHexColor(r.accent) ? r.accent.toLowerCase() : base.accent,
    layout: LAYOUTS.includes(r.layout as Layout) ? (r.layout as Layout) : base.layout,
    focusSearch: typeof r.focusSearch === 'boolean' ? r.focusSearch : base.focusSearch,
    updatedAt: r.updatedAt === undefined ? base.updatedAt : timestamp(r.updatedAt),
  }
}

/** Data URL de imagem rasterizada, sem caracteres que escapem de `url("…")` no CSS. */
export function isSafeImageDataUrl(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    v.length <= LIMITS.wallpaper &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)
  )
}
