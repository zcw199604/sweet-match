import { createRoot } from 'react-dom/client'
import type { SoloMount } from '../solo.ts'
import { OfficeRun } from './OfficeRun.tsx'

export const mount: SoloMount = (element, { onHud }) => {
  const root = createRoot(element)
  let round = 0

  function restart() {
    round++
    render()
  }

  function render() {
    root.render(<OfficeRun key={round} onHud={onHud} />)
  }

  render()
  return { restart, destroy: () => root.unmount() }
}
