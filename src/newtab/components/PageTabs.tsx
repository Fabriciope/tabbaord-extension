import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import type { Page } from '../../shared/types'
import { createPage, deletePage, updatePage, updateSettings } from '../../shared/repo'

function PageTab({ page, active, canDelete, index }: { page: Page; active: boolean; canDelete: boolean; index: number }) {
  const [renaming, setRenaming] = useState(false)
  // Alvo de drop: soltar um card aqui o move para esta página.
  const { setNodeRef, isOver } = useDroppable({ id: `page:${page.id}` })

  return (
    <div
      ref={setNodeRef}
      className={`group flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium whitespace-nowrap transition ${
        active ? 'text-white shadow' : 'text-white/65 hover:bg-white/10 hover:text-white'
      }`}
      style={{
        ...(active ? { background: 'var(--accent)', boxShadow: '0 0 16px color-mix(in srgb, var(--accent) 55%, transparent)' } : {}),
        ...(isOver ? { outline: '2px solid var(--accent)', outlineOffset: 2 } : {}),
      }}
      title={index < 9 ? `Alt+${index + 1}` : undefined}
    >
      {renaming ? (
        <input
          autoFocus
          defaultValue={page.title}
          onBlur={(e) => {
            setRenaming(false)
            const t = e.target.value.trim()
            if (t && t !== page.title) void updatePage(page.id, { title: t })
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setRenaming(false)
          }}
          className="w-28 rounded bg-black/30 px-1 outline-none"
        />
      ) : (
        <button
          onClick={() => void updateSettings({ lastPageId: page.id })}
          onDoubleClick={() => setRenaming(true)}
        >
          {page.title}
        </button>
      )}
      {canDelete && (
        <button
          aria-label="Excluir página"
          onClick={() => {
            if (confirm(`Excluir a página "${page.title}" com todos os boards?`)) void deletePage(page.id)
          }}
          className="hidden text-[10px] text-white/60 hover:text-white group-hover:inline"
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function PageTabs({ pages, activeId }: { pages: Page[]; activeId: string }) {
  return (
    <nav className="glass flex max-w-full min-w-0 items-center gap-1.5 overflow-x-auto rounded-xl p-1.5">
      {pages.map((p, i) => (
        <PageTab key={p.id} page={p} index={i} active={p.id === activeId} canDelete={pages.length > 1} />
      ))}
      <button
        aria-label="Nova página"
        onClick={async () => {
          const title = prompt('Nome da nova página', 'Nova página')?.trim()
          if (!title) return
          const page = await createPage(title)
          await updateSettings({ lastPageId: page.id })
        }}
        className="rounded-lg px-3 py-2 text-[13px] text-white/60 hover:bg-white/10 hover:text-white"
      >
        +
      </button>
    </nav>
  )
}
