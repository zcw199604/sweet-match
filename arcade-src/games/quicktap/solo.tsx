import { createRoot } from 'react-dom/client'
import type { SoloMount } from '../solo.ts'
import { QuickTap } from './QuickTap.tsx'

export const mount: SoloMount = (element, { onHud }) => {
  const root = createRoot(element)
  let round = 0

  function restart() {
    round++
    render()
  }

  function render() {
    root.render(<QuickTap key={round} autoStart={round > 0} onHud={onHud} onRestart={restart} />)
  }

  render()
  return { restart, destroy: () => root.unmount() }
}
