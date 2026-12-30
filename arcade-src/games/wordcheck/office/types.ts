/** 3D 办公室与 React 之间的事件接口。纯类型，不引 three，主站与子站逐字节一致。 */

export type OfficeVerdict = 'stamp' | 'pass' | 'timeout'

export type OfficeEnding = 'gold' | 'fail' | 'normal'

export interface OfficeStatus {
  loyalty: number
  combo: number
  index: number
  total: number
}

/** 3D 印章、放行键被点击时的回调；与 DOM 按钮走同一个 commit。 */
export interface OfficeActions {
  canStamp: boolean
  stamp: () => void
  pass: () => void
}

/** React 侧调用的演出接口；场景未就绪或已降级时为空操作。 */
export interface OfficeFx {
  /** 新文件来件，桌钟从 durationMs 开始倒数。 */
  docIn(durationMs: number): void
  /** 提交瞬间调用，演出在 950ms 反馈期内完成。 */
  verdict(verdict: OfficeVerdict, correct: boolean): void
  status(status: OfficeStatus): void
  finish(ending: OfficeEnding): void
  idle(): void
  setActions(actions: OfficeActions | null): void
  /** 按指定尺寸拍一张桌面现场（用于导出鉴定书图片）；不支持时返回 null。 */
  snapshot(width: number, height: number): HTMLCanvasElement | null
}

export interface OfficeScene extends OfficeFx {
  /**
   * freeTop / freeBottom：画布里没被 DOM 审核界面挡住的「桌面带」上下沿（像素，相对画布顶部）。
   * 桌面演出放在这条带里。
   */
  resize(width: number, height: number, freeTop: number, freeBottom: number): void
  /** 离屏或页面隐藏时暂停渲染。 */
  setActive(active: boolean): void
  dispose(): void
}

export interface OfficeSceneOptions {
  /** WebGL 上下文丢失时回调，外层据此降级为 2D。 */
  onLost: () => void
}

export type OfficeSceneFactory = (canvas: HTMLCanvasElement, options: OfficeSceneOptions) => OfficeScene
