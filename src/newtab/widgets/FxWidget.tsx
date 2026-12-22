import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react'
import type { WidgetProps } from './registry'
import { FX_CODES, sanitizeWidgetConfig, type FxCode } from '../../shared/widgets'
import { updateWidgetConfig } from '../../shared/repo'
import { ago, fetchJson, useRemote } from './remote'
import { SettingsButton, checkboxStyle } from './Settings'

const NAMES: Record<FxCode, string> = {
  USD: 'Dólar americano',
  EUR: 'Euro',
  GBP: 'Libra esterlina',
  ARS: 'Peso argentino',
  CAD: 'Dólar canadense',
  CHF: 'Franco suíço',
  JPY: 'Iene',
  CNY: 'Yuan',
  AUD: 'Dólar australiano',
}

interface Quote {
  code: FxCode
  bid: number
  pct: number
}

/** Valida a resposta da AwesomeAPI ({ USDBRL: { bid, pctChange }, … }). */
export function parseQuotes(raw: unknown, codes: readonly FxCode[]): Quote[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('resposta inválida')
  const r = raw as Record<string, unknown>
  const out: Quote[] = []
  for (const code of codes) {
    const q = r[`${code}BRL`] as Record<string, unknown> | undefined
    const bid = Number(q?.bid)
    const pct = Number(q?.pctChange)
    if (Number.isFinite(bid) && bid > 0 && bid < 1e6) out.push({ code, bid, pct: Number.isFinite(pct) ? Math.max(-100, Math.min(1000, pct)) : 0 })
  }
  if (!out.length) throw new Error('sem cotações')
  return out
}

const brl = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: v < 1 ? 4 : 2, maximumFractionDigits: v < 1 ? 4 : 2 })

export function FxWidget({ board, privacy, fill }: WidgetProps) {
  const codes = sanitizeWidgetConfig('fx', board.config).codes ?? []
  const key = codes.length ? `fx:${codes.join(',')}` : null
  const { state, refresh } = useRemote(
    key,
    5 * 60 * 1000,
    () => fetchJson(`https://economia.awesomeapi.com.br/json/last/${codes.map((c) => `${c}-BRL`).join(',')}`),
    (raw) => {
      // O cache guarda a lista já validada; a rede devolve o objeto da API.
      if (Array.isArray(raw)) return parseQuotes(Object.fromEntries(raw.map((q: Quote) => [`${q?.code}BRL`, { bid: q?.bid, pctChange: q?.pct }])), codes)
      return parseQuotes(raw, codes)
    },
  )

  const toggle = (c: FxCode) => {
    const next = codes.includes(c) ? codes.filter((x) => x !== c) : FX_CODES.filter((x) => x === c || codes.includes(x))
    void updateWidgetConfig(board.id, { codes: next })
  }

  return (
    <div className={`flex flex-col px-2 pb-2 ${fill ? 'no-scrollbar min-h-0 flex-1 overflow-y-auto' : ''}`} onPointerDown={(e) => e.stopPropagation()}>
      {!codes.length && <p className="py-4 text-center text-xs text-white/45">Escolha as moedas na engrenagem.</p>}
      {state.status === 'loading' && <p className="py-4 text-center text-xs text-white/40">Carregando…</p>}
      {state.status === 'error' && <p className="py-4 text-center text-xs text-white/50">Não foi possível obter as cotações: {state.message}.</p>}
      {state.status === 'ready' && (
        <ul className="divide-y divide-white/5">
          {state.data.map((q) => {
            const up = q.pct >= 0
            return (
              <li key={q.code} className="flex items-center gap-2 px-1 py-1.5">
                <span className="w-9 rounded bg-white/10 py-0.5 text-center text-[11px] font-semibold text-white/85">{q.code}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-white/60">{NAMES[q.code]}</span>
                <span className={`text-[13px] font-medium text-white ${privacy ? 'blur-sm' : ''}`}>{brl(q.bid)}</span>
                <span className={`flex w-16 items-center justify-end gap-0.5 text-[11px] ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {up ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                  {up ? '+' : '−'}
                  {Math.abs(q.pct).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-white/35">
        <span
          className="min-w-0 flex-1 truncate"
          title={state.status === 'ready' ? `AwesomeAPI · atualizado ${ago(state.at)}${state.stale ? ` · cache (${state.stale})` : ''}` : 'AwesomeAPI'}
        >
          Em reais · AwesomeAPI{state.status === 'ready' && state.stale ? ' ⚠' : ''}
        </span>
        <button aria-label="Atualizar cotações" title="Atualizar" onClick={() => void refresh()} className="hover:text-white">
          <RefreshCw className="size-3.5" />
        </button>
        <SettingsButton label="Escolher moedas">
          {() => (
            <>
              <p className="px-2 pt-1 pb-1.5 text-[11px] text-white/50">Moedas (cotadas em reais)</p>
              {FX_CODES.map((c) => (
                <label key={c} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
                  <input type="checkbox" checked={codes.includes(c)} style={checkboxStyle} onChange={() => toggle(c)} />
                  <span className="w-9 text-[12px] font-semibold">{c}</span>
                  <span className="text-[12px] text-white/60">{NAMES[c]}</span>
                </label>
              ))}
            </>
          )}
        </SettingsButton>
      </div>
    </div>
  )
}
