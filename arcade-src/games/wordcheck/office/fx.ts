import { createContext, useContext } from 'react'
import type {
  OfficeActions,
  OfficeEnding,
  OfficeFx,
  OfficeScene,
  OfficeStatus,
  OfficeVerdict,
} from './types.ts'

const NOOP_FX: OfficeFx = {
  docIn() {},
  verdict() {},
  status() {},
  finish() {},
  idle() {},
  setActions() {},
  snapshot() {
    return null
  },
}

export const OfficeContext = createContext<OfficeFx>(NOOP_FX)

/** 取当前 3D 办公室的演出接口；不在 OfficeStage 内时返回空操作。 */
export function useOfficeFx(): OfficeFx {
  return useContext(OfficeContext)
}

/** 能否启用 3D：不在聊天内嵌面板、未要求减少动效、浏览器支持 WebGL。 */
export function canUseOffice(element: HTMLElement): boolean {
  if (element.closest('.online-embed')) return false
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  if (typeof window.WebGLRenderingContext === 'undefined') return false
  try {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

type DocState = { durationMs: number; startedAt: number; open: boolean }
type PhaseState = { kind: 'idle' } | { kind: 'finish'; ending: OfficeEnding } | { kind: 'play' }

/**
 * 记住最近一次状态的代理：场景异步加载完成前的调用不会丢，就绪后按最新状态补发一次。
 */
export function createProxy() {
  let scene: OfficeScene | null = null
  let status: OfficeStatus | null = null
  let actions: OfficeActions | null = null
  let doc: DocState | null = null
  let phase: PhaseState = { kind: 'idle' }

  const fx: OfficeFx = {
    docIn(durationMs) {
      phase = { kind: 'play' }
      doc = { durationMs, startedAt: performance.now(), open: true }
      scene?.docIn(durationMs)
    },
    verdict(verdict: OfficeVerdict, correct: boolean) {
      if (doc) doc.open = false
      scene?.verdict(verdict, correct)
    },
    status(next) {
      status = next
      scene?.status(next)
    },
    finish(ending) {
      phase = { kind: 'finish', ending }
      doc = null
      scene?.finish(ending)
    },
    idle() {
      phase = { kind: 'idle' }
      doc = null
      scene?.idle()
    },
    setActions(next) {
      actions = next
      scene?.setActions(next)
    },
    snapshot(width, height) {
      try {
        return scene?.snapshot(width, height) ?? null
      } catch {
        return null
      }
    },
  }

  const attach = (next: OfficeScene | null) => {
    scene = next
    if (!next) return
    if (status) next.status(status)
    next.setActions(actions)
    if (phase.kind === 'finish') next.finish(phase.ending)
    else if (phase.kind === 'idle') next.idle()
    else if (doc?.open) {
      const left = doc.durationMs - (performance.now() - doc.startedAt)
      if (left > 0) next.docIn(left)
    }
  }

  return { fx, attach }
}
