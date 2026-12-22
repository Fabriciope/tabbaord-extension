import { useEffect, useRef, useState } from 'react'
import { SortableContext, rectSortingStrategy, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { LayoutGrid, List, Plus } from 'lucide-react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { BOARD_COLORS, type Board, type Card } from '../../shared/types'
import { createCard, deleteBoard, updateBoard, updateSettings } from '../../shared/repo'
import { hostname, normalizeUrl } from '../favicon'
import { CardView, SortableCard } from './CardItem'
import { BitcoinWidget } from '../widgets/BitcoinWidget'
import { GoogleWidget } from '../widgets/GoogleWidget'

const DOT: Record<Board['color'], string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-400',
  green: 'bg-emerald-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  violet: 'bg-violet-400',
}

interface Props {
  board: Board
  cards: Card[]
  privacy: boolean
  openInNewTab: boolean
  isQuickSave: boolean
  overlay?: boolean
}

export function BoardView({ board, cards, privacy, openInNewTab, isQuickSave, overlay, dragHandle, fill }: Props & {
  dragHandle?: React.HTMLAttributes<HTMLElement>
  /** Altura fixa (redimensionado): o board ocupa o contêiner e a lista rola por dentro. */
  fill?: boolean
}) {
  const [renaming, setRenaming] = useState(false)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [dropHover, setDropHover] = useState(false)
  const widget = board.widget
  // Widgets especiais não recebem cards (nem por drag-and-drop interno, nem por links soltos).
  const { setNodeRef } = useDroppable({ id: `list:${board.id}`, disabled: overlay || !!widget })
  const icons = board.view === 'icons'

  const addUrl = (raw: string, title?: string) => {
    const url = normalizeUrl(raw)
    if (url) void createCard(board.id, { url, title: title || hostname(url) })
  }

  const cycleColor = () => {
    const i = BOARD_COLORS.indexOf(board.color)
    void updateBoard(board.id, { color: BOARD_COLORS[(i + 1) % BOARD_COLORS.length] })
  }

  return (
    <section
      className={`glass flex flex-col rounded-2xl ${fill ? 'h-full' : ''} ${overlay ? 'rotate-1 scale-[1.02]' : ''}`}
      style={dropHover || overlay ? { outline: '1.5px solid var(--accent)' } : undefined}
      // Arrastar um link da barra de endereços ou de outra página direto para o board.
      onDragOver={(e) => {
        if (!widget && e.dataTransfer.types.includes('text/uri-list')) {
          e.preventDefault()
          setDropHover(true)
        }
      }}
      onDragLeave={() => setDropHover(false)}
      onDrop={(e) => {
        setDropHover(false)
        if (widget) return
        const url = e.dataTransfer.getData('text/uri-list').split('\n').find((l) => l && !l.startsWith('#'))
        if (url) {
          e.preventDefault()
          addUrl(url)
        }
      }}
    >
      <header className="group flex items-center gap-2 px-3 pt-3 pb-1" {...dragHandle}>
        <button
          aria-label="Mudar cor"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={cycleColor}
          className={`size-2.5 shrink-0 rounded-full ${DOT[board.color]}`}
        />
        {renaming ? (
          <input
            autoFocus
            defaultValue={board.title}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={(e) => {
              setRenaming(false)
              const t = e.target.value.trim()
              if (t && t !== board.title) void updateBoard(board.id, { title: t })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') setRenaming(false)
            }}
            className="min-w-0 flex-1 rounded bg-white/10 px-1 text-[13px] font-semibold text-white outline-none"
          />
        ) : (
          <h2
            onDoubleClick={() => setRenaming(true)}
            className="min-w-0 flex-1 cursor-grab truncate text-[13px] font-semibold text-white"
            title="Duplo clique para renomear"
          >
            {board.title}
          </h2>
        )}
        {!widget && <span className="text-[11px] text-white/40">{cards.length}</span>}
        <span className="hidden items-center gap-1.5 text-xs group-hover:flex" onPointerDown={(e) => e.stopPropagation()}>
          {!widget && (
            <>
              <button
                title={isQuickSave ? 'Destino do Ctrl+B' : 'Usar como destino do Ctrl+B'}
                onClick={() => void updateSettings({ quickSaveBoardId: board.id })}
                className={isQuickSave ? 'text-amber-400' : 'text-white/40 hover:text-amber-300'}
              >
                ★
              </button>
              <button
                title={icons ? 'Mostrar como lista' : 'Mostrar só as logos (widget)'}
                onClick={() => void updateBoard(board.id, { view: icons ? 'list' : 'icons' })}
                className="text-white/40 hover:text-white"
              >
                {icons ? <List className="size-3.5" /> : <LayoutGrid className="size-3.5" />}
              </button>
            </>
          )}
          <button
            title={board.collapsed ? 'Expandir' : 'Recolher'}
            onClick={() => void updateBoard(board.id, { collapsed: !board.collapsed })}
            className="text-white/40 hover:text-white"
          >
            {board.collapsed ? '▸' : '▾'}
          </button>
          <button
            title="Excluir board"
            onClick={() => {
              if (confirm(widget ? `Excluir o widget "${board.title}"?` : `Excluir o board "${board.title}" e seus ${cards.length} links?`))
                void deleteBoard(board.id)
            }}
            className="text-white/40 hover:text-red-400"
          >
            ✕
          </button>
        </span>
        {isQuickSave && <span className="text-xs text-amber-400 group-hover:hidden">★</span>}
      </header>

      {!board.collapsed && widget === 'bitcoin' && <BitcoinWidget board={board} privacy={privacy} fill={fill} />}
      {!board.collapsed && widget === 'google' && <GoogleWidget board={board} openInNewTab={openInNewTab} fill={fill} />}
      {!board.collapsed && !widget && (
        <div
          ref={setNodeRef}
          className={`${
            icons
              ? 'grid min-h-12 auto-rows-max content-start grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1 px-2 pb-2'
              : 'flex min-h-10 flex-col gap-0.5 px-1.5 pb-1.5'
          } ${fill ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : ''}`}
        >
          {overlay ? (
            cards.map((c) => <CardView key={c.id} card={c} privacy={privacy} openInNewTab={openInNewTab} compact={icons} />)
          ) : (
            <SortableContext
              items={cards.map((c) => `card:${c.id}`)}
              strategy={icons ? rectSortingStrategy : verticalListSortingStrategy}
            >
              {cards.map((c) => (
                <SortableCard key={c.id} card={c} privacy={privacy} openInNewTab={openInNewTab} compact={icons} />
              ))}
            </SortableContext>
          )}
          {icons && !adding && (
            <button
              aria-label="Adicionar site"
              title="Adicionar site"
              onClick={() => setAdding(true)}
              className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-white/15 text-white/40 hover:border-white/40 hover:text-white/80"
            >
              <Plus className="size-4" />
            </button>
          )}
          {adding ? (
            <form
              className={icons ? 'col-span-full' : undefined}
              onSubmit={(e) => {
                e.preventDefault()
                addUrl(draft)
                setDraft('')
              }}
            >
              <input
                autoFocus
                value={draft}
                placeholder="Cole uma URL e pressione Enter"
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => !draft && setAdding(false)}
                onKeyDown={(e) => e.key === 'Escape' && setAdding(false)}
                className="w-full rounded-md bg-white/10 px-2 py-1.5 text-[13px] text-white outline-none placeholder:text-white/40"
              />
            </form>
          ) : (
            !icons && (
              <button
                onClick={() => setAdding(true)}
                className="rounded-md px-2 py-1 text-left text-[11px] text-white/40 hover:bg-white/10 hover:text-white/80"
              >
                + Adicionar link
              </button>
            )
          )}
        </div>
      )}
    </section>
  )
}

export function SortableBoard(props: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `board:${props.board.id}`,
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'opacity-30' : ''}
      data-board-id={props.board.id}
    >
      {/* Só o cabeçalho arrasta o board; os cards têm o próprio sortable. */}
      <BoardView {...props} dragHandle={{ ...attributes, ...listeners }} />
    </div>
  )
}

/** Layout livre: o board fica em posição absoluta, é arrastado pelo cabeçalho e redimensionado pelo canto. */
export function FreeBoard(props: Props & { x: number; y: number; z: number }) {
  const { x, y, z, ...rest } = props
  const { board } = props
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `board:${board.id}` })
  const elRef = useRef<HTMLDivElement | null>(null)
  // Tamanho durante o arraste da alça (aplicado na hora; gravado ao soltar).
  const [live, setLive] = useState<{ w: number; h: number } | null>(null)
  const liveRef = useRef(live)
  liveRef.current = live
  useEffect(() => setLive(null), [board.size?.w, board.size?.h])

  const size = live ?? board.size

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const r = elRef.current!.getBoundingClientRect()
    const canvas = elRef.current!.parentElement!.getBoundingClientRect()
    const sx = e.clientX
    const sy = e.clientY
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))
    const move = (ev: PointerEvent) =>
      setLive({
        w: clamp(r.width + ev.clientX - sx, 200, Math.min(900, canvas.right - r.left)),
        h: clamp(r.height + ev.clientY - sy, 96, canvas.bottom - r.top),
      })
    const up = () => {
      window.removeEventListener('pointermove', move)
      const final = liveRef.current
      if (final) void updateBoard(board.id, { size: { w: Math.round(final.w), h: Math.round(final.h) } })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
  }

  return (
    <div
      ref={(el) => {
        setNodeRef(el)
        elRef.current = el
      }}
      data-board-id={board.id}
      className={`group/free absolute ${size ? '' : 'w-64'} ${isDragging ? 'cursor-grabbing drop-shadow-2xl' : ''}`}
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: size?.w,
        height: size?.h,
        zIndex: isDragging || live ? 40 : z,
        transform: CSS.Translate.toString(transform),
      }}
    >
      <BoardView {...rest} fill={!!size} dragHandle={{ ...attributes, ...listeners }} />
      {/* Alça de redimensionar (duplo clique volta ao tamanho automático) */}
      <div
        role="separator"
        aria-label="Redimensionar"
        title="Arraste para redimensionar · duplo clique para tamanho automático"
        onPointerDown={startResize}
        onDoubleClick={() => void updateBoard(board.id, { size: undefined })}
        className="absolute right-0.5 bottom-0.5 size-4 cursor-nwse-resize opacity-0 transition group-hover/free:opacity-100"
      >
        <svg viewBox="0 0 16 16" className="size-4 text-white/50">
          <path d="M14 6 6 14M14 10l-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  )
}
