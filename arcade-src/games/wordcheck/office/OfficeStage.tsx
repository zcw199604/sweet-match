import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { canUseOffice, createProxy, OfficeContext } from './fx.ts'
import type { OfficeScene, OfficeSceneFactory } from './types.ts'

const loadDefaultScene = (): Promise<OfficeSceneFactory> =>
  import('./scene.ts').then((mod) => mod.createOfficeScene)

interface OfficeStageProps {
  children: ReactNode
  /** 测试注入：替代动态加载 three 场景。 */
  loadScene?: () => Promise<OfficeSceneFactory>
  /** 测试注入：跳过环境探测，直接启用。 */
  force?: boolean
}

/** 3D 办公室舞台：three.js 场景铺底，原有 DOM 审核界面叠在上方；不支持时保持 2D。 */
export function OfficeStage({ children, loadScene = loadDefaultScene, force = false }: OfficeStageProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<'off' | '3d'>('off')
  const proxy = useMemo(() => createProxy(), [])
  const loaderRef = useRef(loadScene)

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    if (!force && !canUseOffice(wrap)) return

    let disposed = false
    let scene: OfficeScene | null = null
    let resizeObserver: ResizeObserver | null = null
    let intersection: IntersectionObserver | null = null
    let visible = true

    const syncActive = () => scene?.setActive(visible && document.visibilityState !== 'hidden')
    const teardown = () => {
      resizeObserver?.disconnect()
      intersection?.disconnect()
      document.removeEventListener('visibilitychange', syncActive)
      proxy.attach(null)
      const current = scene
      scene = null
      current?.dispose()
    }
    const fallback = () => {
      teardown()
      if (!disposed) setMode('off')
    }

    void loaderRef.current().then((factory) => {
      if (disposed) return
      try {
        scene = factory(canvas, { onLost: fallback })
      } catch {
        fallback()
        return
      }
      const ui = wrap.querySelector<HTMLElement>('.wc-office-ui')
      const fit = () => {
        const rect = canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        // 结算页：鉴定书下方的「工位现场」窗口；答题中：文件纸下沿到底部按钮之间。
        const endStage = ui?.querySelector('.wc-end-stage')
        if (endStage) {
          const box = endStage.getBoundingClientRect()
          scene?.resize(rect.width, rect.height, box.top - rect.top, box.bottom - rect.top)
          return
        }
        const card = ui?.querySelector('.wc-paper') ?? ui?.firstElementChild
        const freeTop = card ? card.getBoundingClientRect().bottom - rect.top : rect.height * 0.6
        const controls = ui?.querySelector('.wc-controls')
        const controlsTop = controls ? controls.getBoundingClientRect().top - rect.top : rect.height
        const freeBottom = controlsTop > freeTop ? controlsTop : rect.height
        scene?.resize(rect.width, rect.height, freeTop, freeBottom)
      }
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(fit)
        resizeObserver.observe(canvas)
        if (ui?.firstElementChild) resizeObserver.observe(ui.firstElementChild)
      }
      if (typeof IntersectionObserver !== 'undefined') {
        intersection = new IntersectionObserver((entries) => {
          visible = entries.some((entry) => entry.isIntersecting)
          syncActive()
        })
        intersection.observe(wrap)
      }
      document.addEventListener('visibilitychange', syncActive)
      setMode('3d')
      fit()
      syncActive()
      proxy.attach(scene)
    }, () => {
      if (!disposed) setMode('off')
    })

    return () => {
      disposed = true
      teardown()
    }
  }, [force, proxy])

  return (
    <OfficeContext.Provider value={proxy.fx}>
      <div ref={wrapRef} className="wc-office" data-office={mode}>
        <canvas ref={canvasRef} className="wc-office-canvas" aria-hidden="true" />
        <div className="wc-office-ui">{children}</div>
      </div>
    </OfficeContext.Provider>
  )
}
