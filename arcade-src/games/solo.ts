import { connectScore } from './reportScore.ts'

export interface SoloHandle { restart(): void; destroy(): void }
export interface SoloOptions { onHud(text: string): void; onNotice(text: string): void }
export type SoloMount = (element: HTMLElement, options: SoloOptions) => SoloHandle

/** 把 AnonChat 的挂载约定转成本站 KIT_GAMES 的（onHud / onResult）。成绩提示游戏自己会显示，不另占一行。 */
export function kitMount(mount: SoloMount) {
  return (element: HTMLElement, { onHud = () => {}, onResult }: { onHud?: (text: string) => void; onResult?: (board: string, score: number) => Promise<string> } = {}) => {
    connectScore(onResult)
    return mount(element, { onHud, onNotice() {} })
  }
}
