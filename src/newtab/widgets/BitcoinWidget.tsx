import { useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import type { Board } from '../../shared/types'
import { CURRENCIES, RANGES, sanitizeWidgetConfig, type Currency, type Range } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'
import { useBitcoin, type PricePoint } from './bitcoinData'

const RANGE_LABEL: Record<Range, string> = { '1': '24h', '7': '7d', '30': '30d' }

const money = (c: Currency, compact = false) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: c.toUpperCase(),
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? 'compact' : 'standard',
  })

/** Eixo: só hora (24h) ou só dia/mês. Tooltip: sempre com a hora. */
const axisFmt = (range: Range) =>
  new Intl.DateTimeFormat('pt-BR', range === '1' ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' })
const tipFmt = (range: Range) =>
  new Intl.DateTimeFormat('pt-BR', range === '1' ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.round(m / 60)} h`
}

// Linha na cor de destaque, clareada para manter contraste sobre o vidro escuro.
const LINE = 'color-mix(in oklab, var(--accent) 78%, white)'

/** Gráfico de linha + área, com linha-guia (crosshair) e tooltip no hover/teclado. */
function PriceChart({ points, currency, range, privacy }: { points: PricePoint[]; currency: Currency; range: Range; privacy: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fmt = money(currency)
  const fmtAxis = money(currency, true)
  const fmtTime = axisFmt(range)
  const fmtTip = tipFmt(range)

  const geo = useMemo(() => {
    const { w, h } = size
    if (w < 40 || h < 40) return null
    const pad = { top: 6, right: 64, bottom: 16, left: 2 }
    const pw = w - pad.left - pad.right
    const ph = h - pad.top - pad.bottom
    const ps = points.map((p) => p.p)
    const lo = Math.min(...ps)
    const hi = Math.max(...ps)
    const span = hi - lo || hi * 0.01
    const yMin = lo - span * 0.08
    const yMax = hi + span * 0.08
    const t0 = points[0].t
    const t1 = points[points.length - 1].t
    const x = (t: number) => pad.left + ((t - t0) / (t1 - t0 || 1)) * pw
    const y = (p: number) => pad.top + ((yMax - p) / (yMax - yMin)) * ph
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.p).toFixed(1)}`).join('')
    const base = pad.top + ph
    const area = `${line}L${x(t1).toFixed(1)},${base}L${x(t0).toFixed(1)},${base}Z`
    const ticks = [hi, (hi + lo) / 2, lo]
    return { pad, pw, ph, x, y, line, area, base, ticks }
  }, [points, size])

  const pick = (clientX: number) => {
    if (!geo || !boxRef.current) return
    const left = boxRef.current.getBoundingClientRect().left
    const t = points[0].t + ((clientX - left - geo.pad.left) / geo.pw) * (points[points.length - 1].t - points[0].t)
    let best = 0
    for (let i = 1; i < points.length; i++) if (Math.abs(points[i].t - t) < Math.abs(points[best].t - t)) best = i
    setHover(best)
  }

  const first = points[0]
  const last = points[points.length - 1]
  const hp = hover !== null ? points[hover] : null
  const summary = `Bitcoin em ${currency.toUpperCase()}, ${RANGE_LABEL[range]}: de ${fmt.format(first.p)} para ${fmt.format(last.p)}; mínima ${fmt.format(Math.min(...points.map((p) => p.p)))}, máxima ${fmt.format(Math.max(...points.map((p) => p.p)))}.`

  return (
    <div
      ref={boxRef}
      className={`relative min-h-24 flex-1 outline-none ${privacy ? 'blur-sm' : ''}`}
      role="img"
      aria-label={privacy ? 'Gráfico do Bitcoin (oculto no modo privacidade)' : summary}
      tabIndex={0}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => pick(e.clientX)}
      onPointerLeave={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? points.length) - 1))
        if (e.key === 'ArrowRight') setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1))
        if (e.key === 'Escape') setHover(null)
      }}
      onBlur={() => setHover(null)}
    >
      {geo && (
        <svg width={size.w} height={size.h} className="absolute inset-0 overflow-visible">
          {/* grade recessiva: 3 hairlines sólidas com rótulos compactos */}
          {geo.ticks.map((v, i) => (
            <g key={i}>
              <line x1={geo.pad.left} x2={geo.pad.left + geo.pw} y1={geo.y(v)} y2={geo.y(v)} stroke="rgb(255 255 255 / 0.08)" strokeWidth={1} />
              <text x={geo.pad.left + geo.pw + 6} y={geo.y(v) + 3} fontSize={10} fill="rgb(255 255 255 / 0.45)">
                {fmtAxis.format(v)}
              </text>
            </g>
          ))}
          <path d={geo.area} style={{ fill: LINE }} fillOpacity={0.1} />
          <path d={geo.line} fill="none" style={{ stroke: LINE }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <text x={geo.pad.left} y={geo.base + 13} fontSize={10} fill="rgb(255 255 255 / 0.45)">
            {fmtTime.format(first.t)}
          </text>
          <text x={geo.pad.left + geo.pw} y={geo.base + 13} fontSize={10} fill="rgb(255 255 255 / 0.45)" textAnchor="end">
            {fmtTime.format(last.t)}
          </text>
          {hp && (
            <g pointerEvents="none">
              <line x1={geo.x(hp.t)} x2={geo.x(hp.t)} y1={geo.pad.top} y2={geo.base} stroke="rgb(255 255 255 / 0.35)" strokeWidth={1} />
              <circle cx={geo.x(hp.t)} cy={geo.y(hp.p)} r={4} style={{ fill: LINE }} stroke="#16121c" strokeWidth={2} />
            </g>
          )}
        </svg>
      )}
      {hp && geo && (
        <div
          className="glass-strong pointer-events-none absolute z-10 rounded-lg px-2 py-1 text-[11px] whitespace-nowrap"
          style={{
            left: Math.min(Math.max(geo.x(hp.t) - 55, 0), size.w - 120),
            top: Math.max(geo.y(hp.p) - 46, 0),
          }}
        >
          <div className="font-semibold text-white">{fmt.format(hp.p)}</div>
          <div className="text-white/55">{fmtTip.format(hp.t)}</div>
        </div>
      )}
    </div>
  )
}

/** Widget: preço atual, variação no período e gráfico. */
export function BitcoinWidget({ board, privacy, fill }: { board: Board; privacy: boolean; fill?: boolean }) {
  const config = sanitizeWidgetConfig('bitcoin', board.config)
  const currency = config.currency!
  const range = config.range!
  const { state, refresh } = useBitcoin(currency, range)
  const [spinning, setSpinning] = useState(false)

  const setConfig = (c: Partial<typeof config>) => void updateWidgetConfig(board.id, c)

  const body = (() => {
    if (state.status === 'loading') return <div className="grid min-h-24 flex-1 place-items-center text-xs text-white/40">Carregando…</div>
    if (state.status === 'error')
      return (
        <div className="grid min-h-24 flex-1 place-items-center px-2 text-center text-xs text-white/50">
          Não foi possível obter o preço: {state.message}.
        </div>
      )
    const { points } = state
    const first = points[0].p
    const last = points[points.length - 1].p
    const change = (last / first - 1) * 100
    const up = change >= 0
    return (
      <>
        <div className="flex items-baseline gap-2 px-1">
          <span className={`text-2xl font-semibold tracking-tight text-white ${privacy ? 'blur-sm select-none' : ''}`}>
            {money(currency).format(last)}
          </span>
          {/* variação: ícone + sinal + cor (nunca só a cor) */}
          <span className={`flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
            {up ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
            {up ? '+' : '−'}
            {Math.abs(change).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
          </span>
        </div>
        <PriceChart points={points} currency={currency} range={range} privacy={privacy} />
      </>
    )
  })()

  return (
    <div className={`flex flex-col gap-2 px-2 pb-2 ${fill ? 'min-h-0 flex-1' : 'h-48'}`} onPointerDown={(e) => e.stopPropagation()}>
      {body}
      <div className="flex items-center gap-1.5 text-[11px]">
        <div className="flex rounded-md bg-white/5 p-0.5" role="group" aria-label="Período">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setConfig({ range: r })}
              aria-pressed={r === range}
              className={`rounded px-1.5 py-0.5 ${r === range ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>
        <select
          aria-label="Moeda"
          value={currency}
          onChange={(e) => setConfig({ currency: e.target.value as Currency })}
          className="rounded-md bg-white/5 px-1 py-0.5 text-white/70 outline-none"
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c} className="bg-zinc-900">
              {c.toUpperCase()}
            </option>
          ))}
        </select>
        <span
          className="ml-auto truncate text-white/35"
          title={
            state.status === 'ready'
              ? `Fonte: CoinGecko · atualizado ${ago(state.at)}${state.stale ? ` · usando cache (${state.stale})` : ''}`
              : 'Fonte: CoinGecko'
          }
        >
          {/* Atribuição exigida pela CoinGecko; o horário fica no tooltip para caber em widgets estreitos. */}
          CoinGecko{state.status === 'ready' && state.stale ? ' ⚠' : ''}
        </span>
        <button
          aria-label="Atualizar preço"
          title="Atualizar"
          onClick={async () => {
            setSpinning(true)
            await refresh()
            setSpinning(false)
          }}
          className="text-white/40 hover:text-white"
        >
          <RefreshCw className={`size-3.5 ${spinning ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  )
}
