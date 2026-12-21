/**
 * Adaptador de armazenamento chave-valor.
 * - Na extensão: chrome.storage.local (compartilhado entre service worker e Nova Aba,
 *   com onChanged para atualização ao vivo entre abas).
 * - Em `npm run dev` (fora da extensão): fallback em localStorage, para prototipar a UI.
 */
export type Changes = Record<string, unknown | undefined> // undefined = chave removida

export interface KV {
  getAll(): Promise<Record<string, unknown>>
  get<T>(key: string): Promise<T | undefined>
  set(items: Record<string, unknown>): Promise<void>
  remove(keys: string[]): Promise<void>
  clear(): Promise<void>
  subscribe(cb: (changes: Changes) => void): () => void
}

const hasChromeStorage = typeof chrome !== 'undefined' && !!chrome.storage?.local

const chromeKV: KV = {
  getAll: () => chrome.storage.local.get(null),
  async get<T>(key: string) {
    const r = await chrome.storage.local.get(key)
    return r[key] as T | undefined
  },
  set: (items) => chrome.storage.local.set(items),
  remove: (keys) => chrome.storage.local.remove(keys),
  clear: () => chrome.storage.local.clear(),
  subscribe(cb) {
    const fn = (ch: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return
      const out: Changes = {}
      for (const [k, v] of Object.entries(ch)) out[k] = v.newValue
      cb(out)
    }
    chrome.storage.onChanged.addListener(fn)
    return () => chrome.storage.onChanged.removeListener(fn)
  },
}

const PREFIX = 'tabboard:'
/** JSON.parse tolerante: um valor corrompido vira `undefined` em vez de derrubar a página. */
const parse = (raw: string | null): unknown => {
  if (raw === null) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}
const localListeners = new Set<(c: Changes) => void>()
const emit = (c: Changes) => localListeners.forEach((l) => l(c))

const localKV: KV = {
  async getAll() {
    const out: Record<string, unknown> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!
      if (k.startsWith(PREFIX)) out[k.slice(PREFIX.length)] = parse(localStorage.getItem(k))
    }
    return out
  },
  async get<T>(key: string) {
    return parse(localStorage.getItem(PREFIX + key)) as T | undefined
  },
  async set(items) {
    for (const [k, v] of Object.entries(items)) localStorage.setItem(PREFIX + k, JSON.stringify(v))
    emit(items)
  },
  async remove(keys) {
    keys.forEach((k) => localStorage.removeItem(PREFIX + k))
    emit(Object.fromEntries(keys.map((k) => [k, undefined])))
  },
  async clear() {
    const all = await localKV.getAll()
    await localKV.remove(Object.keys(all))
  },
  subscribe(cb) {
    localListeners.add(cb)
    const onStorage = (e: StorageEvent) => {
      if (e.key?.startsWith(PREFIX))
        cb({ [e.key.slice(PREFIX.length)]: parse(e.newValue) })
    }
    window.addEventListener('storage', onStorage)
    return () => {
      localListeners.delete(cb)
      window.removeEventListener('storage', onStorage)
    }
  },
}

export const kv: KV = hasChromeStorage ? chromeKV : localKV
export const isExtension = hasChromeStorage
