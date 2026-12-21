import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Card } from '../../shared/types'
import { deleteCard, updateCard } from '../../shared/repo'
import { faviconUrl, hostname, normalizeUrl } from '../favicon'
import { safeUrl } from '../../shared/validate'

export function Favicon({ url, privacy, size = 'sm' }: { url: string; privacy?: boolean; size?: 'sm' | 'lg' }) {
  const src = faviconUrl(url, size === 'lg' ? 64 : 32)
  const blur = privacy ? 'blur-sm' : ''
  const dim = size === 'lg' ? 'size-6' : 'size-4'
  if (src) return <img src={src} alt="" draggable={false} className={`${dim} shrink-0 ${blur}`} />
  return (
    <span
      className={`grid ${dim} shrink-0 place-items-center rounded bg-white/15 font-bold uppercase text-white/90 ${
        size === 'lg' ? 'text-xs' : 'text-[10px]'
      } ${blur}`}
    >
      {hostname(url).charAt(0)}
    </span>
  )
}

interface Props {
  card: Card
  privacy: boolean
  openInNewTab: boolean
  overlay?: boolean
  /** Modo widget: só a logo do site. */
  compact?: boolean
}

function EditForm({ card, onDone, floating }: { card: Card; onDone: () => void; floating?: DOMRect }) {
  const [title, setTitle] = useState(card.title)
  const [url, setUrl] = useState(card.url)
  const save = () => {
    const u = normalizeUrl(url)
    if (!u) return
    void updateCard(card.id, { title: title.trim() || hostname(u), url: u })
    onDone()
  }
  const form = (
    <form
      className={floating ? 'glass-strong fixed z-50 w-60 space-y-1 rounded-lg p-2' : 'space-y-1 rounded-md bg-black/40 p-2'}
      style={
        floating
          ? { top: floating.bottom + 6, left: Math.min(floating.left, window.innerWidth - 250) }
          : undefined
      }
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
      onKeyDown={(e) => e.key === 'Escape' && onDone()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Título"
        className="w-full rounded bg-white/10 px-2 py-1 text-[13px] text-white outline-none"
      />
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="URL"
        className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white/60 outline-none"
      />
      <div className="flex justify-between gap-1 text-xs">
        {floating ? (
          <button type="button" onClick={() => void deleteCard(card.id)} className="px-1 py-1 text-red-300 hover:text-red-200">
            Excluir
          </button>
        ) : (
          <span />
        )}
        <span className="flex gap-1">
          <button type="button" onClick={onDone} className="px-2 py-1 text-white/60">
            Cancelar
          </button>
          <button className="rounded px-2 py-1 text-white" style={{ background: 'var(--accent)' }}>
            Salvar
          </button>
        </span>
      </div>
    </form>
  )
  if (!floating) return form
  // Portal no <body>: os boards usam backdrop-filter, que prenderia o popover dentro deles.
  return createPortal(
    <>
      <div className="fixed inset-0 z-40" onPointerDown={onDone} />
      {form}
    </>,
    document.body,
  )
}

/** Tile do widget: só a logo; nome no tooltip; botão direito edita. */
function IconTile({ card, privacy, openInNewTab, overlay }: Props) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  return (
    <div>
      <a
        href={safeUrl(card.url) ?? undefined}
        draggable={false}
        target={openInNewTab ? '_blank' : undefined}
        rel="noopener noreferrer"
        title={privacy ? undefined : `${card.title}\n${card.url}\n(botão direito para editar)`}
        onContextMenu={(e) => {
          e.preventDefault()
          setAnchor(e.currentTarget.getBoundingClientRect())
        }}
        className={`group grid aspect-square w-full place-items-center rounded-xl transition hover:scale-105 hover:bg-white/10 ${
          overlay ? 'glass-strong size-11' : ''
        }`}
        style={overlay ? { outline: '1.5px solid var(--accent)' } : undefined}
      >
        <Favicon url={card.url} privacy={privacy} size="lg" />
      </a>
      {anchor && <EditForm card={card} onDone={() => setAnchor(null)} floating={anchor} />}
    </div>
  )
}

export function CardView(props: Props) {
  const { card, privacy, openInNewTab, overlay } = props
  const [editing, setEditing] = useState(false)

  if (props.compact) return <IconTile {...props} />
  if (editing) return <EditForm card={card} onDone={() => setEditing(false)} />

  return (
    <div
      className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-white/90 hover:bg-white/10 ${
        overlay ? 'glass-strong' : ''
      }`}
      style={overlay ? { outline: '1.5px solid var(--accent)' } : undefined}
      title={privacy ? undefined : card.url}
    >
      <Favicon url={card.url} privacy={privacy} />
      <a
        href={safeUrl(card.url) ?? undefined}
        draggable={false}
        target={openInNewTab ? '_blank' : undefined}
        rel="noopener noreferrer"
        className={`min-w-0 flex-1 truncate ${privacy ? 'blur-sm select-none' : ''}`}
      >
        {card.title}
      </a>
      <span className="hidden gap-1 group-hover:flex">
        <button
          aria-label="Editar"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setEditing(true)}
          className="text-white/40 hover:text-white"
        >
          ✎
        </button>
        <button
          aria-label="Excluir"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => void deleteCard(card.id)}
          className="text-white/40 hover:text-red-400"
        >
          ✕
        </button>
      </span>
    </div>
  )
}

export function SortableCard(props: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `card:${props.card.id}`,
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'opacity-30' : ''}
      {...attributes}
      {...listeners}
    >
      <CardView {...props} />
    </div>
  )
}
