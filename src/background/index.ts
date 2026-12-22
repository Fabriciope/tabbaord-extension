/**
 * Service worker (MV3).
 * - Ctrl+B (commands "quick-save") ou clique no ícone → salva a aba atual no board de Quick Save.
 *   O atalho/clique concede `activeTab`, então URL e título ficam disponíveis sem a permissão `tabs`.
 * - Feedback pelo badge do ícone (sem permissão de notificações).
 * - Sincronização: envia alterações locais (debounce) e aplica as de outros dispositivos.
 */
import { ensureSeed, quickSave, type QuickSaveResult } from '../shared/repo'
import { kv } from '../shared/storage'
import { isSyncRelevant, syncNow, type RemoteArea } from '../shared/sync'
import type { Board, Meta } from '../shared/types'
import { sanitizeKeyedEntity } from '../shared/validate'

// ------------------------------------------------------------------ pomodoro

const ALARM_PREFIX = 'pomodoro:'

/** Agenda (ou cancela) o alarme de um widget Pomodoro conforme o estado salvo. */
async function syncPomodoroAlarm(key: string, value: unknown) {
  const id = key.slice(2)
  const board = value === undefined ? null : (sanitizeKeyedEntity(key, value) as Board | null)
  const endsAt = board && !board.deletedAt && board.widget === 'pomodoro' ? board.config?.endsAt : null
  if (endsAt && endsAt > Date.now()) {
    await chrome.alarms.create(ALARM_PREFIX + id, { when: endsAt })
  } else {
    await chrome.alarms.clear(ALARM_PREFIX + id)
    if (board?.widget === 'pomodoro' && !endsAt) await clearPomodoroBadge()
  }
}

async function clearPomodoroBadge() {
  if ((await chrome.action.getBadgeText({})) === '!') await chrome.action.setBadgeText({ text: '' })
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith(ALARM_PREFIX)) return
  await chrome.action.setBadgeBackgroundColor({ color: '#f97316' })
  await chrome.action.setBadgeText({ text: '!' })
  await chrome.action.setTitle({ title: 'Pomodoro concluído — abra uma Nova Aba' })
})

/** Ao iniciar o navegador/instalar: reconstrói os alarmes a partir do storage. */
async function rebuildPomodoroAlarms() {
  const all = await kv.getAll()
  for (const [k, v] of Object.entries(all)) if (k.startsWith('b:')) await syncPomodoroAlarm(k, v)
}

// ------------------------------------------------------------------ sync

const remote: RemoteArea = {
  get: () => chrome.storage.sync.get(null),
  set: (items) => chrome.storage.sync.set(items),
  remove: (keys) => chrome.storage.sync.remove(keys),
}

let timer: ReturnType<typeof setTimeout> | undefined
function scheduleSync(ms: number) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(kv, remote), ms)
}

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'local') {
    for (const [k, ch] of Object.entries(changes)) {
      const w = (ch.newValue ?? ch.oldValue) as { widget?: unknown } | undefined
      if (k.startsWith('b:') && w?.widget === 'pomodoro') void syncPomodoroAlarm(k, ch.newValue)
    }
  }
  if (area === 'local' && Object.keys(changes).some(isSyncRelevant)) {
    scheduleSync(3000) // agrupa várias edições seguidas num único envio
  } else if (area === 'sync' && changes.m?.newValue) {
    const me = (await kv.get<Meta>('meta'))?.deviceId
    if ((changes.m.newValue as { by?: string }).by !== me) scheduleSync(300) // veio de outro dispositivo
  }
})

chrome.runtime.onStartup.addListener(() => {
  scheduleSync(1000)
  void rebuildPomodoroAlarms()
})

chrome.runtime.onInstalled.addListener(async () => {
  await ensureSeed()
  scheduleSync(500)
  void rebuildPomodoroAlarms()
})

/** Só aceita mensagens de páginas da própria extensão (a Nova Aba), nunca de outras origens. */
function isTrustedSender(sender: chrome.runtime.MessageSender) {
  return sender.id === chrome.runtime.id && !!sender.url?.startsWith(chrome.runtime.getURL(''))
}

let lastManualSync = 0

chrome.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
  if (!isTrustedSender(sender)) return
  if (!msg || typeof msg !== 'object' || (msg as { type?: unknown }).type !== 'sync-now') return
  // Limita a frequência para não estourar a cota de escrita do Chrome Sync (120/min).
  const t = Date.now()
  if (t - lastManualSync < 2000) {
    void kv.get('syncStatus').then(sendResponse)
    return true
  }
  lastManualSync = t
  void syncNow(kv, remote).then(sendResponse)
  return true // resposta assíncrona
})

// ------------------------------------------------------------------ quick save

const BADGE: Record<QuickSaveResult, { text: string; color: string; title: string }> = {
  saved: { text: '✓', color: '#16a34a', title: 'Salvo no TabBoard' },
  duplicate: { text: '=', color: '#ca8a04', title: 'Já estava salvo' },
  invalid: { text: '×', color: '#dc2626', title: 'Esta página não pode ser salva' },
}

async function handleQuickSave(tab?: chrome.tabs.Tab) {
  const target = tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
  if (!target) return
  const result = await quickSave(target.url, target.title)
  const b = BADGE[result]
  if (target.id === undefined) return
  await chrome.action.setBadgeBackgroundColor({ tabId: target.id, color: b.color })
  await chrome.action.setBadgeText({ tabId: target.id, text: b.text })
  await chrome.action.setTitle({ tabId: target.id, title: b.title })
  setTimeout(() => {
    void chrome.action.setBadgeText({ tabId: target.id, text: '' })
    void chrome.action.setTitle({ tabId: target.id!, title: 'Salvar aba no TabBoard (Ctrl+B)' })
  }, 2000)
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'quick-save') void handleQuickSave(tab)
})

chrome.action.onClicked.addListener((tab) => void handleQuickSave(tab))
