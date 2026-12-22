import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays, Check, Contact, FileText, HardDrive, Image, Languages, Mail, MapPin, Newspaper, Play, Presentation,
  Search, Settings2, Sheet, Sparkles, StickyNote, Video, type LucideIcon,
} from 'lucide-react'
import type { Board } from '../../shared/types'
import { GOOGLE_APPS, GOOGLE_ICON_BASE, sanitizeWidgetConfig, type GoogleApp } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'

/** Reserva: ícone desenhado nas cores do app, usado se o ícone oficial não carregar (ex.: sem internet). */
const LOOK: Record<string, { Icon: LucideIcon; color: string }> = {
  search: { Icon: Search, color: '#4285F4' },
  gmail: { Icon: Mail, color: '#EA4335' },
  drive: { Icon: HardDrive, color: '#34A853' },
  docs: { Icon: FileText, color: '#4285F4' },
  sheets: { Icon: Sheet, color: '#0F9D58' },
  slides: { Icon: Presentation, color: '#F4B400' },
  calendar: { Icon: CalendarDays, color: '#4285F4' },
  meet: { Icon: Video, color: '#00897B' },
  maps: { Icon: MapPin, color: '#EA4335' },
  youtube: { Icon: Play, color: '#FF0000' },
  photos: { Icon: Image, color: '#FBBC04' },
  translate: { Icon: Languages, color: '#4285F4' },
  keep: { Icon: StickyNote, color: '#F9AB00' },
  gemini: { Icon: Sparkles, color: '#8E75F0' },
  news: { Icon: Newspaper, color: '#1A73E8' },
  contacts: { Icon: Contact, color: '#1A73E8' },
}

/** Ícone oficial do app (CDN do Google), com o ícone desenhado como reserva. */
function AppIcon({ app }: { app: GoogleApp }) {
  const [failed, setFailed] = useState(false)
  const { Icon, color } = LOOK[app.id]
  if (failed)
    return (
      <span
        className="grid size-10 place-items-center rounded-xl transition group-hover:scale-105"
        style={{ background: `color-mix(in srgb, ${color} 22%, rgb(255 255 255 / 0.06))` }}
      >
        <Icon className="size-5" style={{ color }} strokeWidth={2.2} />
      </span>
    )
  return (
    <span className="grid size-10 place-items-center transition group-hover:scale-110">
      <img
        src={GOOGLE_ICON_BASE + app.icon}
        alt=""
        width={32}
        height={32}
        draggable={false}
        referrerPolicy="no-referrer"
       
        onError={() => setFailed(true)}
        className="size-8 object-contain drop-shadow-sm"
      />
    </span>
  )
}

function Picker({ selected, anchor, onChange, onClose }: { selected: string[]; anchor: DOMRect; onChange: (ids: string[]) => void; onClose: () => void }) {
  const toggle = (id: string) =>
    onChange(
      selected.includes(id)
        ? selected.filter((x) => x !== id)
        : GOOGLE_APPS.map((a) => a.id).filter((x) => x === id || selected.includes(x)),
    )
  return createPortal(
    <>
      <div className="fixed inset-0 z-40" onPointerDown={onClose} />
      <div
        className="glass-strong fixed z-50 max-h-80 w-56 overflow-y-auto rounded-xl p-1.5 no-scrollbar"
        style={{ top: Math.min(anchor.bottom + 6, window.innerHeight - 330), left: Math.min(anchor.left, window.innerWidth - 236) }}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <p className="px-2 pt-1 pb-1.5 text-[11px] text-white/50">Apps exibidos</p>
        {GOOGLE_APPS.map((a) => {
          const on = selected.includes(a.id)
          return (
            <button
              key={a.id}
              onClick={() => toggle(a.id)}
              aria-pressed={on}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-white/85 hover:bg-white/10"
            >
              <img src={GOOGLE_ICON_BASE + a.icon} alt="" width={16} height={16} referrerPolicy="no-referrer" className="size-4 object-contain" />
              <span className="flex-1">{a.name}</span>
              {on && <Check className="size-3.5" style={{ color: 'var(--accent)' }} />}
            </button>
          )
        })}
      </div>
    </>,
    document.body,
  )
}

/** Widget: atalhos para os apps do Google, como o menu de apps do Google. */
export function GoogleWidget({ board, openInNewTab, fill }: { board: Board; openInNewTab: boolean; fill?: boolean }) {
  const apps = sanitizeWidgetConfig('google', board.config).apps!
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const list = GOOGLE_APPS.filter((a) => apps.includes(a.id))

  return (
    <div className={`relative px-2 pb-2 ${fill ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-1">
        {list.map((a) => {
          return (
            <a
              key={a.id}
              href={a.url}
              target={openInNewTab ? '_blank' : undefined}
              rel="noopener noreferrer"
              draggable={false}
              title={a.name}
              className="group flex flex-col items-center gap-1 rounded-xl px-1 py-2 hover:bg-white/10"
            >
              <AppIcon app={a} />
              <span className="w-full truncate text-center text-[11px] text-white/80">{a.name}</span>
            </a>
          )
        })}
        {!list.length && <p className="col-span-full py-4 text-center text-xs text-white/45">Nenhum app selecionado.</p>}
      </div>
      <button
        aria-label="Escolher apps"
        title="Escolher apps"
        onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
        className="absolute right-2 bottom-1 text-white/30 hover:text-white"
      >
        <Settings2 className="size-3.5" />
      </button>
      {anchor && (
        <Picker
          selected={apps}
          anchor={anchor}
          onChange={(ids) => void updateWidgetConfig(board.id, { apps: ids })}
          onClose={() => setAnchor(null)}
        />
      )}
    </div>
  )
}
