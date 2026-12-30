import { createRoot } from 'react-dom/client'
import { reportScore } from '../reportScore.ts'
import type { SoloHandle, SoloMount, SoloOptions } from '../solo.ts'
import { WordCheckSolo } from './WordCheck.tsx'

/** 单人防误伤审核科：独立 10 题审核冲榜，结算后自动上报成绩到 wordcheck 榜。 */
export const mount: SoloMount = (element: HTMLElement, options: SoloOptions): SoloHandle => {
  let destroyed = false
  let roundKey = 0
  const root = createRoot(element)

  const handleFinish = async (score: number): Promise<string> => {
    const message = await reportScore('wordcheck', score)
    if (!destroyed) options.onNotice(message)
    return message
  }

  const render = () => {
    root.render(
      <WordCheckSolo
        key={roundKey}
        autoStart={roundKey > 0}
        onHud={(text) => { if (!destroyed) options.onHud(text) }}
        onFinish={handleFinish}
      />,
    )
  }

  render()

  return {
    restart() {
      if (destroyed) return
      roundKey += 1
      render()
    },
    destroy() {
      destroyed = true
      root.unmount()
    },
  }
}
