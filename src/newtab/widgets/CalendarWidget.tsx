import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { WidgetProps } from './registry'
import { sanitizeWidgetConfig } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'
import { useNow } from './useNow'
import { SettingRow, SettingsButton, selectCls } from './Settings'

export function CalendarWidget({ board, fill }: WidgetProps) {
  const cfg = sanitizeWidgetConfig('calendar', board.config)
  const today = useNow(60_000)
  const [offset, setOffset] = useState(0) // meses a partir do atual
  const view = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const year = view.getFullYear()
  const month = view.getMonth()
  const ws = cfg.weekStart ?? 0

  const first = (new Date(year, month, 1).getDay() - ws + 7) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const prevDays = new Date(year, month, 0).getDate()
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = i - first + 1
    if (d < 1) return { d: prevDays + d, out: true }
    if (d > days) return { d: d - days, out: true }
    return { d, out: false }
  })
  const rows = cells.slice(35).every((c) => c.out) ? cells.slice(0, 35) : cells
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat('pt-BR', { weekday: 'narrow' }).format(new Date(2024, 0, 7 + ((i + ws) % 7))),
  )
  const isToday = (c: { d: number; out: boolean }) =>
    !c.out && c.d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  return (
    <div className={`px-2 pb-2 ${fill ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="mb-1 flex items-center gap-1 px-1">
        <span className="flex-1 text-[13px] font-medium text-white first-letter:uppercase">
          {new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(view)}
        </span>
        {offset !== 0 && (
          <button onClick={() => setOffset(0)} className="rounded px-1.5 text-[11px] text-white/55 hover:bg-white/10 hover:text-white">
            Hoje
          </button>
        )}
        <button aria-label="Mês anterior" onClick={() => setOffset((o) => o - 1)} className="rounded p-0.5 text-white/55 hover:bg-white/10 hover:text-white">
          <ChevronLeft className="size-4" />
        </button>
        <button aria-label="Próximo mês" onClick={() => setOffset((o) => o + 1)} className="rounded p-0.5 text-white/55 hover:bg-white/10 hover:text-white">
          <ChevronRight className="size-4" />
        </button>
        <SettingsButton label="Configurar calendário">
          {() => (
            <SettingRow label="Semana começa">
              <select className={selectCls} value={ws} onChange={(e) => void updateWidgetConfig(board.id, { weekStart: e.target.value === '1' ? 1 : 0 })}>
                <option value="0" className="bg-zinc-900">Domingo</option>
                <option value="1" className="bg-zinc-900">Segunda</option>
              </select>
            </SettingRow>
          )}
        </SettingsButton>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px]" role="grid" aria-label="Calendário do mês">
        {weekdays.map((w, i) => (
          <div key={i} className="py-1 font-medium text-white/40 uppercase">
            {w}
          </div>
        ))}
        {rows.map((c, i) => (
          <div key={i} className="grid place-items-center py-0.5">
            <span
              className={`grid size-7 place-items-center rounded-full text-xs ${
                isToday(c) ? 'font-semibold text-white' : c.out ? 'text-white/20' : 'text-white/80'
              }`}
              style={isToday(c) ? { background: 'var(--accent)' } : undefined}
              aria-current={isToday(c) ? 'date' : undefined}
            >
              {c.d}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
