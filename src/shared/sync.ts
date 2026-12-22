/**
 * Sincronização entre dispositivos via chrome.storage.sync (a conta Google do Chrome).
 *
 * - O estado inteiro (entidades + preferências compartilháveis) vira um JSON canônico,
 *   comprimido com gzip, em base64, dividido em blocos de até 8 KB ("c0", "c1"…) + um "m" (meta).
 * - Merge por entidade: vence o maior `updatedAt` ("a última escrita vence").
 *   Exclusões viajam como tombstones (`deletedAt`) e são podadas depois de 30 dias.
 * - Só regrava o remoto se o conteúdo mudou (hash), evitando loops entre dispositivos.
 *
 * Limites do chrome.storage.sync: 100 KB no total e 8 KB por item. Com compressão isso cabe
 * alguns milhares de links. A imagem de fundo personalizada NÃO sincroniza (só o preset).
 */
import type { KV } from './storage'
import type { Entity, Meta, Settings } from './types'
import { defaultSettings } from './repo'
import { LIMITS, isEntityStorageKey, sanitizeKeyedEntity, sanitizeSettings } from './validate'

export interface RemoteArea {
  get(): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
  remove(keys: string[]): Promise<void>
}

export interface SyncStatus {
  state: 'ok' | 'error' | 'quota'
  at: number
  /** Bytes usados no storage.sync (de ~100 KB). */
  bytes: number
  message?: string
}

const SYNCED_SETTINGS = ['quickSaveBoardId', 'privacy', 'openInNewTab', 'wallpaper', 'accent', 'layout', 'focusSearch'] as const
const CHUNK = 8000
const MAX_TOTAL = 100_000
const TOMBSTONE_TTL = 30 * 24 * 3600 * 1000
/** Teto do JSON descomprimido (protege contra "bomba de gzip" no storage.sync). */
const MAX_DECOMPRESSED = 32 * 1024 * 1024

type SyncedSettings = Pick<Settings, (typeof SYNCED_SETTINGS)[number] | 'updatedAt'>

interface Payload {
  v: 1
  settings: SyncedSettings | null
  entities: Record<string, Entity>
}

interface RemoteMeta {
  v: 1
  n: number
  hash: string
  by: string
  at: number
}

export const isEntityKey = isEntityStorageKey
/** Chaves locais cuja alteração deve disparar um envio. */
export const isSyncRelevant = (k: string) => isEntityKey(k) || k === 'settings'

// ------------------------------------------------------------------ codificação

/** JSON com chaves ordenadas: o mesmo conteúdo gera o mesmo texto (e hash) em qualquer dispositivo. */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null'
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`
  const o = v as Record<string, unknown>
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(',')}}`
}

async function sha(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function gzipB64(text: string) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

async function gunzipB64(b64: string) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_DECOMPRESSED) {
      await reader.cancel()
      throw new Error('payload remoto grande demais')
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.byteLength
  }
  return new TextDecoder().decode(out)
}

/** Valida o payload remoto: só entidades com chave/estrutura válidas e preferências saneadas. */
export function sanitizePayload(raw: unknown): Payload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (r.v !== 1 || !r.entities || typeof r.entities !== 'object' || Array.isArray(r.entities)) return null
  const keys = Object.keys(r.entities as object)
  if (keys.length > LIMITS.entities) return null
  const entities: Record<string, Entity> = {}
  for (const k of keys) {
    const e = sanitizeKeyedEntity(k, (r.entities as Record<string, unknown>)[k])
    if (e) entities[k] = e
  }
  let settings: SyncedSettings | null = null
  if (r.settings && typeof r.settings === 'object') {
    const s = sanitizeSettings(r.settings, defaultSettings())
    settings = pickSynced(s)
  }
  return { v: 1, settings, entities }
}

async function readRemote(raw: Record<string, unknown>): Promise<{ meta: RemoteMeta | null; payload: Payload | null }> {
  const meta = (raw.m as RemoteMeta | undefined) ?? null
  if (!meta) return { meta: null, payload: null }
  try {
    let b64 = ''
    for (let i = 0; i < meta.n; i++) {
      const part = raw[`c${i}`]
      if (typeof part !== 'string') throw new Error('bloco ausente')
      b64 += part
    }
    return { meta, payload: sanitizePayload(JSON.parse(await gunzipB64(b64))) }
  } catch {
    return { meta, payload: null } // dados remotos incompletos: serão sobrescritos pelo merge local
  }
}

// ------------------------------------------------------------------ merge

/** Para cada chave, vence a versão com maior updatedAt. Devolve o resultado e o que muda localmente. */
export function mergeEntities(local: Record<string, Entity>, remote: Record<string, Entity>) {
  const merged: Record<string, Entity> = Object.assign(Object.create(null), local)
  const toLocal: Record<string, Entity> = Object.create(null)
  for (const [k, r] of Object.entries(remote)) {
    const l = local[k]
    if (!l || r.updatedAt > l.updatedAt) {
      merged[k] = r
      toLocal[k] = r
    }
  }
  return { merged, toLocal }
}

function pickSynced(s: Settings): SyncedSettings {
  return Object.fromEntries([...SYNCED_SETTINGS, 'updatedAt'].map((k) => [k, s[k as keyof Settings]])) as SyncedSettings
}

// ------------------------------------------------------------------ ciclo de sync

let running: Promise<SyncStatus> | null = null

/** Puxa, mescla e envia. Chamadas concorrentes compartilham a mesma execução. */
export function syncNow(local: KV, remote: RemoteArea): Promise<SyncStatus> {
  running ??= run(local, remote)
    .catch((e): SyncStatus => ({ state: 'error', at: Date.now(), bytes: 0, message: String(e?.message ?? e) }))
    .then(async (status) => {
      await local.set({ syncStatus: status })
      return status
    })
    .finally(() => (running = null))
  return running
}

async function run(local: KV, remote: RemoteArea): Promise<SyncStatus> {
  const now = Date.now()
  const raw = await local.getAll()
  const deviceId = (raw.meta as Meta | undefined)?.deviceId ?? 'unknown'

  const localEntities: Record<string, Entity> = {}
  for (const [k, v] of Object.entries(raw)) {
    const e = isEntityKey(k) ? sanitizeKeyedEntity(k, v) : null
    if (e) localEntities[k] = e
  }
  const localSettings: Settings = sanitizeSettings(raw.settings, defaultSettings())

  const remoteRaw = await remote.get()
  const { meta, payload } = await readRemote(remoteRaw)

  // 1. Entidades
  const { merged, toLocal } = mergeEntities(localEntities, payload?.entities ?? {})

  // 2. Preferências (lastPageId nunca sincroniza: cada dispositivo lembra a sua página)
  let settings = localSettings
  const localWrites: Record<string, unknown> = { ...toLocal }
  if (payload?.settings && payload.settings.updatedAt > localSettings.updatedAt) {
    settings = sanitizeSettings({ ...localSettings, ...payload.settings }, localSettings)
    localWrites.settings = settings
  }

  // 3. Poda de tombstones antigos (local e remoto)
  const pruned: string[] = []
  for (const [k, e] of Object.entries(merged)) {
    if (e.deletedAt && now - e.deletedAt > TOMBSTONE_TTL) {
      delete merged[k]
      delete localWrites[k]
      pruned.push(k)
    }
  }

  if (Object.keys(localWrites).length) await local.set(localWrites)
  if (pruned.length) await local.remove(pruned)

  // 4. Envio (só se mudou)
  const text = stableStringify({ v: 1, settings: pickSynced(settings), entities: merged } satisfies Payload)
  const hash = await sha(text)
  if (meta && hash === meta.hash && payload) {
    return { state: 'ok', at: now, bytes: estimateBytes(remoteRaw) }
  }

  const b64 = await gzipB64(text)
  const n = Math.ceil(b64.length / CHUNK)
  if (b64.length > MAX_TOTAL) {
    return {
      state: 'quota',
      at: now,
      bytes: b64.length,
      message: `Dados comprimidos (${Math.round(b64.length / 1024)} KB) excedem o limite de ~100 KB do Chrome Sync.`,
    }
  }
  const items: Record<string, unknown> = {}
  for (let i = 0; i < n; i++) items[`c${i}`] = b64.slice(i * CHUNK, (i + 1) * CHUNK)
  items.m = { v: 1, n, hash, by: deviceId, at: now } satisfies RemoteMeta
  await remote.set(items)
  const stale = Object.keys(remoteRaw).filter((k) => /^c\d+$/.test(k) && Number(k.slice(1)) >= n)
  if (stale.length) await remote.remove(stale)
  return { state: 'ok', at: now, bytes: estimateBytes(items) }
}

const estimateBytes = (items: Record<string, unknown>) =>
  Object.entries(items).reduce((s, [k, v]) => s + k.length + JSON.stringify(v).length, 0)
