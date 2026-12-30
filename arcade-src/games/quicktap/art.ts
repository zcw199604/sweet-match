import type { CSSProperties } from 'react'
import blocksUrl from '../../art/quicktap/blocks.webp'
import wideUrl from '../../art/quicktap/bg-wide.webp'
import tallUrl from '../../art/quicktap/bg-tall.webp'

export { blocksUrl, tallUrl }

export const sceneArt = {
  '--qt-scene-wide': `url("${wideUrl}")`,
  '--qt-scene-tall': `url("${tallUrl}")`,
} as CSSProperties

export async function decodeArt(src: string): Promise<HTMLImageElement | null> {
  try {
    const image = new Image()
    image.src = src
    await image.decode()
    return image
  } catch {
    return null
  }
}
