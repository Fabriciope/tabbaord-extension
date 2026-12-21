import { isExtension } from '../shared/storage'
import { safeUrl } from '../shared/validate'

/**
 * Favicon via API nativa do Chrome (permissão "favicon"): usa o cache de ícones do próprio
 * navegador, sem nenhuma requisição a serviços externos. Fora da extensão devolve null
 * (a UI mostra um avatar com a inicial).
 */
export function faviconUrl(pageUrl: string, size = 32): string | null {
  if (!isExtension) {
    // Só em `npm run dev` (fora da extensão), para prototipar e gerar as capturas da loja.
    // Removido do build de produção (import.meta.env.DEV = false).
    if (import.meta.env.DEV) return `https://www.google.com/s2/favicons?domain=${hostname(pageUrl)}&sz=${size}`
    return null
  }
  const u = new URL(chrome.runtime.getURL('/_favicon/'))
  u.searchParams.set('pageUrl', pageUrl)
  u.searchParams.set('size', String(size))
  return u.toString()
}

export function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Normaliza o que o usuário digitou ("github.com" → "https://github.com"). */
export function normalizeUrl(input: string): string | null {
  const s = input.trim()
  if (!s) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`
  // Só esquemas seguros (http, https, ftp, file): bloqueia javascript:, data: etc.
  return safeUrl(withScheme)
}
