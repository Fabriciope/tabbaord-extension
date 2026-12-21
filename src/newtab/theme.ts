import { useEffect, useState } from 'react'
import { kv } from '../shared/storage'
import type { Settings, Wallpaper } from '../shared/types'
import { isHexColor, isSafeImageDataUrl } from '../shared/validate'

/** Só aceita a imagem de fundo se for um data URL de imagem bem-formado (vai para CSS `url()`). */
function validWallpaper(v: unknown): Wallpaper | null {
  const w = v as Partial<Wallpaper> | undefined
  return w && isSafeImageDataUrl(w.dataUrl) && isHexColor(w.accent) ? { dataUrl: w.dataUrl, accent: w.accent } : null
}

/** Fundos prontos feitos só com CSS (sem imagens de terceiros). */
export const PRESETS: Record<string, { name: string; accent: string; css: string }> = {
  // Cores da identidade visual (coral → violeta, ver docs/BRAND.md)
  aurora: {
    name: 'Aurora',
    accent: '#ff5a5f',
    css: 'radial-gradient(ellipse 50% 55% at 28% 32%, rgb(255 90 95 / 0.55), transparent 70%), radial-gradient(ellipse 55% 60% at 74% 68%, rgb(124 58 237 / 0.6), transparent 70%), linear-gradient(160deg, #1c1026 0%, #0a0710 100%)',
  },
  crimson: {
    name: 'Carmesim',
    accent: '#e11d2e',
    css: 'radial-gradient(ellipse 60% 70% at 50% 55%, #b3121d 0%, #5c0710 38%, #1a0204 72%, #070102 100%)',
  },
  aurum: {
    name: 'Áureo',
    accent: '#f5a524',
    css: 'radial-gradient(circle at 50% 42%, #f8c35b 0%, #9a6a1c 12%, #3a3a44 34%, #1b1c22 70%, #0c0c10 100%)',
  },
  dusk: {
    name: 'Crepúsculo',
    accent: '#ef4444',
    css: 'radial-gradient(circle at 50% 45%, #dc2626 0%, #dc2626 16%, #7c2d12 17%, #a16207 45%, #3f2a12 75%, #120c06 100%)',
  },
  abyss: {
    name: 'Abismo',
    accent: '#8b5cf6',
    css: 'radial-gradient(ellipse 70% 60% at 50% 40%, #4c1d95 0%, #1e1b4b 45%, #0b0a1a 80%, #050409 100%)',
  },
  forest: {
    name: 'Floresta',
    accent: '#22c55e',
    css: 'radial-gradient(ellipse 70% 60% at 50% 65%, #14532d 0%, #0b2a19 45%, #050f0a 85%)',
  },
  graphite: {
    name: 'Grafite',
    accent: '#60a5fa',
    css: 'linear-gradient(160deg, #27272a 0%, #18181b 50%, #09090b 100%)',
  },
}

/** Lê a imagem de fundo personalizada e acompanha alterações. */
export function useWallpaperImage() {
  // undefined = ainda carregando (a tela espera para não piscar com a cor padrão)
  const [wp, setWp] = useState<Wallpaper | null | undefined>(undefined)
  useEffect(() => {
    void kv.get('wallpaper').then((w) => setWp(validWallpaper(w)))
    return kv.subscribe((ch) => {
      if ('wallpaper' in ch) setWp(validWallpaper(ch.wallpaper))
    })
  }, [])
  return wp
}

export function resolveTheme(settings: Settings, image: Wallpaper | null) {
  const custom = settings.wallpaper === 'custom' && image && isSafeImageDataUrl(image.dataUrl)
  const preset = Object.hasOwn(PRESETS, settings.wallpaper) ? PRESETS[settings.wallpaper] : PRESETS.aurora
  const accent = isHexColor(settings.accent) ? settings.accent : custom ? image.accent : preset.accent
  return {
    background: custom ? `center / cover no-repeat url("${image.dataUrl}")` : preset.css,
    accent: isHexColor(accent) ? accent : preset.accent,
  }
}

/** Reduz a imagem (máx. 2560px, JPEG) para caber bem no storage. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024

export async function loadImageFile(file: File): Promise<{ dataUrl: string; accent: string }> {
  if (!file.type.startsWith('image/') || file.size > MAX_IMAGE_BYTES) throw new Error('Imagem inválida ou grande demais')
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 2560 / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), accent: extractAccent(bitmap) }
}

/**
 * Cor de destaque da imagem: agrupa os pixels por matiz (12 faixas), pesando por
 * saturação × brilho, e devolve a média da faixa dominante.
 */
export function extractAccent(img: CanvasImageSource): string {
  const c = document.createElement('canvas')
  c.width = c.height = 48
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, 48, 48)
  const data = ctx.getImageData(0, 0, 48, 48).data
  const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }))
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    const d = max - min
    if (max < 0.3 || d < 0.2) continue // ignora pretos, cinzas e tons apagados
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h = (h * 60 + 360) % 360
    const w = d * d * d // croma³: uma área pequena e viva vence uma grande e apagada
    const bin = bins[Math.floor(h / 30)]
    bin.w += w; bin.r += data[i] * w; bin.g += data[i + 1] * w; bin.b += data[i + 2] * w
  }
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a))
  if (!best.w) return '#60a5fa'
  let [r, g, b] = [best.r, best.g, best.b].map((v) => v / best.w)
  // Garante brilho suficiente para servir de destaque sobre fundo escuro.
  const peak = Math.max(r, g, b)
  if (peak < 170) [r, g, b] = [r, g, b].map((v) => (v * 170) / peak)
  const hex = (v: number) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}
