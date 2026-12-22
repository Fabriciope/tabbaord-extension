import { useEffect, useMemo, useState } from 'react'
import { kv } from '../shared/storage'
import { applyChange, ensureSeed, loadSnapshot } from '../shared/repo'
import { byOrder } from '../shared/order'
import type { Board, Card, Snapshot } from '../shared/types'

/**
 * Estado reativo da Nova Aba. Lê o storage uma vez e depois aplica cada alteração
 * recebida por onChanged — inclusive as feitas pelo Ctrl+B no service worker ou em outra aba.
 */
export function useStore() {
  const [snap, setSnap] = useState<Snapshot | null>(null)

  useEffect(() => {
    let current: Snapshot | null = null
    const pending: [string, unknown][] = []
    const unsub = kv.subscribe((changes) => {
      // Ignora chaves que não afetam a tela (cache do Bitcoin, status do sync…).
      if (!Object.keys(changes).some((k) => k === 'settings' || /^[pbc]:/.test(k))) return
      if (!current) {
        pending.push(...Object.entries(changes))
        return
      }
      const next: Snapshot = {
        pages: { ...current.pages },
        boards: { ...current.boards },
        cards: { ...current.cards },
        settings: current.settings,
      }
      for (const [k, v] of Object.entries(changes)) applyChange(next, k, v)
      current = next
      setSnap(next)
    })
    ensureSeed()
      .then(loadSnapshot)
      .then((s) => {
        for (const [k, v] of pending) applyChange(s, k, v)
        current = s
        setSnap(s)
      })
    return unsub
  }, [])

  const derived = useMemo(() => {
    if (!snap) return null
    const pages = Object.values(snap.pages).sort(byOrder)
    const boardsByPage: Record<string, Board[]> = {}
    for (const b of Object.values(snap.boards)) (boardsByPage[b.pageId] ??= []).push(b)
    Object.values(boardsByPage).forEach((l) => l.sort(byOrder))
    const cardsByBoard: Record<string, Card[]> = {}
    for (const c of Object.values(snap.cards)) (cardsByBoard[c.boardId] ??= []).push(c)
    Object.values(cardsByBoard).forEach((l) => l.sort(byOrder))
    return { pages, boardsByPage, cardsByBoard }
  }, [snap])

  return snap && derived ? { snap, ...derived } : null
}

export type Store = NonNullable<ReturnType<typeof useStore>>
