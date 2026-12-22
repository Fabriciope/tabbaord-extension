/** Catálogo e configuração dos widgets especiais (sem cards). Compartilhado por UI e validação. */

export const WIDGET_KINDS = ['bitcoin', 'google', 'clock', 'weather', 'fx', 'calendar', 'notes', 'pomodoro', 'search'] as const
export type WidgetKind = (typeof WIDGET_KINDS)[number]
export const isWidgetKind = (v: unknown): v is WidgetKind => (WIDGET_KINDS as readonly unknown[]).includes(v)

export const CURRENCIES = ['brl', 'usd', 'eur'] as const
export type Currency = (typeof CURRENCIES)[number]

export const RANGES = ['1', '7', '30'] as const
export type Range = (typeof RANGES)[number]

/** Moedas cotadas em reais no widget de cotações (AwesomeAPI). */
export const FX_CODES = ['USD', 'EUR', 'GBP', 'ARS', 'CAD', 'CHF', 'JPY', 'CNY', 'AUD'] as const
export type FxCode = (typeof FX_CODES)[number]

export const SEARCH_ENGINES = {
  default: { name: 'Buscador padrão do Chrome', url: null },
  google: { name: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=' },
} as const
export type SearchEngine = keyof typeof SEARCH_ENGINES

/** Fusos para o segundo relógio (qualquer fuso IANA válido também é aceito na validação). */
export const CLOCK_ZONES: { tz: string; label: string }[] = [
  { tz: 'America/Sao_Paulo', label: 'São Paulo' },
  { tz: 'America/Manaus', label: 'Manaus' },
  { tz: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires' },
  { tz: 'America/New_York', label: 'Nova York' },
  { tz: 'America/Los_Angeles', label: 'Los Angeles' },
  { tz: 'America/Mexico_City', label: 'Cidade do México' },
  { tz: 'Europe/Lisbon', label: 'Lisboa' },
  { tz: 'Europe/London', label: 'Londres' },
  { tz: 'Europe/Paris', label: 'Paris' },
  { tz: 'Europe/Berlin', label: 'Berlim' },
  { tz: 'Asia/Dubai', label: 'Dubai' },
  { tz: 'Asia/Kolkata', label: 'Índia' },
  { tz: 'Asia/Shanghai', label: 'Xangai' },
  { tz: 'Asia/Tokyo', label: 'Tóquio' },
  { tz: 'Australia/Sydney', label: 'Sydney' },
  { tz: 'UTC', label: 'UTC' },
]

export const NOTES_MAX = 5000

export interface WidgetConfig {
  // bitcoin
  currency?: Currency
  range?: Range
  // google
  apps?: string[]
  // clock
  hour12?: boolean
  seconds?: boolean
  tz2?: string | null
  // weather
  city?: string
  lat?: number
  lon?: number
  unit?: 'c' | 'f'
  // fx
  codes?: FxCode[]
  // calendar
  weekStart?: 0 | 1
  // notes
  text?: string
  // pomodoro
  focusMin?: number
  breakMin?: number
  mode?: 'focus' | 'break'
  /** Timestamp de término quando rodando; null quando parado/pausado. */
  endsAt?: number | null
  /** Segundos restantes quando pausado; null quando zerado. */
  remaining?: number | null
  // search
  engine?: SearchEngine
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
  clock: { title: 'Relógio', config: { hour12: false, seconds: false, tz2: null } },
  weather: { title: 'Clima', config: { unit: 'c' } },
  fx: { title: 'Cotações', config: { codes: ['USD', 'EUR', 'GBP'] } },
  calendar: { title: 'Calendário', config: { weekStart: 0 } },
  notes: { title: 'Notas', config: { text: '' } },
  pomodoro: { title: 'Pomodoro', config: { focusMin: 25, breakMin: 5, mode: 'focus', endsAt: null, remaining: null } },
  search: { title: 'Pesquisa', config: { engine: 'default' } },
}

// eslint-disable-next-line no-control-regex
const CONTROL_EXCEPT_NEWLINE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g

export function isValidTimeZone(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 64 || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(v)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: v })
    return true
  } catch {
    return false
  }
}

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined

/** Valida a configuração de um widget (vinda de storage, backup ou sync). */
export function sanitizeWidgetConfig(kind: WidgetKind, raw: unknown): WidgetConfig {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = WIDGET_DEFAULTS[kind].config
  switch (kind) {
    case 'bitcoin':
      return {
        currency: (CURRENCIES as readonly string[]).includes(r.currency as string) ? (r.currency as Currency) : d.currency,
        range: (RANGES as readonly string[]).includes(r.range as string) ? (r.range as Range) : d.range,
      }
    case 'google': {
      const known = new Set(GOOGLE_APPS.map((a) => a.id))
      const apps = Array.isArray(r.apps)
        ? [...new Set(r.apps.filter((a): a is string => typeof a === 'string' && known.has(a)))]
        : d.apps
      return { apps }
    }
    case 'clock':
      return {
        hour12: r.hour12 === true,
        seconds: r.seconds === true,
        tz2: isValidTimeZone(r.tz2) ? r.tz2 : null,
      }
    case 'weather': {
      const lat = num(r.lat, -90, 90)
      const lon = num(r.lon, -180, 180)
      const city = typeof r.city === 'string' ? r.city.replace(CONTROL_EXCEPT_NEWLINE, '').replace(/\n/g, ' ').trim().slice(0, 120) : ''
      return {
        unit: r.unit === 'f' ? 'f' : 'c',
        ...(lat !== undefined && lon !== undefined && city ? { lat, lon, city } : {}),
      }
    }
    case 'fx': {
      const codes = Array.isArray(r.codes)
        ? [...new Set(r.codes.filter((c): c is FxCode => (FX_CODES as readonly unknown[]).includes(c)))]
        : d.codes
      return { codes }
    }
    case 'calendar':
      return { weekStart: r.weekStart === 1 ? 1 : 0 }
    case 'notes':
      return {
        text: typeof r.text === 'string' ? r.text.replace(CONTROL_EXCEPT_NEWLINE, '').slice(0, NOTES_MAX) : '',
      }
    case 'pomodoro': {
      const endsAt = num(r.endsAt, 0, 8.64e15)
      const remaining = num(r.remaining, 0, 6 * 3600)
      return {
        focusMin: Math.round(num(r.focusMin, 1, 180) ?? 25),
        breakMin: Math.round(num(r.breakMin, 1, 60) ?? 5),
        mode: r.mode === 'break' ? 'break' : 'focus',
        endsAt: endsAt ?? null,
        remaining: endsAt === undefined && remaining !== undefined ? remaining : null,
      }
    }
    case 'search':
      return { engine: Object.hasOwn(SEARCH_ENGINES, r.engine as string) ? (r.engine as SearchEngine) : 'default' }
  }
}
