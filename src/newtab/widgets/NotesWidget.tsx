import { useEffect, useRef, useState } from 'react'
import type { WidgetProps } from './registry'
import { NOTES_MAX, sanitizeWidgetConfig } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'

/** Bloco de notas: salva sozinho (após uma pausa na digitação) e sincroniza entre dispositivos. */
export function NotesWidget({ board, privacy, fill }: WidgetProps) {
  const stored = sanitizeWidgetConfig('notes', board.config).text ?? ''
  const [text, setText] = useState(stored)
  const [focused, setFocused] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<string | null>(null)

  // Alteração vinda de outra aba/dispositivo: aplica se o usuário não estiver digitando aqui.
  useEffect(() => {
    if (!focused && pending.current === null) setText(stored)
  }, [stored, focused])

  const save = (value: string) => {
    pending.current = value
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flush(), 600)
  }
  const flush = () => {
    clearTimeout(timer.current)
    if (pending.current === null) return
    const value = pending.current
    pending.current = null
    void updateWidgetConfig(board.id, { text: value })
  }
  useEffect(() => () => flush(), []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`flex flex-col px-2 pb-2 ${fill ? 'min-h-0 flex-1' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <textarea
        value={text}
        maxLength={NOTES_MAX}
        placeholder="Escreva algo…"
        aria-label="Notas"
        spellCheck
        onChange={(e) => {
          setText(e.target.value)
          save(e.target.value)
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          flush()
        }}
        className={`no-scrollbar w-full flex-1 resize-none rounded-lg bg-white/5 p-2 text-[13px] leading-relaxed text-white/90 outline-none placeholder:text-white/30 focus:bg-white/10 ${
          fill ? 'min-h-0' : 'h-40'
        } ${privacy && !focused ? 'blur-sm' : ''}`}
      />
      {text.length > NOTES_MAX * 0.8 && (
        <div className="mt-1 text-right text-[10px] text-white/40">
          {text.length.toLocaleString('pt-BR')} / {NOTES_MAX.toLocaleString('pt-BR')}
        </div>
      )}
    </div>
  )
}
