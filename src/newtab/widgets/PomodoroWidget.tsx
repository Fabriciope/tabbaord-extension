import { Brain, Coffee, Pause, Play, RotateCcw } from 'lucide-react'
import type { WidgetProps } from './registry'
import { sanitizeWidgetConfig } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'
import { useNow } from './useNow'
import { SettingRow, SettingsButton, selectCls } from './Settings'
import { useEffect } from 'react'

/** Três bipes curtos com Web Audio (sem arquivos de som). */
function beep() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.2)
    })
    setTimeout(() => void ctx.close(), 1000)
  } catch {
    /* áudio indisponível: o badge do ícone ainda avisa */
  }
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const MINUTES = [5, 10, 15, 20, 25, 30, 45, 50, 60, 90]
const BREAKS = [1, 3, 5, 10, 15, 20, 30]

/**
 * Pomodoro. O estado (modo, término, restante) fica na config do widget, então sobrevive a recarregar,
 * vale em todas as abas e sincroniza. O service worker agenda um alarme e mostra um badge ao terminar,
 * mesmo com a Nova Aba fechada.
 */
export function PomodoroWidget({ board, fill }: WidgetProps) {
  const cfg = sanitizeWidgetConfig('pomodoro', board.config)
  const now = useNow(1000).getTime()
  const total = (cfg.mode === 'break' ? cfg.breakMin! : cfg.focusMin!) * 60
  const running = cfg.endsAt != null
  const left = running ? Math.max(0, Math.ceil((cfg.endsAt! - now) / 1000)) : (cfg.remaining ?? total)
  const progress = 1 - left / total

  // Término: só uma aba vence o compare-and-set (e só ela toca o som).
  useEffect(() => {
    if (!running || left > 0) return
    const endsAt = cfg.endsAt
    void updateWidgetConfig(
      board.id,
      { mode: cfg.mode === 'focus' ? 'break' : 'focus', endsAt: null, remaining: null },
      (cur) => cur.endsAt === endsAt,
    ).then((won) => won && document.visibilityState === 'visible' && beep())
  }, [running, left, cfg.endsAt, cfg.mode, board.id])

  const start = () => void updateWidgetConfig(board.id, { endsAt: Date.now() + left * 1000, remaining: null })
  const pause = () => void updateWidgetConfig(board.id, { endsAt: null, remaining: left })
  const reset = () => void updateWidgetConfig(board.id, { endsAt: null, remaining: null })
  const setMode = (mode: 'focus' | 'break') => void updateWidgetConfig(board.id, { mode, endsAt: null, remaining: null })

  const R = 52
  const C = 2 * Math.PI * R

  return (
    <div className={`flex flex-col items-center gap-2 px-3 pb-3 ${fill ? 'min-h-0 flex-1 justify-center' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex w-full items-center gap-1">
        <div className="flex rounded-md bg-white/5 p-0.5 text-[11px]" role="group" aria-label="Modo">
          {(
            [
              ['focus', 'Foco', Brain],
              ['break', 'Pausa', Coffee],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              aria-pressed={cfg.mode === m}
              className={`flex items-center gap-1 rounded px-2 py-0.5 ${cfg.mode === m ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
            >
              <Icon className="size-3" /> {label}
            </button>
          ))}
        </div>
        <span className="ml-auto">
          <SettingsButton label="Configurar pomodoro">
            {() => (
              <>
                <SettingRow label="Foco (minutos)">
                  <select className={selectCls} value={cfg.focusMin} onChange={(e) => void updateWidgetConfig(board.id, { focusMin: Number(e.target.value), endsAt: null, remaining: null })}>
                    {MINUTES.map((m) => (
                      <option key={m} value={m} className="bg-zinc-900">{m}</option>
                    ))}
                  </select>
                </SettingRow>
                <SettingRow label="Pausa (minutos)">
                  <select className={selectCls} value={cfg.breakMin} onChange={(e) => void updateWidgetConfig(board.id, { breakMin: Number(e.target.value), endsAt: null, remaining: null })}>
                    {BREAKS.map((m) => (
                      <option key={m} value={m} className="bg-zinc-900">{m}</option>
                    ))}
                  </select>
                </SettingRow>
                <p className="px-2 pt-1 text-[10px] text-white/35">Ao terminar, toca um aviso e o ícone da extensão mostra um "!".</p>
              </>
            )}
          </SettingsButton>
        </span>
      </div>

      <div className="relative grid size-32 place-items-center" role="timer" aria-live="off" aria-label={`${cfg.mode === 'focus' ? 'Foco' : 'Pausa'}: ${mmss(left)} restantes`}>
        <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
          <circle cx="60" cy="60" r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="6" />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            style={{ stroke: cfg.mode === 'focus' ? 'var(--accent)' : '#34d399', transition: 'stroke-dashoffset 1s linear' }}
          />
        </svg>
        <div className="text-center">
          <div className="text-3xl font-semibold tracking-tight text-white tabular-nums">{mmss(left)}</div>
          <div className="text-[11px] text-white/50">{cfg.mode === 'focus' ? 'Foco' : 'Pausa'}</div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={running ? pause : start}
          className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium text-white"
          style={{ background: 'var(--accent)' }}
        >
          {running ? <Pause className="size-4" /> : <Play className="size-4" />}
          {running ? 'Pausar' : left < total ? 'Continuar' : 'Iniciar'}
        </button>
        <button aria-label="Reiniciar" title="Reiniciar" onClick={reset} className="grid size-8 place-items-center rounded-full bg-white/10 text-white/70 hover:text-white">
          <RotateCcw className="size-4" />
        </button>
      </div>
    </div>
  )
}
