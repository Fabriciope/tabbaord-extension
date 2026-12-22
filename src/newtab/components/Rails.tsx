import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Move, List, Cloud, CloudAlert, RefreshCw, Check, Columns2, Download, EyeOff, Eye, FolderInput, Image, Keyboard, LayoutGrid, Plus, Search,
  Settings2, Upload, X,
} from 'lucide-react'
import type { BoardView, Layout, Settings } from '../../shared/types'
import type { WidgetKind } from '../../shared/widgets'
import { WIDGETS } from '../widgets/registry'
import { exportBackup, importBackup, updateSettings } from '../../shared/repo'
import { importChromeBookmarks } from '../../shared/bookmarks'
import { isExtension, kv } from '../../shared/storage'
import { PRESETS, loadImageFile } from '../theme'
import type { SyncStatus } from '../../shared/sync'
import { REPO_URL } from '../../shared/links'

/** Símbolo do GitHub (Octicons "mark-github"). */
function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

function useSyncStatus() {
  const [st, setSt] = useState<SyncStatus | null>(null)
  useEffect(() => {
    void kv.get<SyncStatus>('syncStatus').then((v) => setSt(v ?? null))
    return kv.subscribe((ch) => {
      if ('syncStatus' in ch) setSt((ch.syncStatus as SyncStatus | undefined) ?? null)
    })
  }, [])
  return st
}

const ago = (t: number) => {
  const s = Math.round((Date.now() - t) / 1000)
  return s < 60 ? 'agora' : s < 3600 ? `há ${Math.round(s / 60)} min` : `há ${Math.round(s / 3600)} h`
}

function syncLabel(st: SyncStatus | null) {
  if (!isExtension) return 'Sincronização disponível só na extensão instalada.'
  if (!st) return 'Ainda não sincronizado.'
  if (st.state === 'ok') return `Sincronizado ${ago(st.at)} · ${Math.round(st.bytes / 1024)} de 100 KB`
  return st.message ?? 'Erro ao sincronizar.'
}

const ACCENTS = ['#e11d2e', '#f97316', '#f5a524', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#e4e4e7']

function RailButton(props: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      className="rail-btn"
      style={props.active ? { color: 'var(--accent)' } : undefined}
    >
      {props.children}
    </button>
  )
}

function Panel({ title, onClose, className, children }: { title: string; onClose: () => void; className: string; children: ReactNode }) {
  return (
    <div className={`glass-strong fixed z-20 w-80 rounded-2xl p-3 ${className}`}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-white/60">{title}</h3>
        <button aria-label="Fechar" onClick={onClose} className="text-white/50 hover:text-white">
          <X className="size-4" />
        </button>
      </div>
      {children}
    </div>
  )
}

/** Direita: busca, privacidade, layout, aparência e o botão de destaque para novo board. */
const LAYOUTS: { id: Layout; label: string; Icon: typeof Columns2 }[] = [
  { id: 'sides', label: 'Laterais', Icon: Columns2 },
  { id: 'grid', label: 'Grade', Icon: LayoutGrid },
  { id: 'free', label: 'Livre (arraste para qualquer lugar)', Icon: Move },
]

export function RightRail({
  settings,
  onSearch,
  onNewBoard,
  onLayout,
  onNewWidget,
}: {
  settings: Settings
  onSearch: () => void
  onNewBoard: (view: BoardView) => void
  onLayout: (layout: Layout) => void
  onNewWidget: (kind: WidgetKind) => void
}) {
  const layoutIdx = Math.max(0, LAYOUTS.findIndex((l) => l.id === settings.layout))
  const curLayout = LAYOUTS[layoutIdx]
  const nextLayout = LAYOUTS[(layoutIdx + 1) % LAYOUTS.length]
  const [panel, setPanel] = useState(false)
  const [newMenu, setNewMenu] = useState(false)
  const [status, setStatus] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <aside className="fixed top-1/2 right-4 z-10 flex -translate-y-1/2 flex-col gap-2">
        <RailButton label="Buscar  (/)" onClick={onSearch}>
          <Search className="size-4" />
        </RailButton>
        <RailButton
          label="Modo privacidade (Alt+P)"
          active={settings.privacy}
          onClick={() => void updateSettings({ privacy: !settings.privacy })}
        >
          {settings.privacy ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </RailButton>
        <RailButton
          label={`Layout: ${curLayout.label} — clique para ${nextLayout.label.split(' (')[0].toLowerCase()}`}
          active={settings.layout === 'free'}
          onClick={() => onLayout(nextLayout.id)}
        >
          <curLayout.Icon className="size-4" />
        </RailButton>
        <RailButton label="Papel de parede e cor" active={panel} onClick={() => setPanel((p) => !p)}>
          <Image className="size-4" />
        </RailButton>
      </aside>

      {newMenu && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setNewMenu(false)} />
          <div className="glass-strong fixed right-4 bottom-17 z-20 w-80 rounded-xl p-2">
            <p className="px-2 pt-1 pb-1 text-[11px] font-semibold tracking-wider text-white/45 uppercase">Boards</p>
            {(
              [
                ['list', List, 'Board de links', 'Lista com título e ícone'],
                ['icons', LayoutGrid, 'Widget de ícones', 'Só as logos, como na barra de favoritos'],
              ] as const
            ).map(([view, Icon, label, hint]) => (
              <button
                key={view}
                onClick={() => {
                  setNewMenu(false)
                  onNewBoard(view)
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-white/10"
              >
                <Icon className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>
                  <span className="block text-sm text-white">{label}</span>
                  <span className="block text-[11px] text-white/50">{hint}</span>
                </span>
              </button>
            ))}
            <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-white/45 uppercase">Widgets</p>
            <div className="grid grid-cols-3 gap-1">
              {(Object.entries(WIDGETS) as [WidgetKind, (typeof WIDGETS)[WidgetKind]][]).map(([kind, w]) => (
                <button
                  key={kind}
                  title={w.hint}
                  onClick={() => {
                    setNewMenu(false)
                    onNewWidget(kind)
                  }}
                  className="flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-center hover:bg-white/10"
                >
                  <w.Icon className="size-5" style={{ color: 'var(--accent)' }} />
                  <span className="text-[11px] leading-tight text-white/85">{w.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <button
        aria-label="Novo board ou widget"
        title="Novo board ou widget"
        onClick={() => setNewMenu((m) => !m)}
        className="fixed right-4 bottom-5 z-10 grid size-10 place-items-center rounded-full text-white shadow-lg transition hover:scale-105"
        style={{ background: 'var(--accent)', boxShadow: '0 0 24px color-mix(in srgb, var(--accent) 60%, transparent)' }}
      >
        <Plus className="size-5" />
      </button>

      {panel && (
        <Panel title="Aparência" onClose={() => setPanel(false)} className="top-1/2 right-16 -translate-y-1/2">
          <div className="grid grid-cols-4 gap-2">
            {Object.entries(PRESETS).map(([id, p]) => (
              <button
                key={id}
                onClick={() => void updateSettings({ wallpaper: id })}
                className="group relative h-12 overflow-hidden rounded-lg border border-white/10"
                style={{ background: p.css }}
                title={p.name}
              >
                <span className="absolute inset-x-0 bottom-0 bg-black/40 py-0.5 text-[10px] text-white/80">{p.name}</span>
                {settings.wallpaper === id && <Check className="absolute top-1 right-1 size-3.5 text-white" />}
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 py-1.5 text-xs text-white/80 hover:bg-white/15"
              style={settings.wallpaper === 'custom' ? { outline: '1px solid var(--accent)' } : undefined}
            >
              <Upload className="size-3.5" /> Usar minha imagem
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setStatus('Processando imagem…')
                await kv.set({ wallpaper: await loadImageFile(f) })
                await updateSettings({ wallpaper: 'custom', accent: null })
                setStatus('')
              } catch {
                setStatus('Não foi possível ler essa imagem.')
              }
            }}
          />
          {status && <p className="mt-1 text-[11px] text-white/60">{status}</p>}

          <h4 className="mt-3 mb-1.5 text-[11px] text-white/50">Cor de destaque</h4>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => void updateSettings({ accent: null })}
              className={`rounded-full px-2 py-0.5 text-[11px] ${settings.accent === null ? 'bg-white/20 text-white' : 'bg-white/5 text-white/60'}`}
            >
              Auto
            </button>
            {ACCENTS.map((c) => (
              <button
                key={c}
                aria-label={c}
                onClick={() => void updateSettings({ accent: c })}
                className={`size-5 rounded-full border ${settings.accent === c ? 'border-white' : 'border-transparent'}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </Panel>
      )}
    </>
  )
}

/** Esquerda (rodapé): importação, backup e preferências. */
export function LeftRail({ settings }: { settings: Settings }) {
  const [panel, setPanel] = useState(false)
  const [status, setStatus] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const run = async (fn: () => Promise<string>) => {
    try {
      setStatus(await fn())
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e))
    }
  }

  const doExport = () =>
    run(async () => {
      const data = await exportBackup()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `tabboard-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(a.href)
      return 'Backup exportado.'
    })

  const row = 'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm text-white/85 hover:bg-white/10 disabled:opacity-40'

  const sync = useSyncStatus()
  const [syncing, setSyncing] = useState(false)
  const syncNow = async () => {
    if (!isExtension) return
    setSyncing(true)
    try {
      await chrome.runtime.sendMessage({ type: 'sync-now' })
    } finally {
      setSyncing(false)
    }
  }
  const syncBad = sync && sync.state !== 'ok'

  return (
    <>
      <aside className="fixed bottom-5 left-4 z-10 flex flex-col gap-2">
        <RailButton
          label="Importar favoritos do Chrome"
          onClick={() =>
            isExtension
              ? void run(async () => {
                  const r = await importChromeBookmarks()
                  setPanel(true)
                  return r.cards ? `Importados ${r.cards} links em ${r.boards} boards.` : 'Nenhum favorito encontrado.'
                })
              : (setStatus('Disponível só na extensão instalada.'), setPanel(true))
          }
        >
          <FolderInput className="size-4" />
        </RailButton>
        <RailButton label="Exportar backup" onClick={() => void doExport()}>
          <Download className="size-4" />
        </RailButton>
        <RailButton label={`Sincronizar agora — ${syncLabel(sync)}`} onClick={() => void syncNow()}>
          {syncing ? (
            <RefreshCw className="size-4 animate-spin" />
          ) : syncBad ? (
            <CloudAlert className="size-4 text-amber-400" />
          ) : (
            <Cloud className="size-4" />
          )}
        </RailButton>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Código-fonte no GitHub"
          title="Código-fonte no GitHub"
          className="rail-btn"
        >
          <GitHubMark className="size-4" />
        </a>
        <RailButton label="Preferências" active={panel} onClick={() => setPanel((p) => !p)}>
          <Settings2 className="size-4" />
        </RailButton>
      </aside>

      {panel && (
        <Panel title="Preferências" onClose={() => setPanel(false)} className="bottom-5 left-16">
          <div className="mb-1 rounded-lg bg-white/5 p-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm text-white/85">
                <Cloud className="size-4" /> Sincronização
              </span>
              <button
                disabled={!isExtension || syncing}
                onClick={() => void syncNow()}
                className="rounded px-2 py-0.5 text-[11px] text-white disabled:opacity-40"
                style={{ background: 'var(--accent)' }}
              >
                {syncing ? 'Sincronizando…' : 'Sincronizar agora'}
              </button>
            </div>
            <p className={`mt-1 text-[11px] ${syncBad ? 'text-amber-300' : 'text-white/50'}`}>{syncLabel(sync)}</p>
            <p className="mt-1 text-[10px] leading-snug text-white/35">
              Usa a conta Google do Chrome (ative “Extensões” na sincronização do Chrome). A imagem de fundo própria não é
              sincronizada.
            </p>
          </div>
          <label className={`${row} cursor-pointer justify-between`}>
            Abrir links em nova aba
            <input
              type="checkbox"
              checked={settings.openInNewTab}
              onChange={(e) => void updateSettings({ openInNewTab: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }}
            />
          </label>
          <label className={`${row} cursor-pointer justify-between`}>
            <span>
              Focar a pesquisa ao abrir
              <span className="block text-[10px] leading-snug text-white/40">
                Com a barra de pesquisa ativa, o cursor vai para ela em vez da barra de endereço (que passa a mostrar a URL da extensão).
              </span>
            </span>
            <input
              type="checkbox"
              checked={settings.focusSearch}
              onChange={(e) => void updateSettings({ focusSearch: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }}
            />
          </label>
          <button className={row} onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> Restaurar backup…
          </button>
          {isExtension && (
            <button className={row} onClick={() => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })}>
              <Keyboard className="size-4" /> Alterar atalho do Ctrl+B
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f || !confirm('Restaurar substitui TODOS os dados atuais. Continuar?')) return
              void run(async () => {
                if (f.size > 50 * 1024 * 1024) throw new Error('Arquivo grande demais')
                await importBackup(JSON.parse(await f.text()) as unknown)
                return 'Backup restaurado.'
              })
            }}
          />
          {status && <p className="px-2 pt-1 text-xs text-white/60">{status}</p>}
        </Panel>
      )}
    </>
  )
}
