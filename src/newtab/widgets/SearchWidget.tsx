import { useState } from 'react'
import { Search, X } from 'lucide-react'
import type { Board } from '../../shared/types'
import type { WidgetProps } from './registry'
import { SEARCH_ENGINES, sanitizeWidgetConfig, type SearchEngine } from '../../shared/widgets'
import { deleteBoard, updateWidgetConfig } from '../../shared/repo'
import { isExtension } from '../../shared/storage'
import { SettingRow, SettingsButton, selectCls } from './Settings'

/**
 * Barra de pesquisa fixa, centralizada abaixo das abas de página (não é um card arrastável).
 * "Buscador padrão do Chrome" usa a API chrome.search, que respeita o buscador escolhido pelo
 * usuário (prática recomendada pela Chrome Web Store). Os demais montam a URL de busca.
 */
export function SearchBar({ board, openInNewTab, autoFocus }: { board: Board; openInNewTab: boolean; autoFocus?: boolean }) {
  const cfg = sanitizeWidgetConfig('search', board.config)
  const engine = cfg.engine ?? 'default'
  const [q, setQ] = useState('')

  const submit = () => {
    const text = q.trim().slice(0, 2000)
    if (!text) return
    if (engine === 'default' && isExtension && chrome.search?.query) {
      void chrome.search.query({ text, disposition: openInNewTab ? 'NEW_TAB' : 'CURRENT_TAB' })
    } else {
      const base = SEARCH_ENGINES[engine === 'default' ? 'google' : engine].url!
      const url = base + encodeURIComponent(text)
      if (openInNewTab) window.open(url, '_blank', 'noopener')
      else location.href = url
    }
    setQ('')
  }

  return (
    <form
      role="search"
      data-search-bar
      className="glass group flex h-12 w-full max-w-xl items-center gap-3 rounded-xl px-4 transition focus-within:bg-white/10"
      style={{ outlineColor: 'var(--accent)' }}
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <Search className="size-4 shrink-0 text-white/55" />
      <input
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && (setQ(''), e.currentTarget.blur())}
        placeholder={engine === 'default' ? 'Pesquisar na web' : `Pesquisar no ${SEARCH_ENGINES[engine].name}`}
        aria-label="Pesquisar na web"
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-white outline-none placeholder:text-white/45"
      />
      <SettingsButton label="Escolher buscador">
        {() => (
          <SettingRow label="Buscador">
            <select className={selectCls} value={engine} onChange={(e) => void updateWidgetConfig(board.id, { engine: e.target.value as SearchEngine })}>
              {Object.entries(SEARCH_ENGINES).map(([id, s]) => (
                <option key={id} value={id} className="bg-zinc-900">
                  {s.name}
                </option>
              ))}
            </select>
          </SettingRow>
        )}
      </SettingsButton>
      <button
        type="button"
        aria-label="Remover barra de pesquisa"
        title="Remover barra de pesquisa"
        onClick={() => void deleteBoard(board.id)}
        className="hidden text-white/30 group-hover:block hover:text-white"
      >
        <X className="size-3.5" />
      </button>
    </form>
  )
}

/** Fallback caso o widget seja renderizado como card (não deve acontecer: o App o exibe como barra). */
export function SearchWidget({ board, openInNewTab }: WidgetProps) {
  return (
    <div className="px-2 pb-2">
      <SearchBar board={board} openInNewTab={openInNewTab} />
    </div>
  )
}
