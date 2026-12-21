/**
 * Importação dos favoritos do Chrome.
 * Cada pasta com links diretos vira um board (título = caminho "Pai / Filho"),
 * tudo numa nova página. A permissão `bookmarks` é opcional e pedida só aqui.
 */
import { kv } from './storage'
import { newId } from './ids'
import { keyOf, loadSnapshot } from './repo'
import { BOARD_COLORS, type Board, type Card, type Entity, type Page } from './types'
import { LIMITS, cleanText, safeUrl, sanitizeEntity } from './validate'

export async function requestBookmarksPermission(): Promise<boolean> {
  if (!chrome.permissions) return false
  // Precisa ser chamado a partir de um gesto do usuário (clique).
  return chrome.permissions.request({ permissions: ['bookmarks'] })
}

export async function importChromeBookmarks(): Promise<{ boards: number; cards: number }> {
  const granted = await requestBookmarksPermission()
  if (!granted) throw new Error('Permissão de favoritos negada')

  const tree = await chrome.bookmarks.getTree()
  const snap = await loadSnapshot()
  const t = Date.now()
  const maxPageOrder = Math.max(0, ...Object.values(snap.pages).map((p) => p.order))

  const page: Page = {
    id: newId('p'), type: 'page', title: 'Favoritos importados',
    order: maxPageOrder + 1000, createdAt: t, updatedAt: t, deletedAt: null,
  }
  const entities: Entity[] = [page]
  let boardCount = 0
  let cardCount = 0

  const walk = (node: chrome.bookmarks.BookmarkTreeNode, path: string[]) => {
    const children = node.children ?? []
    const links = children.filter((c) => safeUrl(c.url))
    if (links.length) {
      const board: Board = {
        id: newId('b'), type: 'board', pageId: page.id,
        title: cleanText(path.join(' / ')) || 'Sem pasta',
        color: BOARD_COLORS[boardCount % BOARD_COLORS.length],
        collapsed: false, order: (boardCount + 1) * 1000,
        createdAt: t, updatedAt: t, deletedAt: null,
      }
      entities.push(board)
      boardCount++
      links.forEach((l, i) => {
        const card: Card = {
          id: newId('c'), type: 'card', boardId: board.id,
          title: cleanText(l.title) || safeUrl(l.url)!, url: safeUrl(l.url)!, note: '',
          order: (i + 1) * 1000, createdAt: t, updatedAt: t, deletedAt: null,
        }
        entities.push(card)
        cardCount++
      })
    }
    for (const c of children) if (!c.url) walk(c, [...path, c.title])
  }
  // A raiz não tem título; seus filhos são "Barra de favoritos", "Outros favoritos" etc.
  for (const root of tree) for (const top of root.children ?? []) walk(top, [top.title])

  if (!cardCount) return { boards: 0, cards: 0 }
  if (entities.length > LIMITS.entities) throw new Error('Favoritos demais para importar de uma vez')
  const clean = entities.map((e) => sanitizeEntity(e, e.type)).filter((e): e is Entity => !!e)
  await kv.set(Object.fromEntries(clean.map((e) => [keyOf(e), e])))
  return { boards: boardCount, cards: cardCount }
}
