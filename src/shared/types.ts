import type { WidgetConfig, WidgetKind } from './widgets'

export type EntityType = 'page' | 'board' | 'card'

interface Base {
  id: string
  type: EntityType
  order: number
  createdAt: number
  updatedAt: number
  /** Tombstone: excluído logicamente (necessário para propagar exclusões na sync). */
  deletedAt: number | null
}

export interface Page extends Base {
  type: 'page'
  title: string
}

export const BOARD_COLORS = ['slate', 'blue', 'green', 'amber', 'rose', 'violet'] as const
export type BoardColor = (typeof BOARD_COLORS)[number]

export interface Board extends Base {
  type: 'board'
  pageId: string
  title: string
  color: BoardColor
  collapsed: boolean
  /** 'list' = título + ícone; 'icons' = widget só com as logos (opcional: dados antigos = 'list'). */
  view?: BoardView
  /** Posição no layout livre, em fração da área (0–1). Ausente = posicionamento automático. */
  pos?: { x: number; y: number }
  /** Tamanho no layout livre, em px. Ausente = largura padrão e altura automática. */
  size?: { w: number; h: number }
  /** Widget especial (sem cards): gráfico do Bitcoin, apps do Google… Ausente = board de links. */
  widget?: WidgetKind
  config?: WidgetConfig
}

export type BoardView = 'list' | 'icons'

export interface Card extends Base {
  type: 'card'
  boardId: string
  title: string
  url: string
  note: string
}

export type Entity = Page | Board | Card

export interface Settings {
  lastPageId: string | null
  quickSaveBoardId: string | null
  privacy: boolean
  openInNewTab: boolean
  /** id de um preset de fundo ou 'custom' (imagem enviada, guardada na chave "wallpaper"). */
  wallpaper: string
  /** Cor de destaque (#rrggbb). null = extraída automaticamente do fundo. */
  accent: string | null
  /** 'sides' deixa o centro livre para o papel de parede. */
  layout: Layout
  /** Ao abrir a Nova Aba, levar o foco do teclado à barra de pesquisa da página (se existir). */
  focusSearch: boolean
  updatedAt: number
}

/** Imagem de fundo enviada pelo usuário (chave separada para não regravar settings). */
export interface Wallpaper {
  dataUrl: string
  accent: string
}

/** sides = laterais, grid = grade, free = livre (arrastar para qualquer lugar). */
export type Layout = 'grid' | 'sides' | 'free'

export interface Meta {
  schemaVersion: number
  deviceId: string
}

export interface Snapshot {
  pages: Record<string, Page>
  boards: Record<string, Board>
  cards: Record<string, Card>
  settings: Settings
}

/** Formato do arquivo de backup (exportar/importar). */
export interface BackupFile {
  app: 'tabboard'
  schemaVersion: number
  exportedAt: number
  settings: Settings
  pages: Page[]
  boards: Board[]
  cards: Card[]
}
