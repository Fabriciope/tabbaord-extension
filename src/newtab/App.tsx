import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, closestCorners,
  pointerWithin, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useStore, type Store } from './useStore'
import { PageTabs } from './components/PageTabs'
import { BoardView, FreeBoard, SortableBoard } from './components/BoardColumn'
import { CardView } from './components/CardItem'
import { LeftRail, RightRail } from './components/Rails'
import { SearchPalette } from './components/SearchPalette'
import { resolveTheme, useWallpaperImage } from './theme'
import { orderBetween } from '../shared/order'
import { createBoard, loadSnapshot, moveCardToBoardEnd, updateBoard, updateCard, updateSettings } from '../shared/repo'
import type { Board, BoardView as BoardMode, Layout, Wallpaper } from '../shared/types'
import { WIDGET_DEFAULTS, type WidgetKind } from '../shared/widgets'
import { WIDGETS } from './widgets/registry'
import { SearchBar } from './widgets/SearchWidget'
import { moveFocusFromOmnibox } from './focus'

// IDs do dnd-kit: "page:<id>", "board:<id>", "list:<boardId>", "card:<id>"
const kind = (id: unknown) => String(id).split(':')[0]
const rawId = (id: unknown) => String(id).slice(String(id).indexOf(':') + 1)

/** Card arrastado: primeiro testa as abas de página (ponteiro em cima), depois cards/listas. */
const collision: CollisionDetection = (args) => {
  const only = (re: RegExp) => args.droppableContainers.filter((c) => re.test(String(c.id)))
  if (kind(args.active.id) === 'card') {
    const pageHits = pointerWithin({ ...args, droppableContainers: only(/^page:/) })
    if (pageHits.length) return pageHits
    return closestCorners({ ...args, droppableContainers: only(/^(card|list):/) })
  }
  return closestCenter({ ...args, droppableContainers: only(/^board:/) })
}

const BOARD_W = 256 // largura do board (w-64), em px

/** Posição automática para boards ainda sem posição no layout livre (cascata em colunas). */
const autoPos = (i: number) => ({ x: 0.02 + (i % 4) * 0.25, y: 0.02 + Math.floor(i / 4) * 0.34 })

/** No layout "laterais" os boards não se deslocam durante o arraste; a ordem muda no drop. */
const noShift = () => null

export async function newWidget(pageId: string | undefined, kind: WidgetKind) {
  if (!pageId) return
  if (kind === 'search') {
    // Só uma barra de pesquisa por página: se já existir, apenas foca o campo.
    const snap = await loadSnapshot()
    if (Object.values(snap.boards).some((b) => b.pageId === pageId && b.widget === 'search')) {
      document.querySelector<HTMLInputElement>('[data-search-bar] input')?.focus()
      return
    }
  }
  await createBoard(pageId, WIDGET_DEFAULTS[kind].title, WIDGETS[kind].color, 'list', kind)
}

export function newBoardPrompt(pageId: string | undefined, view: BoardMode = 'list') {
  const title = prompt(view === 'icons' ? 'Nome do widget' : 'Nome do board', view === 'icons' ? 'Atalhos' : 'Novo board')?.trim()
  if (title && pageId) void createBoard(pageId, title, 'slate', view)
}

export default function App() {
  const store = useStore()
  const image = useWallpaperImage()
  if (!store || image === undefined) return <div className="h-full bg-black" />
  return <Workspace store={store} image={image} />
}

function Workspace({ store, image }: { store: Store; image: Wallpaper | null }) {
  const { snap, pages, boardsByPage, cardsByBoard } = store
  const { settings } = snap
  const pageId = settings.lastPageId && snap.pages[settings.lastPageId] ? settings.lastPageId : pages[0]?.id
  const pageBoards = useMemo(() => (pageId ? boardsByPage[pageId] ?? [] : []), [pageId, boardsByPage])
  // A pesquisa não é um card: vira uma barra fixa abaixo das abas (uma por página).
  const searchBoard = pageBoards.find((b) => b.widget === 'search')
  const boards = useMemo(() => pageBoards.filter((b) => b.widget !== 'search'), [pageBoards])
  const theme = resolveTheme(settings, image)

  const [searchOpen, setSearchOpen] = useState(false)

  // Ao abrir a Nova Aba com a barra de pesquisa ativa, leva o foco do teclado até ela.
  const wantsSearchFocus = !!searchBoard && settings.focusSearch
  useEffect(() => {
    if (wantsSearchFocus) void moveFocusFromOmnibox()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // A cor de destaque vira variável CSS global (usada também no DragOverlay).
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', theme.accent)
  }, [theme.accent])

  // ------------------------------------------------------------ atalhos de teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && !!e.target.closest('input, textarea, [contenteditable]')
      if (e.key === '/' && !typing) {
        e.preventDefault()
        setSearchOpen(true)
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        void updateSettings({ privacy: !settings.privacy })
      } else if (e.altKey && /^[1-9]$/.test(e.key)) {
        const p = pages[Number(e.key) - 1]
        if (p) void updateSettings({ lastPageId: p.id })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pages, settings.privacy])

  // ------------------------------------------------------------ drag and drop
  // Durante o arraste a UI usa um rascunho local (containers); o storage só é gravado no drop.
  const [activeId, setActiveId] = useState<string | null>(null)
  const [containers, setContainers] = useState<Record<string, string[]> | null>(null)
  const [boardOrder, setBoardOrder] = useState<string[] | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // permite clicar nos links
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const baseContainers = useMemo(
    () => Object.fromEntries(boards.map((b) => [b.id, (cardsByBoard[b.id] ?? []).map((c) => c.id)])),
    [boards, cardsByBoard],
  )
  const view = containers ?? baseContainers
  const orderedBoards = boardOrder ? boardOrder.map((id) => snap.boards[id]).filter(Boolean) : boards

  const findContainer = (dndId: string, map: Record<string, string[]>) => {
    if (kind(dndId) === 'list' || kind(dndId) === 'board') return rawId(dndId)
    const cid = rawId(dndId)
    return Object.keys(map).find((b) => map[b].includes(cid))
  }

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id))
    if (kind(active.id) === 'card') setContainers(baseContainers)
    else setBoardOrder(boards.map((b) => b.id))
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (kind(active.id) !== 'card' || !over || kind(over.id) === 'page') return
    setContainers((prev) => {
      if (!prev) return prev
      const from = findContainer(String(active.id), prev)
      const to = findContainer(String(over.id), prev)
      if (!from || !to || from === to || snap.boards[to]?.widget) return prev
      const cid = rawId(active.id)
      const target = prev[to]
      const overIdx = kind(over.id) === 'card' ? target.indexOf(rawId(over.id)) : target.length
      return {
        ...prev,
        [from]: prev[from].filter((id) => id !== cid),
        [to]: [...target.slice(0, overIdx), cid, ...target.slice(overIdx)],
      }
    })
  }

  const reset = () => {
    setActiveId(null)
    setContainers(null)
    setBoardOrder(null)
  }

  // ------------------------------------------------------------ layout livre
  const canvasRef = useRef<HTMLDivElement>(null)
  // Posição aplicada na hora do drop, até o storage confirmar (evita o board "voltar").
  const [pendingPos, setPendingPos] = useState<Record<string, { x: number; y: number }>>({})
  useEffect(() => setPendingPos({}), [snap.boards])

  const posOf = (b: Board, i: number) => pendingPos[b.id] ?? b.pos ?? autoPos(i)
  // O último board movido (maior updatedAt) fica por cima.
  const zOf = useMemo(() => {
    const rank: Record<string, number> = {}
    ;[...boards].sort((a, b) => a.updatedAt - b.updatedAt).forEach((b, i) => (rank[b.id] = i + 1))
    return rank
  }, [boards])

  /** Troca de layout. Ao entrar no livre, cada board começa onde está agora na tela. */
  const changeLayout = async (next: Layout) => {
    const canvas = canvasRef.current?.getBoundingClientRect()
    if (next === 'free' && canvas) {
      for (const el of document.querySelectorAll<HTMLElement>('[data-board-id]')) {
        const id = el.dataset.boardId!
        if (snap.boards[id]?.pos) continue
        const r = el.getBoundingClientRect()
        await updateBoard(id, {
          pos: { x: (r.left - canvas.left) / canvas.width, y: (r.top - canvas.top) / canvas.height },
        })
      }
    }
    await updateSettings({ layout: next })
  }

  const onDragEnd = async ({ active, over, delta }: DragEndEvent) => {
    try {
      if (kind(active.id) === 'board' && settings.layout === 'free') {
        const canvas = canvasRef.current?.getBoundingClientRect()
        const id = rawId(active.id)
        const b = snap.boards[id]
        if (!canvas || !b) return
        const cur = posOf(b, boards.indexOf(b))
        // Mantém o board inteiro dentro da área visível (usa o tamanho real do elemento).
        const el = document.querySelector<HTMLElement>(`[data-board-id="${id}"]`)
        const w = el?.offsetWidth ?? BOARD_W
        const h = el?.offsetHeight ?? 120
        const pos = {
          x: Math.min(Math.max(cur.x + delta.x / canvas.width, 0), Math.max(0, 1 - w / canvas.width)),
          y: Math.min(Math.max(cur.y + delta.y / canvas.height, 0), Math.max(0, 1 - h / canvas.height)),
        }
        setPendingPos((p) => ({ ...p, [id]: pos }))
        await updateBoard(id, { pos })
        return
      }

      if (!over) return

      if (kind(active.id) === 'board') {
        const ids = boards.map((b) => b.id)
        const from = ids.indexOf(rawId(active.id))
        const to = ids.indexOf(rawId(over.id))
        if (from < 0 || to < 0 || from === to) return
        const next = arrayMove(ids, from, to)
        setBoardOrder(next)
        const i = next.indexOf(rawId(active.id))
        await updateBoard(next[i], {
          order: orderBetween(snap.boards[next[i - 1]]?.order, snap.boards[next[i + 1]]?.order),
        })
        return
      }

      const cardId = rawId(active.id)

      if (kind(over.id) === 'page') {
        const targetPage = rawId(over.id)
        if (targetPage === pageId) return
        const first =
          boardsByPage[targetPage]?.find((b) => !b.widget) ?? (await createBoard(targetPage, 'Inbox', 'blue'))
        await moveCardToBoardEnd(cardId, first.id)
        return
      }

      if (!containers) return
      const boardId = findContainer(String(active.id), containers)
      if (!boardId || snap.boards[boardId]?.widget) return
      let list = containers[boardId]
      if (kind(over.id) === 'card' && list.includes(rawId(over.id))) {
        list = arrayMove(list, list.indexOf(cardId), list.indexOf(rawId(over.id)))
      }
      setContainers({ ...containers, [boardId]: list })
      const i = list.indexOf(cardId)
      const original = snap.cards[cardId]
      const order = orderBetween(snap.cards[list[i - 1]]?.order, snap.cards[list[i + 1]]?.order)
      if (original && (original.boardId !== boardId || original.order !== order)) {
        await updateCard(cardId, { boardId, order })
      }
    } finally {
      reset()
    }
  }

  const activeCard = activeId && kind(activeId) === 'card' ? snap.cards[rawId(activeId)] : null
  const activeBoard = activeId && kind(activeId) === 'board' ? snap.boards[rawId(activeId)] : null

  const renderBoard = (b: Board) => (
    <SortableBoard
      key={b.id}
      board={b}
      cards={(view[b.id] ?? []).map((id) => snap.cards[id]).filter(Boolean)}
      privacy={settings.privacy}
      openInNewTab={settings.openInNewTab}
      isQuickSave={settings.quickSaveBoardId === b.id}
    />
  )

  // Laterais: metade dos boards à esquerda, metade à direita, centro livre.
  const half = Math.ceil(orderedBoards.length / 2)

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={reset}
    >
      <div className="relative flex h-screen flex-col overflow-hidden text-zinc-100">
        {/* Fundo + vinheta para manter o texto legível */}
        <div className="fixed inset-0 -z-10" style={{ background: theme.background }} />
        <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgb(0_0_0/0.55)_100%)]" />

        <header className="relative z-10 flex shrink-0 justify-center px-20 pt-5">
          <PageTabs pages={pages} activeId={pageId ?? ''} />
        </header>
        {searchBoard && (
          <div className="relative z-10 flex shrink-0 justify-center px-20 pt-4">
            <SearchBar board={searchBoard} openInNewTab={settings.openInNewTab} autoFocus={settings.focusSearch} />
          </div>
        )}

        <main className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-20 pt-6 pb-6">
          <SortableContext
            items={orderedBoards.map((b) => `board:${b.id}`)}
            strategy={settings.layout === 'sides' ? noShift : rectSortingStrategy}
          >
            {settings.layout === 'free' ? (
              <div ref={canvasRef} className="relative h-full">
                {orderedBoards.map((b, i) => {
                  const p = posOf(b, i)
                  return (
                    <FreeBoard
                      key={b.id}
                      board={b}
                      x={p.x}
                      y={p.y}
                      z={zOf[b.id] ?? 1}
                      cards={(view[b.id] ?? []).map((id) => snap.cards[id]).filter(Boolean)}
                      privacy={settings.privacy}
                      openInNewTab={settings.openInNewTab}
                      isQuickSave={settings.quickSaveBoardId === b.id}
                    />
                  )
                })}
              </div>
            ) : settings.layout === 'sides' ? (
              <div ref={canvasRef} className="flex items-start justify-between gap-6">
                <div className="flex w-64 flex-col gap-4">{orderedBoards.slice(0, half).map(renderBoard)}</div>
                <div className="flex w-64 flex-col gap-4">{orderedBoards.slice(half).map(renderBoard)}</div>
              </div>
            ) : (
              <div ref={canvasRef} className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] items-start gap-4">
                {orderedBoards.map(renderBoard)}
              </div>
            )}
          </SortableContext>
          {!orderedBoards.length && (
            <p className="mt-24 text-center text-sm text-white/60">
              Página vazia. Use o botão <span style={{ color: 'var(--accent)' }}>+</span> para criar um board.
            </p>
          )}
        </main>

        <LeftRail settings={settings} />
        <RightRail
          settings={settings}
          onSearch={() => setSearchOpen(true)}
          onLayout={(l) => void changeLayout(l)}
          onNewBoard={(view) => newBoardPrompt(pageId, view)}
          onNewWidget={(kind) => void newWidget(pageId, kind)}
        />
        {searchOpen && <SearchPalette store={store} onClose={() => setSearchOpen(false)} />}
      </div>

      <DragOverlay>
        {activeCard && (
          <CardView
            card={activeCard}
            privacy={settings.privacy}
            openInNewTab={false}
            overlay
            compact={snap.boards[activeCard.boardId]?.view === 'icons'}
          />
        )}
        {activeBoard && settings.layout !== 'free' && (
          <div className="w-64">
            <BoardView
              board={activeBoard}
              cards={cardsByBoard[activeBoard.id] ?? []}
              privacy={settings.privacy}
              openInNewTab={false}
              isQuickSave={settings.quickSaveBoardId === activeBoard.id}
              overlay
            />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
