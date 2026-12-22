/**
 * Busca de dados públicos para widgets, com as mesmas garantias do widget do Bitcoin:
 * HTTPS para hosts fixos (também restritos na CSP), sem cookies e sem referrer, timeout,
 * resposta validada por um parser, cache local compartilhado entre abas e deduplicação.
 */
import { useCallback, useEffect, useState } from 'react'
import { kv } from '../../shared/storage'

const ALLOWED_HOSTS = new Set(['api.open-meteo.com', 'geocoding-api.open-meteo.com', 'economia.awesomeapi.com.br'])

/** GET JSON com timeout e allowlist de host. */
export async function fetchJson(url: string, timeoutMs = 10_000): Promise<unknown> {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !ALLOWED_HOSTS.has(u.hostname)) throw new Error('destino não permitido')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(u, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' })
    if (res.status === 429) throw new Error('limite de requisições atingido')
    if (!res.ok) throw new Error(`serviço indisponível (${res.status})`)
    return await res.json()
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('sem resposta do serviço')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

interface CacheEntry<T> {
  at: number
  data: T
}

const inflight = new Map<string, Promise<unknown>>()

export type RemoteState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; data: T; at: number; stale?: string }
  | { status: 'error'; message: string }

/**
 * Hook genérico: lê o cache (`cache:<key>`), busca se expirado e revalida com a aba visível.
 * `parse` valida tanto a resposta da rede quanto o que está no cache.
 */
export function useRemote<T>(key: string | null, ttl: number, load: () => Promise<unknown>, parse: (raw: unknown) => T) {
  const [state, setState] = useState<RemoteState<T>>({ status: key ? 'loading' : 'idle' })
  const storageKey = key ? `cache:${key}` : null

  const run = useCallback(
    async (force = false) => {
      if (!storageKey) return
      let cached: CacheEntry<T> | null = null
      try {
        const raw = (await kv.get(storageKey)) as CacheEntry<unknown> | undefined
        if (raw && typeof raw.at === 'number') cached = { at: raw.at, data: parse(raw.data) }
      } catch {
        cached = null
      }
      if (cached) setState({ status: 'ready', data: cached.data, at: cached.at })
      if (!force && cached && Date.now() - cached.at < ttl) return
      try {
        let job = inflight.get(storageKey) as Promise<T> | undefined
        if (!job) {
          job = load()
            .then(parse)
            .then(async (data) => {
              await kv.set({ [storageKey]: { at: Date.now(), data } })
              return data
            })
            .finally(() => inflight.delete(storageKey))
          inflight.set(storageKey, job)
        }
        const data = await job
        setState({ status: 'ready', data, at: Date.now() })
      } catch (e) {
        const message = e instanceof Error ? e.message : 'erro desconhecido'
        setState(cached ? { status: 'ready', data: cached.data, at: cached.at, stale: message } : { status: 'error', message })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey, ttl],
  )

  useEffect(() => {
    if (!storageKey) {
      setState({ status: 'idle' })
      return
    }
    setState({ status: 'loading' })
    void run()
    const id = setInterval(() => document.visibilityState === 'visible' && void run(), ttl)
    const onVisible = () => document.visibilityState === 'visible' && void run()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run, storageKey, ttl])

  return { state, refresh: () => run(true) }
}

export const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`
}
