/** Registro dos widgets especiais: metadados para o menu "+" e o componente de cada tipo. */
import type { ComponentType } from 'react'
import { Banknote, Bitcoin, CalendarDays, Clock, CloudSun, Grip, Search, StickyNote, Timer, type LucideIcon } from 'lucide-react'
import type { Board, BoardColor } from '../../shared/types'
import type { WidgetKind } from '../../shared/widgets'
import { BitcoinWidget } from './BitcoinWidget'
import { GoogleWidget } from './GoogleWidget'
import { ClockWidget } from './ClockWidget'
import { WeatherWidget } from './WeatherWidget'
import { FxWidget } from './FxWidget'
import { CalendarWidget } from './CalendarWidget'
import { NotesWidget } from './NotesWidget'
import { PomodoroWidget } from './PomodoroWidget'
import { SearchWidget } from './SearchWidget'

export interface WidgetProps {
  board: Board
  privacy: boolean
  openInNewTab: boolean
  /** Board com altura fixa (redimensionado): o widget ocupa o espaço disponível. */
  fill?: boolean
}

export interface WidgetMeta {
  label: string
  hint: string
  Icon: LucideIcon
  color: BoardColor
  /** Usa rede (exibe o aviso de fonte de dados). */
  online?: boolean
  Component: ComponentType<WidgetProps>
}

export const WIDGETS: Record<WidgetKind, WidgetMeta> = {
  clock: { label: 'Relógio', hint: 'Hora, data e outro fuso', Icon: Clock, color: 'slate', Component: ClockWidget },
  search: { label: 'Pesquisa', hint: 'Barra fixa abaixo das abas', Icon: Search, color: 'slate', Component: SearchWidget },
  weather: { label: 'Clima', hint: 'Agora e próximos dias', Icon: CloudSun, color: 'blue', online: true, Component: WeatherWidget },
  calendar: { label: 'Calendário', hint: 'Mês atual', Icon: CalendarDays, color: 'violet', Component: CalendarWidget },
  notes: { label: 'Notas', hint: 'Texto que salva sozinho', Icon: StickyNote, color: 'amber', Component: NotesWidget },
  pomodoro: { label: 'Pomodoro', hint: 'Timer de foco e pausa', Icon: Timer, color: 'rose', Component: PomodoroWidget },
  fx: { label: 'Cotações', hint: 'Dólar, euro… em reais', Icon: Banknote, color: 'green', online: true, Component: FxWidget },
  bitcoin: { label: 'Bitcoin', hint: 'Preço e gráfico', Icon: Bitcoin, color: 'amber', online: true, Component: BitcoinWidget },
  google: { label: 'Apps do Google', hint: 'Gmail, Drive, Docs…', Icon: Grip, color: 'blue', Component: GoogleWidget },
}
