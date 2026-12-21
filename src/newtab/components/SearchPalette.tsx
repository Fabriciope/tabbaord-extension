import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { Store } from '../useStore'
import { Favicon } from './CardItem'
import { hostname } from '../favicon'
import { safeUrl } from '../../shared/validate'

/** Busca em overlay (abre com "/"). Enter abre o primeiro resultado; setas navegam. */
export function SearchPalette({ store, onClose }: { store: Store; onClose: () => void }) {
  const { snap } = store
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)

  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return Object.values(snap.cards)
      .filter((c) => c.title.toLowerCase().includes(t) || c.url.toLowerCase().includes(t))
      .slice(0, 50)
  }, [q, snap.cards])

  useEffect(() => setSel(0), [q])

  const open = (raw: string, newTab: boolean) => {
    const url = safeUrl(raw)
    if (!url) return
    if (newTab || snap.settings.openInNewTab) {
      window.open(url, '_blank', 'noopener')
      onClose()
    } else location.href = url
  }

  return (
    <div className="fixed inset-0 z-30 flex justify-center bg-black/40 pt-[14vh]" onMouseDown={onClose}>
      <div className="glass-strong h-fit w-full max-w-xl overflow-hidden rounded-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <Search className="size-4 text-white/50" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose()
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              if (e.key === 'Enter' && results[sel]) open(results[sel].url, e.ctrlKey || e.metaKey)
            }}
            placeholder="Buscar links em todas as páginas…"
            className="h-12 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/40"
          />
          <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/50">Esc</kbd>
        </div>
        {q && (
          <ul className="max-h-[50vh] overflow-y-auto p-1.5">
            {!results.length && <li className="px-3 py-6 text-center text-sm text-white/50">Nada encontrado.</li>}
            {results.map((c, i) => {
              const board = snap.boards[c.boardId]
              const page = board && snap.pages[board.pageId]
              return (
                <li key={c.id}>
                  <a
                    href={safeUrl(c.url) ?? undefined}
                    target={snap.settings.openInNewTab ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    onClick={() => snap.settings.openInNewTab && onClose()}
                    onMouseEnter={() => setSel(i)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 ${i === sel ? 'bg-white/10' : ''}`}
                  >
                    <Favicon url={c.url} privacy={snap.settings.privacy} />
                    <span className={`min-w-0 flex-1 truncate text-sm ${snap.settings.privacy ? 'blur-sm' : ''}`}>
                      {c.title}
                      <span className="ml-2 text-xs text-white/40">{hostname(c.url)}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-white/40">
                      {page?.title} / {board?.title}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
