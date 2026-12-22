import { useEffect, useState } from 'react'

/** Data atual, atualizada a cada `ms` (alinhada ao próximo segundo/minuto). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let id: ReturnType<typeof setInterval>
    const align = setTimeout(() => {
      setNow(new Date())
      id = setInterval(() => setNow(new Date()), ms)
    }, ms - (Date.now() % ms))
    return () => {
      clearTimeout(align)
      clearInterval(id)
    }
  }, [ms])
  return now
}
