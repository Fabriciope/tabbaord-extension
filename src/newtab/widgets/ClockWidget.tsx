import type { WidgetProps } from './registry'
import { CLOCK_ZONES, sanitizeWidgetConfig } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'
import { useNow } from './useNow'
import { SettingRow, SettingsButton, checkboxStyle, selectCls } from './Settings'

const greeting = (h: number) => (h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite')

/** Diferença de horas entre um fuso e o local, ex.: "+4h", "−3h30". */
function offsetLabel(tz: string, now: Date) {
  const part = (zone?: string) => {
    const d = new Date(now.toLocaleString('en-US', zone ? { timeZone: zone } : {}))
    return d.getTime()
  }
  const diff = Math.round((part(tz) - part()) / 60000)
  if (!diff) return 'mesmo horário'
  const sign = diff > 0 ? '+' : '−'
  const h = Math.floor(Math.abs(diff) / 60)
  const m = Math.abs(diff) % 60
  return `${sign}${h}h${m ? String(m).padStart(2, '0') : ''}`
}

export function ClockWidget({ board, fill }: WidgetProps) {
  const cfg = sanitizeWidgetConfig('clock', board.config)
  const now = useNow(cfg.seconds ? 1000 : 1000) // 1 s mantém a virada de minuto precisa
  const time = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    ...(cfg.seconds ? { second: '2-digit' } : {}),
    hour12: cfg.hour12,
  }).format(now)
  const date = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  const tz2 = cfg.tz2
  const zoneLabel = CLOCK_ZONES.find((z) => z.tz === tz2)?.label ?? tz2?.split('/').pop()?.replace(/_/g, ' ')

  return (
    <div className={`flex flex-col justify-center px-3 pb-3 ${fill ? 'min-h-0 flex-1' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      <div className="text-xs text-white/55">{greeting(now.getHours())}</div>
      <div className="text-5xl leading-tight font-semibold tracking-tight text-white">{time}</div>
      <div className="mt-0.5 text-sm text-white/70 first-letter:uppercase">{date}</div>
      <div className="mt-2 flex items-center gap-2 text-xs text-white/55">
        {tz2 && (
          <span>
            {zoneLabel}{' '}
            <b className="font-semibold text-white/85">
              {new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: cfg.hour12, timeZone: tz2 }).format(now)}
            </b>{' '}
            <span className="text-white/40">({offsetLabel(tz2, now)})</span>
          </span>
        )}
        <span className="ml-auto">
          <SettingsButton label="Configurar relógio">
            {() => (
              <>
                <SettingRow label="Formato 12 horas">
                  <input type="checkbox" checked={cfg.hour12} style={checkboxStyle} onChange={(e) => void updateWidgetConfig(board.id, { hour12: e.target.checked })} />
                </SettingRow>
                <SettingRow label="Mostrar segundos">
                  <input type="checkbox" checked={cfg.seconds} style={checkboxStyle} onChange={(e) => void updateWidgetConfig(board.id, { seconds: e.target.checked })} />
                </SettingRow>
                <SettingRow label="Segundo fuso">
                  <select
                    className={selectCls}
                    value={tz2 ?? ''}
                    onChange={(e) => void updateWidgetConfig(board.id, { tz2: e.target.value || null })}
                  >
                    <option value="" className="bg-zinc-900">Nenhum</option>
                    {CLOCK_ZONES.map((z) => (
                      <option key={z.tz} value={z.tz} className="bg-zinc-900">
                        {z.label}
                      </option>
                    ))}
                  </select>
                </SettingRow>
              </>
            )}
          </SettingsButton>
        </span>
      </div>
    </div>
  )
}
