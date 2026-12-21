/** Ordenação fracionária: devolve um número entre `prev` e `next`. */
const STEP = 1000

export function orderBetween(prev?: number, next?: number): number {
  if (prev === undefined && next === undefined) return STEP
  if (prev === undefined) return next! - STEP
  if (next === undefined) return prev + STEP
  return (prev + next) / 2
}

export const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order
