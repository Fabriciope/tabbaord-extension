/**
 * Preço do Bitcoin via API pública da CoinGecko (sem chave, CORS liberado).
 *
 * Segurança e privacidade:
 * - só HTTPS, para um único host fixo (também restrito na CSP: connect-src);
 * - nenhum dado do usuário é enviado (apenas moeda e período, de listas fechadas);
 * - timeout de 10 s, resposta validada (números finitos e positivos, tamanho limitado);
 * - cache local de 5 min compartilhado entre abas, para poucas requisições.
 */
import { useCallback, useEffect, useState } from 'react'
import { kv } from '../../shared/storage'
import { CURRENCIES, RANGES, type Currency, type Range } from '../../shared/widgets'

export interface PricePoint {
  t: number
  p: number
}

interface CacheEntry {
  at: number
  points: PricePoint[]
}

const API = 'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart'
const TTL = 5 * 60 * 1000
const MAX_POINTS = 200
const cacheKey = (c: Currency, r: Range) => `cache:btc:${c}:${r}`

/** Reduz a série mantendo o primeiro e o último ponto. */
function downsample(points: PricePoint[]): PricePoint[] {
  if (points.length <= MAX_POINTS) return points
  const step = (points.length - 1) / (MAX_POINTS - 1)
  return Array.from({ length: MAX_POINTS }, (_, i) => points[Math.round(i * step)])
}

/** Valida a resposta da API: { prices: [[timestamp, preço], …] }. */
export function parsePrices(raw: unknown): PricePoint[] {
  const prices = (raw as { prices?: unknown } | null)?.prices
  if (!Array.isArray(prices) || prices.length < 2 || prices.length > 10_000) throw new Error('resposta inválida')
  const points: PricePoint[] = []
  for (const row of prices) {
    if (!Array.isArray(row)) continue
    const [t, p] = row
    if (typeof t === 'number' && typeof p === 'number' && Number.isFinite(t) && Number.isFinite(p) && p > 0 && t > 0)
      points.push({ t, p })
  }
  if (points.length < 2) throw new Error('resposta sem dados')
  points.sort((a, b) => a.t - b.t)
  return downsample(points)
}

const inflight = new Map<string, Promise<PricePoint[]>>()

async function fetchPrices(currency: Currency, range: Range): Promise<PricePoint[]> {
  if (!CURRENCIES.includes(currency) || !RANGES.includes(range)) throw new Error('parâmetros inválidos')
  const key = cacheKey(currency, range)
  const pending = inflight.get(key)
  if (pending) return pending
  const job = (async () => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    try {
      const url = `${API}?vs_currency=${currency}&days=${range}`
      const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
      if (res.status === 429) throw new Error('limite de requisições atingido, tente em instantes')
      if (!res.ok) throw new Error(`serviço indisponível (${res.status})`)
      const points = parsePrices(await res.json())
      await kv.set({ [key]: { at: Date.now(), points } satisfies CacheEntry })
      return points
    } finally {
      clearTimeout(timer)
      inflight.delete(key)
    }
  })()
  inflight.set(key, job)
  return job
}

function readCache(raw: unknown): CacheEntry | null {
  const c = raw as Partial<CacheEntry> | undefined
  if (!c || typeof c.at !== 'number' || !Array.isArray(c.points)) return null
  try {
    return { at: c.at, points: parsePrices({ prices: c.points.map((x) => [x?.t, x?.p]) }) }
  } catch {
    return null
  }
}

export type BtcState =
  | { status: 'loading' }
  | { status: 'ready'; points: PricePoint[]; at: number; stale?: string }
  | { status: 'error'; message: string }

/** Dados do gráfico: usa o cache se recente, senão busca; atualiza a cada 5 min com a aba visível. */
export function useBitcoin(currency: Currency, range: Range) {
  const [state, setState] = useState<BtcState>({ status: 'loading' })

  const load = useCallback(
    async (force = false) => {
      const cached = readCache(await kv.get(cacheKey(currency, range)))
      if (cached) setState({ status: 'ready', points: cached.points, at: cached.at })
      if (!force && cached && Date.now() - cached.at < TTL) return
      try {
        const points = await fetchPrices(currency, range)
        setState({ status: 'ready', points, at: Date.now() })
      } catch (e) {
        const message = e instanceof Error && e.name !== 'AbortError' ? e.message : 'sem resposta do serviço'
        setState(cached ? { status: 'ready', points: cached.points, at: cached.at, stale: message } : { status: 'error', message })
      }
    },
    [currency, range],
  )

  useEffect(() => {
    setState({ status: 'loading' })
    void load()
    const id = setInterval(() => document.visibilityState === 'visible' && void load(), TTL)
    const onVisible = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  return { state, refresh: () => load(true) }
}
