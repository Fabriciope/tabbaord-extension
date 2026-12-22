/** Catálogo e configuração dos widgets especiais (sem cards). Compartilhado por UI e validação. */

export type WidgetKind = 'bitcoin' | 'google'

export const CURRENCIES = ['brl', 'usd', 'eur'] as const
export type Currency = (typeof CURRENCIES)[number]

export const RANGES = ['1', '7', '30'] as const
export type Range = (typeof RANGES)[number]

export interface WidgetConfig {
  currency?: Currency
  range?: Range
  apps?: string[]
}

export interface GoogleApp {
  id: string
  name: string
  url: string
  /** Arquivo do ícone oficial no CDN de marca do Google (ver GOOGLE_ICON_BASE). */
  icon: string
}

/** Ícones oficiais servidos pelo próprio Google (liberado só este caminho de host na CSP img-src). */
export const GOOGLE_ICON_BASE = 'https://www.gstatic.com/images/branding/product/2x/'

/** Apps do Google disponíveis no widget (a ordem aqui é a ordem de exibição). */
export const GOOGLE_APPS: GoogleApp[] = [
  { id: 'search', name: 'Pesquisa', url: 'https://www.google.com/', icon: 'googleg_48dp.png' },
  { id: 'gmail', name: 'Gmail', url: 'https://mail.google.com/', icon: 'gmail_2020q4_48dp.png' },
  { id: 'drive', name: 'Drive', url: 'https://drive.google.com/', icon: 'drive_2020q4_48dp.png' },
  { id: 'docs', name: 'Docs', url: 'https://docs.google.com/document/', icon: 'docs_2020q4_48dp.png' },
  { id: 'sheets', name: 'Planilhas', url: 'https://docs.google.com/spreadsheets/', icon: 'sheets_2020q4_48dp.png' },
  { id: 'slides', name: 'Apresentações', url: 'https://docs.google.com/presentation/', icon: 'slides_2020q4_48dp.png' },
  { id: 'calendar', name: 'Agenda', url: 'https://calendar.google.com/', icon: 'calendar_2020q4_48dp.png' },
  { id: 'meet', name: 'Meet', url: 'https://meet.google.com/', icon: 'meet_2020q4_48dp.png' },
  { id: 'maps', name: 'Maps', url: 'https://maps.google.com/', icon: 'maps_48dp.png' },
  { id: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/', icon: 'youtube_48dp.png' },
  { id: 'photos', name: 'Fotos', url: 'https://photos.google.com/', icon: 'photos_48dp.png' },
  { id: 'translate', name: 'Tradutor', url: 'https://translate.google.com/', icon: 'translate_48dp.png' },
  { id: 'keep', name: 'Keep', url: 'https://keep.google.com/', icon: 'keep_2020q4_48dp.png' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/', icon: 'gemini_48dp.png' },
  { id: 'news', name: 'Notícias', url: 'https://news.google.com/', icon: 'news_48dp.png' },
  { id: 'contacts', name: 'Contatos', url: 'https://contacts.google.com/', icon: 'contacts_2022_48dp.png' },
]

export const DEFAULT_GOOGLE_APPS = ['gmail', 'drive', 'docs', 'sheets', 'slides', 'calendar', 'meet', 'youtube', 'maps']

export const WIDGET_DEFAULTS: Record<WidgetKind, { title: string; config: WidgetConfig }> = {
  bitcoin: { title: 'Bitcoin', config: { currency: 'brl', range: '7' } },
  google: { title: 'Google', config: { apps: DEFAULT_GOOGLE_APPS } },
}

/** Valida a configuração de um widget (vinda de storage, backup ou sync). */
export function sanitizeWidgetConfig(kind: WidgetKind, raw: unknown): WidgetConfig {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = WIDGET_DEFAULTS[kind].config
  if (kind === 'bitcoin') {
    return {
      currency: (CURRENCIES as readonly string[]).includes(r.currency as string) ? (r.currency as Currency) : d.currency,
      range: (RANGES as readonly string[]).includes(r.range as string) ? (r.range as Range) : d.range,
    }
  }
  const known = new Set(GOOGLE_APPS.map((a) => a.id))
  const apps = Array.isArray(r.apps)
    ? [...new Set(r.apps.filter((a): a is string => typeof a === 'string' && known.has(a)))]
    : d.apps
  return { apps }
}
