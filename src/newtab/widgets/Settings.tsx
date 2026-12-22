import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Settings2 } from 'lucide-react'

/** Botão de engrenagem que abre um popover (portal no <body>, fora do backdrop-filter do board). */
export function SettingsButton({ label = 'Configurar widget', children }: { label?: string; children: (close: () => void) => ReactNode }) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const close = () => setAnchor(null)
  return (
    <>
      <button
        aria-label={label}
        title={label}
        onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
        className="text-white/30 hover:text-white"
      >
        <Settings2 className="size-3.5" />
      </button>
      {anchor &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onPointerDown={close} />
            <div
              className="glass-strong no-scrollbar fixed z-50 max-h-96 w-64 overflow-y-auto rounded-xl p-2 text-sm text-white/85"
              style={{ top: Math.min(anchor.bottom + 6, window.innerHeight - 400), left: Math.min(anchor.left - 200, window.innerWidth - 272) }}
              onKeyDown={(e) => e.key === 'Escape' && close()}
            >
              {children(close)}
            </div>
          </>,
          document.body,
        )}
    </>
  )
}

export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
      <span className="text-[13px]">{label}</span>
      {children}
    </label>
  )
}

export const selectCls = 'max-w-36 rounded-md bg-white/10 px-1.5 py-1 text-xs text-white outline-none'
export const checkboxStyle = { accentColor: 'var(--accent)' }
