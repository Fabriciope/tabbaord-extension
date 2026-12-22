/**
 * Foco do teclado ao abrir a Nova Aba.
 *
 * O Chrome sempre entrega o foco à barra de endereço quando abre uma Nova Aba de extensão, e a página
 * não consegue tomá-lo com element.focus(). Reabrir a página na mesma aba (chrome.tabs.update) não
 * resolve: o Chrome mantém o foco na barra. O que funciona é criar uma aba nova já com a URL da página
 * (como "abrir link em nova aba", o Chrome foca o conteúdo) no mesmo lugar e fechar a original.
 *
 * Efeitos colaterais: a barra de endereço mostra a URL da extensão (chrome-extension://…/newtab.html?focus)
 * e a aba é trocada por uma nova (sem histórico, então não há "voltar" preso). Por isso é uma preferência.
 */
import { isExtension } from '../shared/storage'

export const FOCUS_PARAM = 'focus'

export const isFocusedLoad = () => new URLSearchParams(location.search).has(FOCUS_PARAM)

let attempted = false

/** Troca a aba atual por uma nova já com a página, para o foco ir ao conteúdo. Devolve true se trocou. */
export async function moveFocusFromOmnibox(): Promise<boolean> {
  // Só na carga inicial da Nova Aba, se a página ainda não tem o foco (ou seja, ele está na barra de endereço).
  if (attempted || !isExtension || isFocusedLoad() || document.hasFocus()) return false
  attempted = true
  const tab = await chrome.tabs.getCurrent()
  if (tab?.id === undefined || tab.pinned) return false
  try {
    await chrome.tabs.create({
      url: chrome.runtime.getURL(`newtab.html?${FOCUS_PARAM}`),
      index: tab.index,
      windowId: tab.windowId,
      active: true,
    })
    await chrome.tabs.remove(tab.id)
    return true
  } catch {
    return false
  }
}
