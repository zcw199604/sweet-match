import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three'
import {
  makeCanvas,
  paintBelt,
  paintClock,
  paintFloor,
  paintLabel,
  paintMug,
  paintPaper,
  paintPartition,
  paintPoster,
  paintRobotFace,
  paintSign,
  paintWall,
  paintWindow,
  paintWood,
  type Paint,
  type PaperSeal,
} from './textures.ts'
import type {
  OfficeActions,
  OfficeEnding,
  OfficeScene,
  OfficeSceneOptions,
  OfficeStatus,
  OfficeVerdict,
} from './types.ts'

// ---------------------------------------------------------------- 布局常量（单位：米）
const DESK_Y = 0.76
const BELT_Z = -0.33
const BELT_TOP = DESK_Y + 0.05
const QUEUE_X = [-0.44, -0.76, -1.08] as const
const SLOT_X = -1.4
const DOC = new Vector3(0, DESK_Y + 0.004, 0.0)
const STAMP_HOME = new Vector3(0.36, DESK_Y, 0.23)
const BUTTON_HOME = new Vector3(-0.36, DESK_Y, 0.23)
const ROBOT_HOME = new Vector3(0.56, DESK_Y, -0.3)
const ROBOT_TAKEOVER = new Vector3(0, DESK_Y, -0.12)
const SHREDDER = new Vector3(0.77, DESK_Y, 0.0)
const SHRED_SLOT = new Vector3(0.77, DESK_Y + 0.27, -0.02)
const TRAY = new Vector3(-0.64, DESK_Y + 0.012, 0.0)
const CLOCK = new Vector3(0.08, DESK_Y, -0.4)
const BEACON = new Vector3(0.3, DESK_Y, -0.44)
const MUG = new Vector3(0.62, DESK_Y, 0.3)
/** 相机看向的桌面中心与基础朝向（从目标指向相机）。 */
const LOOK = new Vector3(0, DESK_Y, -0.06)
const VIEW_DIR = new Vector3(0, 0.74, 0.67).normalize()
const TRAY_MAX = 8

// ---------------------------------------------------------------- 缓动
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const easeOut = (k: number) => 1 - (1 - k) ** 3
const easeIn = (k: number) => k * k * k
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

interface Tween {
  start: number
  dur: number
  tick: (k: number) => void
  done?: () => void
  started: boolean
}

interface Paper {
  mesh: Mesh
  canvas: HTMLCanvasElement
  texture: CanvasTexture
  material: MeshLambertMaterial
  seed: number
}

interface Particle {
  mesh: Mesh
  vel: Vector3
  spin: Vector3
  born: number
  life: number
  floor: number
}

/** 创建 3D 审核办公室；失败时抛错，由 OfficeStage 降级为 2D。 */
export function createOfficeScene(canvas: HTMLCanvasElement, options: OfficeSceneOptions): OfficeScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(0x1d1a17, 1)

  const scene = new Scene()
  scene.background = new Color(0x1d1a17)
  const camera = new PerspectiveCamera(50, 1, 0.05, 30)

  // 资源登记：卸载时统一释放
  const owned = new Set<{ dispose: () => void }>()
  const own = <T extends { dispose: () => void }>(item: T): T => {
    owned.add(item)
    return item
  }
  const repaintOnFonts: Array<() => void> = []

  const texture = (w: number, h: number, paint: Paint, fontSensitive = false): CanvasTexture => {
    const c = makeCanvas(w, h, paint)
    const t = own(new CanvasTexture(c))
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    if (fontSensitive) {
      repaintOnFonts.push(() => {
        const g = c.getContext('2d')
        if (!g) return
        g.clearRect(0, 0, w, h)
        paint(g, w, h)
        t.needsUpdate = true
      })
    }
    return t
  }
  const lambert = (color: number, extra: Partial<{ map: CanvasTexture; emissive: number; transparent: boolean; opacity: number }> = {}) =>
    own(new MeshLambertMaterial({ color, ...extra }))
  const basic = (color: number, extra: Partial<{ map: CanvasTexture; transparent: boolean; opacity: number; side: typeof DoubleSide }> = {}) =>
    own(new MeshBasicMaterial({ color, ...extra }))
  const geo = <T extends BufferGeometry>(g: T): T => own(g)
  const mesh = (g: BufferGeometry, m: Material | Material[], parent: Object3D = scene) => {
    const result = new Mesh(g, m)
    parent.add(result)
    return result
  }

  // ---------------------------------------------------------------- 灯光
  const hemi = new HemisphereLight(0xfff0d8, 0x3b2f26, 1.5)
  scene.add(hemi)
  const ambient = new AmbientLight(0xffffff, 0.35)
  scene.add(ambient)
  const key = new DirectionalLight(0xfff3e0, 1.6)
  key.position.set(0.8, 3, 2)
  scene.add(key)
  const warm = new PointLight(0xffc27a, 2.2, 4, 1.6)
  warm.position.set(-0.6, 1.6, 0.2)
  scene.add(warm)
  const glow = new PointLight(0x46e08a, 0, 1.4, 2)
  glow.position.set(0, DESK_Y + 0.25, 0.15)
  scene.add(glow)

  // ---------------------------------------------------------------- 房间
  const wallTex = texture(1024, 768, paintWall)
  mesh(geo(new PlaneGeometry(4.2, 2.8)), lambert(0xffffff, { map: wallTex })).position.set(0, 1.4, -1.2)
  const floorTex = texture(256, 256, paintFloor)
  floorTex.wrapS = RepeatWrapping
  floorTex.wrapT = RepeatWrapping
  floorTex.repeat.set(4, 3)
  const floor = mesh(geo(new PlaneGeometry(4.2, 3.6)), lambert(0xffffff, { map: floorTex }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0, 0.4)
  const ceiling = mesh(geo(new PlaneGeometry(4.2, 3.6)), lambert(0x4b4339))
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(0, 2.7, 0.4)
  mesh(geo(new BoxGeometry(1.2, 0.03, 0.3)), basic(0xfff6e2)).position.set(0, 2.68, -0.3)

  const partitionTex = texture(256, 256, paintPartition)
  const partitionMat = lambert(0xffffff, { map: partitionTex })
  for (const side of [-1, 1]) {
    const panel = mesh(geo(new BoxGeometry(0.05, 1.32, 1.9)), partitionMat)
    panel.position.set(side * 1.28, 0.66, -0.25)
  }
  // 左侧隔板上的来件口
  const slot = mesh(geo(new PlaneGeometry(0.42, 0.14)), basic(0x060606))
  slot.rotation.y = Math.PI / 2
  slot.position.set(-1.25, BELT_TOP + 0.05, BELT_Z)
  const slotLabel = mesh(geo(new PlaneGeometry(0.3, 0.075)), lambert(0xffffff, { map: texture(256, 64, paintLabel('来件口', '#c81e2b', '#fff4dc'), true) }))
  slotLabel.rotation.y = Math.PI / 2
  slotLabel.position.set(-1.25, BELT_TOP + 0.19, BELT_Z)

  const sign = mesh(geo(new PlaneGeometry(1.0, 0.3)), lambert(0xffffff, { map: texture(768, 230, paintSign('防误伤审核科', '泡姆 · 第四科室'), true) }))
  sign.position.set(0.45, 1.86, -1.19)
  const win = mesh(geo(new PlaneGeometry(0.95, 0.66)), basic(0xffffff, { map: texture(512, 356, paintWindow) }))
  win.position.set(-0.72, 1.5, -1.19)
  const poster = mesh(geo(new PlaneGeometry(0.34, 0.48)), lambert(0xffffff, { map: texture(256, 362, paintPoster(['误伤一句', '冤枉一人', '漏放一词', '返工一天']), true) }))
  poster.position.set(1.0, 1.32, -1.19)
  poster.rotation.z = 0.03

  // ---------------------------------------------------------------- 工位桌
  const woodTex = texture(512, 256, paintWood)
  const woodTop = lambert(0xffffff, { map: woodTex })
  const woodSide = lambert(0x5e4129)
  const desk = mesh(geo(new BoxGeometry(1.86, 0.05, 0.94)), [woodSide, woodSide, woodTop, woodSide, woodSide, woodSide])
  desk.position.set(0, DESK_Y - 0.025, -0.09)
  for (const [x, z] of [[-0.86, 0.32], [0.86, 0.32], [-0.86, -0.5], [0.86, -0.5]] as const) {
    mesh(geo(new BoxGeometry(0.05, DESK_Y - 0.05, 0.05)), woodSide).position.set(x, (DESK_Y - 0.05) / 2, z)
  }
  const shadowMat = basic(0x000000, { transparent: true, opacity: 0.22 })
  const shadowGeo = geo(new CircleGeometry(1, 24))
  const contactShadow = (x: number, z: number, rx: number, rz: number, parent: Object3D = scene) => {
    const s = mesh(shadowGeo, shadowMat, parent)
    s.rotation.x = -Math.PI / 2
    s.scale.set(rx, rz, 1)
    s.position.set(x, DESK_Y + 0.001, z)
    return s
  }

  // ---------------------------------------------------------------- 传送带
  const beltTex = texture(128, 32, paintBelt)
  beltTex.wrapS = RepeatWrapping
  beltTex.repeat.set(8, 1)
  const beltLen = -0.18 - SLOT_X
  const beltX = (SLOT_X + -0.18) / 2
  const beltFrame = mesh(geo(new BoxGeometry(beltLen, 0.04, 0.36)), lambert(0x3d4247))
  beltFrame.position.set(beltX, BELT_TOP - 0.022, BELT_Z)
  const beltTop = mesh(geo(new PlaneGeometry(beltLen, 0.32)), lambert(0xffffff, { map: beltTex }))
  beltTop.rotation.x = -Math.PI / 2
  beltTop.position.set(beltX, BELT_TOP + 0.0005, BELT_Z)
  for (const x of [-0.24, -1.2]) {
    const roller = mesh(geo(new CylinderGeometry(0.022, 0.022, 0.38, 12)), lambert(0x8a9097))
    roller.position.set(x, BELT_TOP - 0.02, BELT_Z)
    roller.rotation.x = Math.PI / 2
  }
  let beltSpeed = 0

  // ---------------------------------------------------------------- 放行筐
  const trayGroup = new Group()
  trayGroup.position.copy(TRAY)
  scene.add(trayGroup)
  const trayMat = lambert(0x3b7d5c)
  mesh(geo(new BoxGeometry(0.29, 0.012, 0.36)), trayMat, trayGroup).position.y = -0.006
  for (const [w, d, x, z] of [[0.29, 0.012, 0, 0.18], [0.29, 0.012, 0, -0.18], [0.012, 0.36, 0.145, 0], [0.012, 0.36, -0.145, 0]] as const) {
    mesh(geo(new BoxGeometry(w, 0.05, d)), trayMat, trayGroup).position.set(x, 0.02, z)
  }
  const trayLabel = mesh(geo(new PlaneGeometry(0.16, 0.04)), lambert(0xffffff, { map: texture(256, 64, paintLabel('已放行', '#1f7a52', '#ffffff'), true) }), trayGroup)
  trayLabel.position.set(0, 0.024, 0.187)
  contactShadow(TRAY.x, TRAY.z, 0.17, 0.2)

  // ---------------------------------------------------------------- 放行键
  const button = new Group()
  button.position.copy(BUTTON_HOME)
  scene.add(button)
  mesh(geo(new BoxGeometry(0.17, 0.035, 0.15)), lambert(0x26292c), button).position.y = 0.0175
  const capMat = lambert(0x24a165, { emissive: 0x000000 })
  const cap = mesh(geo(new CylinderGeometry(0.048, 0.052, 0.032, 24)), capMat, button)
  cap.position.set(-0.02, 0.05, 0)
  const lampMat = lambert(0x355a45, { emissive: 0x000000 })
  mesh(geo(new SphereGeometry(0.014, 12, 8)), lampMat, button).position.set(0.056, 0.04, -0.04)
  const passLabel = mesh(geo(new PlaneGeometry(0.1, 0.03)), lambert(0xffffff, { map: texture(192, 56, paintLabel('放行', '#26292c', '#7ef0b4'), true) }), button)
  passLabel.rotation.x = -Math.PI / 2
  passLabel.position.set(-0.02, 0.036, 0.055)
  contactShadow(BUTTON_HOME.x, BUTTON_HOME.z, 0.11, 0.1)

  // ---------------------------------------------------------------- 印章
  const stamp = new Group()
  stamp.position.copy(STAMP_HOME)
  scene.add(stamp)
  const stampBodyMat = lambert(0xc81e2b, { emissive: 0x000000 })
  mesh(geo(new BoxGeometry(0.12, 0.038, 0.085)), stampBodyMat, stamp).position.y = 0.024
  mesh(geo(new BoxGeometry(0.124, 0.006, 0.089)), lambert(0x7d0f17), stamp).position.y = 0.003
  const handleMat = lambert(0x6b4429)
  mesh(geo(new CylinderGeometry(0.02, 0.026, 0.1, 16)), handleMat, stamp).position.y = 0.092
  mesh(geo(new SphereGeometry(0.036, 16, 12)), handleMat, stamp).position.y = 0.152
  const stampShadow = contactShadow(STAMP_HOME.x, STAMP_HOME.z, 0.09, 0.07)

  // ---------------------------------------------------------------- 碎纸机
  const shredder = new Group()
  shredder.position.copy(SHREDDER)
  scene.add(shredder)
  mesh(geo(new BoxGeometry(0.24, 0.24, 0.32)), lambert(0x3a3f45), shredder).position.y = 0.12
  mesh(geo(new BoxGeometry(0.25, 0.035, 0.33)), lambert(0x22262a), shredder).position.y = 0.255
  mesh(geo(new BoxGeometry(0.2, 0.004, 0.018)), basic(0x050505), shredder).position.set(0, 0.274, -0.02)
  const shredLabel = mesh(geo(new PlaneGeometry(0.17, 0.045)), lambert(0xffffff, { map: texture(256, 64, paintLabel('碎纸机', '#22262a', '#ffb3b8'), true) }), shredder)
  shredLabel.position.set(0, 0.19, 0.161)
  const shredLamp = lambert(0x502020, { emissive: 0x000000 })
  mesh(geo(new SphereGeometry(0.01, 10, 8)), shredLamp, shredder).position.set(0.09, 0.274, 0.12)

  // ---------------------------------------------------------------- 桌钟
  const clock = new Group()
  clock.position.copy(CLOCK)
  scene.add(clock)
  const clockBody = mesh(geo(new CylinderGeometry(0.09, 0.09, 0.05, 32)), lambert(0xa3141f), clock)
  clockBody.rotation.x = Math.PI / 2 - 0.35
  clockBody.position.y = 0.1
  const clockCanvas = makeCanvas(160, 160, paintClock(0))
  const clockTex = own(new CanvasTexture(clockCanvas))
  clockTex.colorSpace = SRGBColorSpace
  const clockFace = mesh(geo(new CircleGeometry(0.082, 32)), basic(0xffffff, { map: clockTex }), clock)
  clockFace.rotation.x = -0.35
  clockFace.position.set(0, 0.1 + Math.sin(0.35) * 0.026, Math.cos(0.35) * 0.026)
  for (const x of [-0.05, 0.05]) {
    mesh(geo(new SphereGeometry(0.022, 12, 8)), lambert(0xd0a040), clock).position.set(x, 0.19, -0.02)
  }
  mesh(geo(new BoxGeometry(0.11, 0.03, 0.04)), lambert(0x6d0d14), clock).position.set(0, 0.015, 0.0)
  let clockStart = 0
  let clockDuration = 0
  let clockRunning = false
  let clockLastDraw = 0
  const drawClock = (ratio: number) => {
    const g = clockCanvas.getContext('2d')
    if (!g) return
    paintClock(ratio)(g, clockCanvas.width, clockCanvas.height)
    clockTex.needsUpdate = true
  }

  // ---------------------------------------------------------------- 警示灯
  const beacon = new Group()
  beacon.position.copy(BEACON)
  scene.add(beacon)
  mesh(geo(new CylinderGeometry(0.045, 0.05, 0.04, 20)), lambert(0x2a2a2a), beacon).position.y = 0.02
  const domeMat = lambert(0xd8202c, { emissive: 0x220000, transparent: true, opacity: 0.92 })
  const dome = mesh(geo(new SphereGeometry(0.042, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), domeMat, beacon)
  dome.position.y = 0.04
  dome.scale.y = 1.4
  const spin = new Group()
  spin.position.y = 0.07
  beacon.add(spin)
  const spots: SpotLight[] = []
  for (const dir of [1, -1]) {
    const spot = new SpotLight(0xff2020, 0, 5, 0.55, 0.5, 1.2)
    const target = new Object3D()
    target.position.set(dir * 2, 0.2, 0)
    spin.add(spot)
    spin.add(target)
    spot.target = target
    spots.push(spot)
  }
  const alarmLight = new PointLight(0xff2a2a, 0, 3, 1.5)
  alarmLight.position.set(0.3, 1.4, 0)
  scene.add(alarmLight)
  let alarmUntil = 0
  let alarmForever = false

  // ---------------------------------------------------------------- AI 机器人
  const robot = new Group()
  robot.position.copy(ROBOT_HOME)
  scene.add(robot)
  const robotMetal = lambert(0xb9c2c9)
  const robotDark = lambert(0x59636b)
  mesh(geo(new BoxGeometry(0.17, 0.05, 0.13)), robotDark, robot).position.y = 0.025
  mesh(geo(new CylinderGeometry(0.018, 0.018, 0.05, 12)), robotMetal, robot).position.y = 0.075
  const head = new Group()
  head.position.y = 0.16
  robot.add(head)
  mesh(geo(new BoxGeometry(0.19, 0.14, 0.14)), robotMetal, head)
  const faceCanvas = makeCanvas(192, 128, paintRobotFace('calm', false))
  const faceTex = own(new CanvasTexture(faceCanvas))
  faceTex.colorSpace = SRGBColorSpace
  const face = mesh(geo(new PlaneGeometry(0.155, 0.1)), basic(0xffffff, { map: faceTex }), head)
  face.position.z = 0.0705
  mesh(geo(new CylinderGeometry(0.005, 0.005, 0.07, 8)), robotDark, head).position.set(0, 0.105, 0)
  const bulbMat = lambert(0x5ad7ff, { emissive: 0x1a4a5a })
  mesh(geo(new SphereGeometry(0.016, 12, 8)), bulbMat, head).position.set(0, 0.145, 0)
  for (const x of [-0.1, 0.1]) {
    mesh(geo(new BoxGeometry(0.014, 0.06, 0.06)), robotDark, head).position.set(x, 0, 0)
  }
  const robotShadow = contactShadow(0, 0, 0.11, 0.08, robot)
  robotShadow.position.set(0, 0.001, 0)
  const robotBadge = mesh(geo(new PlaneGeometry(0.13, 0.03)), lambert(0xffffff, { map: texture(256, 60, paintLabel('AI 审核 v0.9', '#59636b', '#d8f3ff'), true) }), robot)
  robotBadge.position.set(0, 0.026, 0.0655)
  type Mood = 'calm' | 'angry' | 'happy'
  let baseMood: Mood = 'calm'
  let flashMood: Mood | null = null
  let flashUntil = 0
  let drawnFace = ''
  let nextBlink = 2500
  let blinkUntil = 0
  const drawFace = (mood: Mood, blink: boolean) => {
    const id = `${mood}:${blink}`
    if (id === drawnFace) return
    drawnFace = id
    const g = faceCanvas.getContext('2d')
    if (!g) return
    paintRobotFace(mood, blink)(g, faceCanvas.width, faceCanvas.height)
    faceTex.needsUpdate = true
    const bulb = mood === 'angry' ? 0xff3346 : mood === 'happy' ? 0x5dffb0 : 0x5ad7ff
    bulbMat.color.setHex(bulb)
    bulbMat.emissive.setHex(bulb).multiplyScalar(0.35)
  }

  // ---------------------------------------------------------------- 咖啡杯
  const mug = new Group()
  mug.position.copy(MUG)
  mug.rotation.y = -0.5
  scene.add(mug)
  mesh(geo(new CylinderGeometry(0.04, 0.036, 0.1, 24, 1, true)), lambert(0xffffff, { map: texture(256, 96, paintMug, true) }), mug).position.y = 0.05
  const coffee = mesh(geo(new CircleGeometry(0.038, 20)), lambert(0x4a2c14), mug)
  coffee.rotation.x = -Math.PI / 2
  coffee.position.y = 0.088
  const mugHandle = mesh(geo(new TorusGeometry(0.025, 0.007, 8, 16, Math.PI)), lambert(0xf4f1ea), mug)
  mugHandle.rotation.z = -Math.PI / 2
  mugHandle.position.set(0.044, 0.05, 0)
  contactShadow(MUG.x, MUG.z, 0.05, 0.05)
  const steamMat = basic(0xffffff, { transparent: true, opacity: 0 })
  const steamGeo = geo(new CircleGeometry(0.018, 12))
  const steam = [0, 1, 2].map(() => mesh(steamGeo, steamMat.clone(), mug))
  steam.forEach((s) => own(s.material as Material))

  // ---------------------------------------------------------------- 文件
  const paperGeo = geo(new PlaneGeometry(0.21, 0.297))
  paperGeo.rotateX(-Math.PI / 2)
  let paperSeed = 0
  const papers = new Set<Paper>()
  const makePaper = (x: number, y: number, z: number): Paper => {
    paperSeed += 1
    const c = makeCanvas(256, 362, paintPaper(paperSeed))
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    const material = new MeshLambertMaterial({ color: 0xffffff, map: t })
    const m = new Mesh(paperGeo, material)
    m.position.set(x, y, z)
    scene.add(m)
    const paper: Paper = { mesh: m, canvas: c, texture: t, material, seed: paperSeed }
    papers.add(paper)
    return paper
  }
  const sealPaper = (paper: Paper, seal: PaperSeal) => {
    const g = paper.canvas.getContext('2d')
    if (!g) return
    paintPaper(paper.seed, seal)(g, paper.canvas.width, paper.canvas.height)
    paper.texture.needsUpdate = true
  }
  const dropPaper = (paper: Paper) => {
    if (!papers.delete(paper)) return
    scene.remove(paper.mesh)
    paper.material.dispose()
    paper.texture.dispose()
  }

  const queue: Paper[] = []
  let current: Paper | null = null
  const tray: Paper[] = []
  let desiredQueue = 3

  // ---------------------------------------------------------------- 粒子（碎纸条、金色火花、彩带）
  const particleGeo = geo(new PlaneGeometry(1, 1))
  const particles: Particle[] = []
  const particleMats = {
    strip: basic(0xf3ead6, { side: DoubleSide }),
    gold: basic(0xffcf4a, { side: DoubleSide }),
    confetti: [0xffcf4a, 0xc81e2b, 0xfff4dc, 0x4fd18b].map((c) => basic(c, { side: DoubleSide })),
  }
  const spawnParticle = (mat: Material, pos: Vector3, size: [number, number], vel: Vector3, life: number, floor: number) => {
    const m = mesh(particleGeo, mat)
    m.scale.set(size[0], size[1], 1)
    m.position.copy(pos)
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
    particles.push({
      mesh: m,
      vel,
      spin: new Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
      born: now,
      life,
      floor,
    })
  }
  const clearParticles = () => {
    for (const p of particles) scene.remove(p.mesh)
    particles.length = 0
  }

  // ---------------------------------------------------------------- 补间
  let now = performance.now()
  let tweens: Tween[] = []
  const tween = (delay: number, dur: number, tick: (k: number) => void, done?: () => void) => {
    tweens.push({ start: now + delay, dur: Math.max(1, dur), tick, done, started: false })
  }
  const runTweens = () => {
    const pending: Tween[] = []
    const finished: Tween[] = []
    for (const t of tweens) {
      if (now < t.start) {
        pending.push(t)
        continue
      }
      const k = clamp01((now - t.start) / t.dur)
      t.started = true
      t.tick(k)
      if (k >= 1) finished.push(t)
      else pending.push(t)
    }
    tweens = pending
    for (const t of finished) t.done?.()
  }
  /** 立即跑完某个对象上的全部补间（新事件打断旧演出时用）。 */
  const flushTweens = () => {
    const all = tweens
    tweens = []
    for (const t of all) t.tick(1)
    for (const t of all) t.done?.()
  }

  let shake = 0
  let glowUntil = 0
  let glowPeak = 0

  const pulseGlow = (color: number, peak: number, ms: number) => {
    glow.color.setHex(color)
    glowPeak = peak
    glowUntil = now + ms
  }

  // ---------------------------------------------------------------- 待审队列
  const syncQueue = () => {
    while (queue.length > desiredQueue) {
      const extra = queue.pop()
      if (!extra) break
      const from = extra.mesh.position.x
      tween(0, 300, (k) => { extra.mesh.position.x = lerp(from, SLOT_X, easeIn(k)) }, () => dropPaper(extra))
    }
    while (queue.length < desiredQueue) {
      const i = queue.length
      const p = makePaper(SLOT_X, BELT_TOP + 0.002 + i * 0.0003, BELT_Z)
      p.mesh.rotation.y = (Math.random() - 0.5) * 0.12
      queue.push(p)
      const target = QUEUE_X[i] ?? QUEUE_X[QUEUE_X.length - 1]
      beltSpeed = 1
      tween(i * 90, 420, (k) => { p.mesh.position.x = lerp(SLOT_X, target, easeOut(k)) })
    }
  }

  // ---------------------------------------------------------------- 场景状态
  let ended = false
  let actions: OfficeActions | null = null
  let lastStatus: OfficeStatus | null = null

  const resetRound = () => {
    flushTweens()
    clearParticles()
    for (const p of tray.splice(0)) dropPaper(p)
    if (current) dropPaper(current)
    current = null
    alarmForever = false
    alarmUntil = 0
    ended = false
    robot.position.copy(ROBOT_HOME)
    robot.scale.setScalar(1)
    robot.rotation.y = 0
    flashMood = null
  }

  const applyStatus = (s: OfficeStatus) => {
    lastStatus = s
    baseMood = s.loyalty <= 25 ? 'angry' : 'calm'
    const gold = s.combo >= 5
    stampBodyMat.color.setHex(gold ? 0xd4a020 : 0xc81e2b)
    const remaining = Math.max(0, s.total - s.index - 1)
    const want = Math.min(QUEUE_X.length, remaining)
    if (want !== desiredQueue) {
      desiredQueue = want
      if (!ended) syncQueue()
    }
  }

  const docIn = (durationMs: number) => {
    if (ended) resetRound()
    else flushTweens()
    if (current) dropPaper(current)
    let front = queue.shift()
    if (!front) {
      front = makePaper(SLOT_X, BELT_TOP + 0.002, BELT_Z)
    }
    queue.forEach((p, i) => {
      const from = p.mesh.position.x
      const to = QUEUE_X[i] ?? QUEUE_X[QUEUE_X.length - 1]
      tween(0, 320, (k) => { p.mesh.position.x = lerp(from, to, easeInOut(k)) })
    })
    syncQueue()
    const paper = front
    current = paper
    const start = paper.mesh.position.clone()
    const beltEnd = new Vector3(-0.2, BELT_TOP + 0.004, BELT_Z)
    const rot = (Math.random() - 0.5) * 0.1
    const rot0 = paper.mesh.rotation.y
    beltSpeed = 1
    tween(0, 240, (k) => { paper.mesh.position.lerpVectors(start, beltEnd, easeIn(k)) })
    tween(240, 280, (k) => {
      const e = easeOut(k)
      paper.mesh.position.lerpVectors(beltEnd, DOC, e)
      paper.mesh.position.y += Math.sin(k * Math.PI) * 0.03
      paper.mesh.rotation.y = lerp(rot0, rot, e)
    })
    clockStart = now
    clockDuration = Math.max(1, durationMs)
    clockRunning = true
  }

  const stampDown = (paper: Paper | null, correct: boolean, comboGold: boolean) => {
    const start = STAMP_HOME.clone()
    const target = paper ? paper.mesh.position.clone() : DOC.clone()
    const above = target.clone().add(new Vector3(0, 0.2, 0.02))
    const hit = target.clone().add(new Vector3(0, 0.004, 0.02))
    tween(0, 170, (k) => {
      stamp.position.lerpVectors(start, above, easeOut(k))
      stamp.rotation.z = lerp(0, -0.25, k)
    })
    tween(170, 70, (k) => {
      stamp.position.lerpVectors(above, hit, easeIn(k))
      stamp.rotation.z = lerp(-0.25, 0, k)
    }, () => {
      shake = 0.014
      if (paper) sealPaper(paper, { text: correct ? '拦截' : '误杀', color: '#c81e2b' })
      if (correct && comboGold) {
        for (let i = 0; i < 16; i += 1) {
          const a = (i / 16) * Math.PI * 2
          spawnParticle(particleMats.gold, hit.clone().add(new Vector3(0, 0.01, 0)), [0.012, 0.012],
            new Vector3(Math.cos(a) * 0.9, 0.6 + Math.random() * 0.6, Math.sin(a) * 0.9), 600, DESK_Y + 0.003)
        }
      }
    })
    tween(240, 260, (k) => {
      stamp.position.lerpVectors(hit, start, easeInOut(k))
      stamp.position.y += Math.sin(k * Math.PI) * 0.14
    })
  }

  const shred = (paper: Paper, delay: number) => {
    let from: Vector3 | null = null
    let rot0 = 0
    tween(delay, 260, (k) => {
      if (!from) {
        from = paper.mesh.position.clone()
        rot0 = paper.mesh.rotation.y
      }
      const e = easeInOut(k)
      paper.mesh.position.lerpVectors(from, SHRED_SLOT, e)
      paper.mesh.position.y += Math.sin(k * Math.PI) * 0.12
      paper.mesh.rotation.x = lerp(0, Math.PI / 2 - 0.15, e)
      paper.mesh.rotation.y = lerp(rot0, 0, e)
    })
    tween(delay + 260, 200, (k) => {
      paper.mesh.position.y = SHRED_SLOT.y - k * 0.2
      shredder.position.x = SHREDDER.x + Math.sin(k * 60) * 0.004
      shredLamp.emissive.setHex(k < 1 ? 0xff3030 : 0x000000)
    }, () => {
      shredder.position.x = SHREDDER.x
      dropPaper(paper)
      for (let i = 0; i < 7; i += 1) {
        spawnParticle(particleMats.strip, SHRED_SLOT.clone().add(new Vector3((Math.random() - 0.5) * 0.16, 0.01, 0)), [0.008, 0.05],
          new Vector3((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.5, 0.25 + Math.random() * 0.3), 900, DESK_Y + 0.003)
      }
    })
  }

  const toTray = (paper: Paper, delay: number) => {
    let from: Vector3 | null = null
    tween(delay, 460, (k) => {
      if (!from) from = paper.mesh.position.clone()
      const e = easeInOut(k)
      const slotIndex = tray.indexOf(paper)
      const to = TRAY.clone().add(new Vector3(0, 0.006 + slotIndex * 0.004, 0))
      paper.mesh.position.lerpVectors(from, to, e)
      paper.mesh.position.y += Math.sin(k * Math.PI) * 0.1
    })
    tray.push(paper)
    paper.mesh.rotation.y = (Math.random() - 0.5) * 0.3
    while (tray.length > TRAY_MAX) {
      const old = tray.shift()
      if (old) dropPaper(old)
    }
  }

  const fallOff = (paper: Paper) => {
    const from = DOC.clone()
    const edge = new Vector3(0.05, DESK_Y + 0.004, 0.42)
    tween(0, 280, (k) => { paper.mesh.position.lerpVectors(from, edge, easeIn(k)) })
    tween(280, 520, (k) => {
      paper.mesh.position.set(edge.x + k * 0.1, lerp(edge.y, 0.02, easeIn(k)), edge.z + k * 0.35)
      paper.mesh.rotation.x = lerp(0, 1.2, k)
      paper.mesh.rotation.z = lerp(0, 0.6, k)
    }, () => dropPaper(paper))
  }

  const pressButton = () => {
    tween(0, 110, (k) => { cap.position.y = lerp(0.05, 0.036, k) })
    tween(110, 160, (k) => { cap.position.y = lerp(0.036, 0.05, easeOut(k)) })
  }

  const verdict = (v: OfficeVerdict, correct: boolean) => {
    if (ended) return
    flushTweens()
    clockRunning = false
    const paper = current
    current = null
    const comboGold = (lastStatus?.combo ?? 0) + 1 >= 5
    if (v === 'stamp') {
      stampDown(paper, correct, comboGold)
      if (paper) shred(paper, 520)
    } else if (v === 'pass') {
      pressButton()
      lampMat.emissive.setHex(correct ? 0x3dff8a : 0xff3346)
      tween(0, 700, () => {}, () => lampMat.emissive.setHex(0x000000))
      if (paper) {
        sealPaper(paper, correct ? { text: '放行', color: '#15803d' } : { text: '漏放', color: '#c81e2b' })
        toTray(paper, 200)
      }
    } else if (paper) {
      sealPaper(paper, { text: '超时', color: '#6b6158' })
      fallOff(paper)
    }
    if (correct) {
      pulseGlow(comboGold ? 0xffc83a : 0x46e08a, comboGold ? 3.2 : 2.2, 650)
      flashMood = 'happy'
      flashUntil = now + 700
    } else {
      alarmUntil = now + 1300
      flashMood = 'angry'
      flashUntil = now + 1300
      shake = Math.max(shake, 0.01)
    }
  }

  const finish = (ending: OfficeEnding) => {
    flushTweens()
    clockRunning = false
    if (current) {
      dropPaper(current)
      current = null
    }
    ended = true
    desiredQueue = 0
    for (const p of queue.splice(0)) dropPaper(p)
    if (ending === 'fail') {
      alarmForever = true
      const from = robot.position.clone()
      tween(300, 900, (k) => {
        const e = easeInOut(k)
        robot.position.lerpVectors(from, ROBOT_TAKEOVER, e)
        robot.position.y = DESK_Y + Math.sin(k * Math.PI) * 0.12
        robot.scale.setScalar(lerp(1, 1.5, e))
        robot.rotation.y = lerp(0, -0.15, e)
      })
      flashMood = 'angry'
      flashUntil = Number.POSITIVE_INFINITY
    } else if (ending === 'gold') {
      for (let i = 0; i < 130; i += 1) {
        const mat = particleMats.confetti[i % particleMats.confetti.length]
        const pos = new Vector3((Math.random() - 0.5) * 2.2, 1.9 + Math.random() * 1.2, -0.9 + Math.random() * 1.3)
        const onDesk = Math.abs(pos.x) < 0.9 && pos.z > -0.55 && pos.z < 0.37
        spawnParticle(mat, pos, [0.022, 0.034], new Vector3((Math.random() - 0.5) * 0.2, -0.45 - Math.random() * 0.4, 0), 5200, onDesk ? DESK_Y + 0.003 : 0.01)
      }
      pulseGlow(0xffc83a, 3.5, 2400)
      flashMood = 'happy'
      flashUntil = now + 2400
    } else {
      flashMood = 'happy'
      flashUntil = now + 1200
    }
  }

  const idle = () => {
    resetRound()
    clockRunning = false
    drawClock(0)
    desiredQueue = QUEUE_X.length
    syncQueue()
  }

  // ---------------------------------------------------------------- 相机与视口
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  let width = 1
  let height = 1
  let distance = 1.6
  /** 导出照片时相机略微拉远、抬高，给顶岗机器人留出头顶空间。 */
  let framing = { lift: 0, zoomOut: 1 }
  const viewport = { w: 1, h: 1, freeTop: 0.6, freeBottom: 1 }

  const fitCamera = () => {
    const { w, h } = viewport
    // 桌面带：DOM 审核界面下沿到底部按钮上沿，至少留 140px。
    const bandBottom = Math.min(h, Math.max(viewport.freeBottom, 140))
    const bandTop = Math.max(0, Math.min(viewport.freeTop, bandBottom - 140))
    const centerY = (bandTop + bandBottom) / 2
    // 镜头平移：把桌面中心投到桌面带正中（虚拟画面上下对称，可见窗口是它的上部或下部）。
    const fullH = Math.max(centerY, h - centerY) * 2
    const offsetY = fullH / 2 - centerY
    camera.aspect = w / fullH
    // 水平视场固定约 56°，再按桌宽、桌深算距离：竖屏时相机后退而不是拉大视场。
    const tanH = Math.tan((56 * Math.PI) / 360)
    const tanV = tanH / camera.aspect
    const bandHalf = (bandBottom - bandTop) / fullH
    const span = Math.max(0.84 / camera.aspect, 0.34 / Math.max(0.06, bandHalf))
    distance = Math.min(3.6, Math.max(0.95, span / tanV))
    camera.fov = (Math.atan(tanV) * 360) / Math.PI
    camera.setViewOffset(w, fullH, 0, offsetY, w, h)
    camera.updateProjectionMatrix()
  }

  const placeCamera = () => {
    const look = LOOK.clone()
    look.y += framing.lift
    const base = look.clone().addScaledVector(VIEW_DIR, distance * framing.zoomOut)
    const target = look.clone()
    target.x += pointer.x * 0.05
    target.y += pointer.y * 0.03
    const breathe = Math.sin(now / 2400) * 0.006
    base.y += breathe
    if (shake > 0.0005) {
      base.x += (Math.random() - 0.5) * shake
      base.y += (Math.random() - 0.5) * shake
    }
    camera.position.copy(base)
    camera.lookAt(target)
  }

  // ---------------------------------------------------------------- 交互：指针视差、点击印章/放行键
  const raycaster = new Raycaster()
  const ndc = new Vector2()
  const hitTest = (event: PointerEvent): 'stamp' | 'pass' | null => {
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(ndc, camera)
    const hits = raycaster.intersectObjects([stamp, button], true)
    for (const hit of hits) {
      let o: Object3D | null = hit.object
      while (o) {
        if (o === stamp) return 'stamp'
        if (o === button) return 'pass'
        o = o.parent
      }
    }
    return null
  }
  let hover: 'stamp' | 'pass' | null = null
  const onPointerMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0) return
    pointer.tx = clamp01((event.clientX - rect.left) / rect.width) * 2 - 1
    pointer.ty = -(clamp01((event.clientY - rect.top) / rect.height) * 2 - 1)
    if (event.target !== canvas) {
      hover = null
      return
    }
    const target = hitTest(event)
    hover = target && actions && (target === 'pass' || actions.canStamp) ? target : null
    canvas.style.cursor = hover ? 'pointer' : ''
  }
  const onPointerDown = (event: PointerEvent) => {
    if (!actions) return
    const target = hitTest(event)
    if (target === 'stamp' && actions.canStamp) actions.stamp()
    else if (target === 'pass') actions.pass()
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown)

  // ---------------------------------------------------------------- 渲染循环
  let raf = 0
  let last = performance.now()
  let frameNo = 0
  const up = new Vector3(0, -1, 0)

  const update = (dt: number) => {
    runTweens()

    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4)
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4)
    shake *= Math.pow(0.0008, dt)

    beltSpeed = Math.max(0, beltSpeed - dt * 1.6)
    beltTex.offset.x -= dt * beltSpeed * 1.6

    if (clockRunning) {
      const ratio = clamp01(1 - (now - clockStart) / clockDuration)
      if (now - clockLastDraw > 120) {
        clockLastDraw = now
        drawClock(ratio)
      }
      if (ratio <= 0) clockRunning = false
    }

    // 警示灯
    const alarmOn = alarmForever || now < alarmUntil
    const alarmLevel = alarmOn ? 1 : 0
    spin.rotation.y += dt * (alarmOn ? 9 : 0)
    for (const spot of spots) spot.intensity += ((alarmLevel * 14) - spot.intensity) * Math.min(1, dt * 10)
    alarmLight.intensity += ((alarmOn ? 1.4 + Math.sin(now / 90) * 0.6 : 0) - alarmLight.intensity) * Math.min(1, dt * 10)
    domeMat.emissive.setHex(alarmOn && Math.sin(now / 80) > 0 ? 0xff1a1a : 0x220000)

    // 绿光 / 金光脉冲
    const g = now < glowUntil ? glowPeak * clamp01((glowUntil - now) / 500) : 0
    glow.intensity += (g - glow.intensity) * Math.min(1, dt * 12)

    // 机器人：表情、眨眼、看向指针
    if (now > nextBlink) {
      blinkUntil = now + 130
      nextBlink = now + 2600 + Math.random() * 2600
    }
    const mood: Mood = flashMood && now < flashUntil ? flashMood : baseMood
    if (flashMood && now >= flashUntil) flashMood = null
    drawFace(mood, now < blinkUntil)
    head.rotation.y += ((pointer.x * 0.35) - head.rotation.y) * Math.min(1, dt * 3)
    head.rotation.x += ((-pointer.y * 0.12) - head.rotation.x) * Math.min(1, dt * 3)

    // 悬停高亮
    capMat.emissive.setHex(hover === 'pass' ? 0x0d4a2a : 0x000000)
    stampBodyMat.emissive.setHex(hover === 'stamp' ? 0x4a0a10 : 0x000000)
    stampShadow.position.set(stamp.position.x, DESK_Y + 0.001, stamp.position.z)
    stampShadow.scale.setScalar(Math.max(0.02, 0.09 - (stamp.position.y - DESK_Y) * 0.2))
    stampShadow.scale.z = 1

    // 咖啡热气
    steam.forEach((s, i) => {
      const t = ((now / 2200 + i / 3) % 1)
      s.position.set(Math.sin(t * 6 + i) * 0.012, 0.1 + t * 0.14, 0)
      s.scale.setScalar(0.6 + t * 1.2)
      s.lookAt(camera.position)
      ;(s.material as MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.22
    })

    // 粒子
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i]
      const age = now - p.born
      if (age > p.life) {
        scene.remove(p.mesh)
        particles.splice(i, 1)
        continue
      }
      if (p.mesh.position.y > p.floor) {
        p.vel.addScaledVector(up, dt * (p.life > 3000 ? 0.15 : 2.4))
        p.mesh.position.addScaledVector(p.vel, dt)
        p.mesh.rotation.x += p.spin.x * dt
        p.mesh.rotation.y += p.spin.y * dt
        if (p.mesh.position.y <= p.floor) {
          p.mesh.position.y = p.floor
          p.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * 6)
        }
      }
    }

    placeCamera()
  }

  const frame = (time: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (time - last) / 1000)
    last = time
    now = time
    frameNo += 1
    const busy = tweens.length > 0 || particles.length > 0 || clockRunning || alarmForever || now < alarmUntil || shake > 0.001
    if (!busy && frameNo % 2 === 1) return
    update(busy ? dt : dt * 2)
    renderer.render(scene, camera)
  }

  const setActive = (active: boolean) => {
    if (active && !raf) {
      last = performance.now()
      raf = requestAnimationFrame(frame)
    } else if (!active && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    }
  }

  const onLost = (event: Event) => {
    event.preventDefault()
    setActive(false)
    options.onLost()
  }
  canvas.addEventListener('webglcontextlost', onLost)

  void document.fonts?.ready.then(() => {
    for (const repaint of repaintOnFonts) repaint()
  }).catch(() => {})

  drawClock(0)
  drawFace('calm', false)
  syncQueue()
  flushTweens()

  return {
    docIn,
    verdict,
    status: applyStatus,
    finish,
    idle,
    setActions(next) {
      actions = next
      if (!next) hover = null
    },
    resize(w, h, freeTop, freeBottom) {
      width = Math.max(1, Math.round(w))
      height = Math.max(1, Math.round(h))
      viewport.w = width
      viewport.h = height
      viewport.freeTop = freeTop
      viewport.freeBottom = freeBottom
      // 结算页内容很长时画布会很高：限制总像素，避免占用过多显存。
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(2_400_000 / (width * height)))
      renderer.setPixelRatio(Math.max(0.5, ratio))
      renderer.setSize(width, height, false)
      fitCamera()
      placeCamera()
      renderer.render(scene, camera)
    },
    setActive,
    snapshot(w, h) {
      // 同一任务内临时换尺寸渲染、拷出、再恢复，屏幕上不会闪。
      const saved = { ...viewport }
      const savedRatio = renderer.getPixelRatio()
      renderer.setPixelRatio(1)
      renderer.setSize(w, h, false)
      viewport.w = w
      viewport.h = h
      viewport.freeTop = 0
      viewport.freeBottom = h
      framing = { lift: 0.05, zoomOut: 1.12 }
      fitCamera()
      placeCamera()
      renderer.render(scene, camera)
      const out = makeCanvas(w, h, (g) => g.drawImage(renderer.domElement, 0, 0, w, h))
      Object.assign(viewport, saved)
      framing = { lift: 0, zoomOut: 1 }
      renderer.setPixelRatio(savedRatio)
      renderer.setSize(saved.w, saved.h, false)
      fitCamera()
      placeCamera()
      renderer.render(scene, camera)
      return out
    },
    dispose() {
      setActive(false)
      window.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.style.cursor = ''
      tweens = []
      clearParticles()
      for (const p of [...papers]) dropPaper(p)
      for (const item of owned) item.dispose()
      owned.clear()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
