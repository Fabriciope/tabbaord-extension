import { useState } from 'react'
import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, MapPin, Moon, RefreshCw, Sun,
  Wind, type LucideIcon,
} from 'lucide-react'
import type { WidgetProps } from './registry'
import { sanitizeWidgetConfig } from '../../shared/widgets'
import { cleanText } from '../../shared/validate'
import { updateWidgetConfig } from '../../shared/repo'
import { ago, fetchJson, useRemote } from './remote'
import { SettingRow, SettingsButton, selectCls } from './Settings'

/** Código WMO (Open-Meteo) → ícone e descrição. */
function condition(code: number, day = true): { Icon: LucideIcon; label: string } {
  if (code === 0) return { Icon: day ? Sun : Moon, label: 'Céu limpo' }
  if (code <= 2) return { Icon: day ? CloudSun : CloudMoon, label: 'Parcialmente nublado' }
  if (code === 3) return { Icon: Cloud, label: 'Nublado' }
  if (code === 45 || code === 48) return { Icon: CloudFog, label: 'Neblina' }
  if (code >= 51 && code <= 57) return { Icon: CloudDrizzle, label: 'Garoa' }
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { Icon: CloudRain, label: code >= 80 ? 'Pancadas de chuva' : 'Chuva' }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { Icon: CloudSnow, label: 'Neve' }
  if (code >= 95) return { Icon: CloudLightning, label: 'Tempestade' }
  return { Icon: Cloud, label: 'Indefinido' }
}

interface Forecast {
  temp: number
  feels: number
  wind: number
  code: number
  day: boolean
  daily: { date: string; code: number; max: number; min: number }[]
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const wmo = (v: unknown) => (finite(v) && v >= 0 && v <= 99 ? Math.round(v) : 3)

/** Valida a resposta do Open-Meteo. */
export function parseForecast(raw: unknown): Forecast {
  const r = raw as { current?: Record<string, unknown>; daily?: Record<string, unknown> } | null
  const c = r?.current
  if (!c || !finite(c.temperature_2m)) throw new Error('resposta inválida')
  const d = r?.daily ?? {}
  const dates = Array.isArray(d.time) ? d.time.slice(0, 7) : []
  const daily = dates
    .map((date, i) => ({
      date: typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
      code: wmo((d.weather_code as unknown[])?.[i]),
      max: (d.temperature_2m_max as unknown[])?.[i],
      min: (d.temperature_2m_min as unknown[])?.[i],
    }))
    .filter((x): x is { date: string; code: number; max: number; min: number } => !!x.date && finite(x.max) && finite(x.min))
  return {
    temp: c.temperature_2m,
    feels: finite(c.apparent_temperature) ? c.apparent_temperature : c.temperature_2m,
    wind: finite(c.wind_speed_10m) ? c.wind_speed_10m : 0,
    code: wmo(c.weather_code),
    day: c.is_day !== 0,
    daily,
  }
}

interface Place {
  name: string
  lat: number
  lon: number
}

/** Valida a resposta da geocodificação. */
export function parsePlaces(raw: unknown): Place[] {
  const results = (raw as { results?: unknown } | null)?.results
  if (!Array.isArray(results)) return []
  return results
    .slice(0, 8)
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>
      const name = [o.name, o.admin1, o.country].map((x) => cleanText(x, 60)).filter(Boolean).join(', ')
      return { name: name.slice(0, 120), lat: o.latitude, lon: o.longitude }
    })
    .filter((p): p is Place => !!p.name && finite(p.lat) && finite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)
}

function CitySearch({ onPick }: { onPick: (p: Place) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Place[] | null>(null)
  const [error, setError] = useState('')
  const search = async () => {
    const name = cleanText(q, 80)
    if (name.length < 2) return
    setError('')
    try {
      const raw = await fetchJson(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=6&language=pt&format=json`,
      )
      setResults(parsePlaces(raw))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'erro')
    }
  }
  return (
    <div className="space-y-1">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
        className="flex gap-1"
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Digite a cidade e Enter"
          aria-label="Cidade"
          className="min-w-0 flex-1 rounded-md bg-white/10 px-2 py-1.5 text-[13px] text-white outline-none placeholder:text-white/40"
        />
      </form>
      {error && <p className="px-1 text-[11px] text-amber-300">Não foi possível buscar: {error}.</p>}
      {results?.length === 0 && <p className="px-1 text-[11px] text-white/50">Nenhuma cidade encontrada.</p>}
      {results?.map((p) => (
        <button
          key={`${p.lat},${p.lon}`}
          onClick={() => onPick(p)}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12px] text-white/85 hover:bg-white/10"
        >
          <MapPin className="size-3 shrink-0 text-white/40" />
          <span className="truncate">{p.name}</span>
        </button>
      ))}
    </div>
  )
}

export function WeatherWidget({ board, fill }: WidgetProps) {
  const cfg = sanitizeWidgetConfig('weather', board.config)
  const f = cfg.unit === 'f'
  const has = cfg.lat !== undefined && cfg.lon !== undefined
  const key = has ? `wx:${cfg.lat!.toFixed(2)},${cfg.lon!.toFixed(2)}:${cfg.unit}` : null
  const { state, refresh } = useRemote(
    key,
    30 * 60 * 1000,
    () =>
      fetchJson(
        `https://api.open-meteo.com/v1/forecast?latitude=${cfg.lat!.toFixed(4)}&longitude=${cfg.lon!.toFixed(4)}` +
          '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
          '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5' +
          (f ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''),
      ),
    parseForecast,
  )
  const pick = (p: Place) => void updateWidgetConfig(board.id, { city: p.name, lat: p.lat, lon: p.lon })
  const deg = (v: number) => `${Math.round(v)}°`

  const settings = (
    <SettingsButton label="Configurar clima">
      {(close) => (
        <>
          <p className="px-2 pt-1 pb-1.5 text-[11px] text-white/50">Cidade{cfg.city ? `: ${cfg.city}` : ''}</p>
          <div className="px-1 pb-2">
            <CitySearch
              onPick={(p) => {
                pick(p)
                close()
              }}
            />
          </div>
          <SettingRow label="Unidade">
            <select className={selectCls} value={cfg.unit} onChange={(e) => void updateWidgetConfig(board.id, { unit: e.target.value === 'f' ? 'f' : 'c' })}>
              <option value="c" className="bg-zinc-900">Celsius (°C)</option>
              <option value="f" className="bg-zinc-900">Fahrenheit (°F)</option>
            </select>
          </SettingRow>
          <p className="px-2 pt-2 text-[10px] text-white/35">Dados: Open-Meteo. Só o nome digitado e as coordenadas da cidade são enviados.</p>
        </>
      )}
    </SettingsButton>
  )

  if (!has)
    return (
      <div className="px-2 pb-2" onPointerDown={(e) => e.stopPropagation()}>
        <p className="mb-1.5 px-1 text-[12px] text-white/60">Escolha a cidade para ver o clima:</p>
        <CitySearch onPick={pick} />
      </div>
    )

  return (
    <div className={`flex flex-col gap-2 px-3 pb-2 ${fill ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      {state.status === 'loading' && <div className="py-6 text-center text-xs text-white/40">Carregando…</div>}
      {state.status === 'error' && <div className="py-6 text-center text-xs text-white/50">Não foi possível obter o clima: {state.message}.</div>}
      {state.status === 'ready' &&
        (() => {
          const w = state.data
          const { Icon, label } = condition(w.code, w.day)
          return (
            <>
              <div className="flex items-center gap-3">
                <Icon className="size-10 shrink-0 text-white/90" strokeWidth={1.6} />
                <div className="min-w-0">
                  <div className="text-4xl leading-none font-semibold tracking-tight text-white">{deg(w.temp)}</div>
                  <div className="mt-1 truncate text-xs text-white/65">{label}</div>
                </div>
                <div className="ml-auto text-right text-[11px] leading-relaxed text-white/55">
                  <div>Sensação {deg(w.feels)}</div>
                  <div className="flex items-center justify-end gap-1">
                    <Wind className="size-3" /> {Math.round(w.wind)} {f ? 'mph' : 'km/h'}
                  </div>
                </div>
              </div>
              {w.daily.length > 0 && (
                <div className="grid grid-cols-5 gap-1 border-t border-white/10 pt-2">
                  {w.daily.slice(0, 5).map((d, i) => {
                    const c = condition(d.code)
                    const label = i === 0 ? 'Hoje' : new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(new Date(`${d.date}T12:00:00`)).replace('.', '')
                    return (
                      <div key={d.date} className="flex flex-col items-center gap-0.5 text-[11px]" title={c.label}>
                        <span className="text-white/50 capitalize">{label}</span>
                        <c.Icon className="size-4 text-white/80" />
                        <span className="text-white/90">{deg(d.max)}</span>
                        <span className="text-white/40">{deg(d.min)}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )
        })()}
      <div className="flex items-center gap-1.5 text-[11px] text-white/40">
        <MapPin className="size-3 shrink-0" />
        <span className="min-w-0 flex-1 truncate" title={`${cfg.city} · Open-Meteo${state.status === 'ready' ? ` · ${ago(state.at)}` : ''}`}>
          {cfg.city?.split(',')[0]}
          {state.status === 'ready' && state.stale ? ' ⚠' : ''}
        </span>
        <button aria-label="Atualizar clima" title="Atualizar" onClick={() => void refresh()} className="hover:text-white">
          <RefreshCw className="size-3.5" />
        </button>
        {settings}
      </div>
    </div>
  )
}
