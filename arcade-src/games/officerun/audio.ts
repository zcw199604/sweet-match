/**
 * 工位微练合集：Web Audio API 零外部素材节拍合成器。
 * 改编自 dhjz/office-run (MIT License, Copyright (c) 2026 office-run contributors)。
 */

import type { FootAction } from './exercises.ts'
import type { FootNote, KegelNote, NeckNote, YtwlNote } from './timelines.ts'

export class WorkoutAudio {
  private ctx: AudioContext | null = null
  private output: GainNode | null = null
  private cutoff: number | null = null
  private noiseBuffer: AudioBuffer | null = null
  public muted = false

  public init(): void {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!AC) return
        this.ctx = new AC()
        this.stopScheduled()
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.5))
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
        const d = this.noiseBuffer.getChannelData(0)
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {})
      }
    } catch {
      // 浏览器禁止音频或环境不支持时静默降级，画面仍照常跟练
    }
  }

  public now(): number {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000
  }

  public stopScheduled(): void {
    if (!this.ctx) return
    this.output?.disconnect()
    this.output = this.ctx.createGain()
    this.output.connect(this.ctx.destination)
  }

  public setCutoff(at: number | null): void {
    this.cutoff = at
  }

  private isBeforeCutoff(t: number): boolean {
    return this.cutoff !== null && t < this.cutoff
  }

  public destroy(): void {
    if (!this.ctx) return
    const ctx = this.ctx
    this.ctx = null
    this.output = null
    this.cutoff = null
    this.noiseBuffer = null
    void ctx.close().catch(() => {})
  }

  public playCountdown(num: number, at: number | null = null): void {
    if (this.muted || !this.ctx || !this.output) return
    const t = at === null ? this.ctx.currentTime : at
    if (this.isBeforeCutoff(t)) return
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(num === 1 ? 880 : 660, t)
    g.gain.setValueAtTime(0.45, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17)
    osc.connect(g).connect(this.output)
    osc.start(t)
    osc.stop(t + 0.18)
  }

  public playCountdown321(): void {
    if (this.muted || !this.ctx) return
    const t = this.ctx.currentTime
    this.playCountdown(3, t)
    this.playCountdown(2, t + 1)
    this.playCountdown(1, t + 2)
  }

  public playKick(t: number, gainVal = 0.56, decay = 0.17): void {
    if (this.muted || !this.ctx || !this.output || this.isBeforeCutoff(t)) return
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(148, t)
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.095)
    g.gain.setValueAtTime(gainVal, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + decay)
    osc.connect(g).connect(this.output)
    osc.start(t)
    osc.stop(t + decay + 0.02)
  }

  public playSnare(t: number, gainVal = 0.2, freq = 1400): void {
    if (this.muted || !this.ctx || !this.output || !this.noiseBuffer || this.isBeforeCutoff(t)) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const f = this.ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.setValueAtTime(freq, t)
    f.Q.value = 1.25
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(gainVal, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
    src.connect(f).connect(g).connect(this.output)
    src.start(t)
    src.stop(t + 0.12)
  }

  public playHat(t: number, gainVal = 0.08): void {
    if (this.muted || !this.ctx || !this.output || !this.noiseBuffer || this.isBeforeCutoff(t)) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const f = this.ctx.createBiquadFilter()
    f.type = 'highpass'
    f.frequency.setValueAtTime(7700, t)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(gainVal, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045)
    src.connect(f).connect(g).connect(this.output)
    src.start(t)
    src.stop(t + 0.05)
  }

  public playRoll(tStart: number, duration: number): void {
    if (this.muted || !this.ctx) return
    const hits = 12
    const step = duration / hits
    for (let i = 0; i < hits; i++) {
      const t = tStart + i * step
      const r = i / hits
      this.playSnare(t, 0.09 + r * 0.22, 950 + r * 2200)
      if (i % 2 === 0) this.playKick(t, 0.22 + r * 0.3, 0.14)
    }
  }

  public playComplete(): void {
    const { ctx, output } = this
    if (this.muted || !ctx || !output) return
    const t0 = ctx.currentTime
    ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
      const t = t0 + idx * 0.07
      if (this.isBeforeCutoff(t)) return
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, t)
      g.gain.setValueAtTime(0.16, t)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85)
      osc.connect(g).connect(output)
      osc.start(t)
      osc.stop(t + 0.88)
    })
  }

  public playSoftHoldChord(
    t: number,
    dur: number,
    rootFreq = 261.63,
    fifthFreq = 392.0,
    level = 0.16,
  ): void {
    if (this.muted || !this.ctx || !this.output) return
    const end = t + dur
    const cutoff = this.cutoff
    const resumed = cutoff !== null && t < cutoff
    if (resumed) {
      if (end <= cutoff) return
      t = cutoff
      dur = end - t
    }

    const master = this.ctx.createGain()
    master.gain.setValueAtTime(0.0001, t)
    if (resumed || dur > 1.2) {
      // 保持音量到释放；补播很短时缩短起音。
      const sustain = level * 0.58
      master.gain.linearRampToValueAtTime(level, t + Math.min(0.05, dur * 0.25))
      master.gain.linearRampToValueAtTime(sustain, t + Math.min(0.3, dur * 0.5))
      master.gain.setValueAtTime(sustain, end - Math.min(0.1, dur * 0.25))
    } else {
      master.gain.linearRampToValueAtTime(level, t + 0.05)
      master.gain.setTargetAtTime(level * 0.58, t + 0.09, Math.max(0.18, dur * 0.45))
      master.gain.setValueAtTime(level * 0.48, t + Math.max(0.12, dur - 0.1))
    }
    master.gain.exponentialRampToValueAtTime(0.0001, end + 0.05)
    master.connect(this.output)

    const osc1 = this.ctx.createOscillator()
    const g1 = this.ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(rootFreq * 0.975, t)
    osc1.frequency.exponentialRampToValueAtTime(rootFreq, t + 0.075)
    g1.gain.value = 0.72
    osc1.connect(g1).connect(master)

    const osc2 = this.ctx.createOscillator()
    const g2 = this.ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(fifthFreq * 0.985, t)
    osc2.frequency.exponentialRampToValueAtTime(fifthFreq, t + 0.075)
    g2.gain.value = 0.28
    osc2.connect(g2).connect(master)

    const bell = this.ctx.createOscillator()
    const gBell = this.ctx.createGain()
    bell.type = 'sine'
    bell.frequency.setValueAtTime(rootFreq * 2, t)
    gBell.gain.setValueAtTime(0.16, t)
    gBell.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.24, dur * 0.45))
    bell.connect(gBell).connect(master)

    ;[osc1, osc2, bell].forEach((o) => {
      o.start(t)
      o.stop(end + 0.07)
    })
  }

  public playFootCue(t: number, type: FootAction, isFast = false): void {
    if (this.muted || !this.ctx || !this.output || this.isBeforeCutoff(t)) return
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type === 'B' ? 'triangle' : 'sine'
    const freq = type === 'L' ? 523.25 : type === 'R' ? 659.25 : 440
    osc.frequency.setValueAtTime(freq, t)
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.04)
    g.gain.setValueAtTime(isFast ? 0.12 : 0.16, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + (isFast ? 0.08 : 0.12))
    osc.connect(g).connect(this.output)
    osc.start(t)
    osc.stop(t + 0.13)
  }

  public playQuickPop(t: number): void {
    if (this.muted || !this.ctx || !this.output || this.isBeforeCutoff(t)) return
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(320, t)
    osc.frequency.exponentialRampToValueAtTime(510, t + 0.05)
    g.gain.setValueAtTime(0.15, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11)
    osc.connect(g).connect(this.output)
    osc.start(t)
    osc.stop(t + 0.12)
  }

  public playGentleRelax(t: number): void {
    if (this.muted || !this.ctx || !this.output || this.isBeforeCutoff(t)) return
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(523.25, t)
    osc.frequency.exponentialRampToValueAtTime(440, t + 0.08)
    g.gain.setValueAtTime(0.09, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14)
    osc.connect(g).connect(this.output)
    osc.start(t)
    osc.stop(t + 0.15)
  }

  public playPluck(t: number, freqs: readonly number[], level = 0.15, dur = 0.32): void {
    if (this.muted || !this.ctx || !this.output || this.isBeforeCutoff(t)) return
    const master = this.ctx.createGain()
    master.gain.setValueAtTime(0.0001, t)
    master.gain.linearRampToValueAtTime(level, t + 0.02)
    master.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    master.connect(this.output)

    freqs.forEach((freq, i) => {
      if (!this.ctx) return
      const osc = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      osc.type = i === 0 ? 'triangle' : 'sine'
      osc.frequency.setValueAtTime(freq, t)
      g.gain.value = i === 0 ? 0.48 : 0.28
      osc.connect(g).connect(master)
      osc.start(t)
      osc.stop(t + dur + 0.02)
    })
  }
}

export function scheduleFootAudio(audio: WorkoutAudio, playAt: number, n: FootNote): void {
  audio.playKick(playAt, n.type === 'B' ? 0.68 : 0.54)
  if (n.beatIdx % 2 === 1) audio.playSnare(playAt, n.fast ? 0.2 : 0.25)
  audio.playHat(playAt, 0.09)
  if (!n.fast) audio.playHat(playAt + 60 / 105 / 2, 0.065)
  audio.playFootCue(playAt, n.type, n.fast)
}

export function scheduleKegelAudio(audio: WorkoutAudio, startAudioTime: number, n: KegelNote): void {
  const playAt = startAudioTime + n.time
  audio.playKick(playAt, n.stage === 3 ? 0.64 : 0.54, 0.16)
  audio.playHat(playAt, 0.075)
  if (n.isLong) {
    const root = n.stage === 3 ? 293.66 : 261.63
    const fifth = n.stage === 3 ? 440.0 : 392.0
    audio.playSoftHoldChord(playAt, n.hold, root, fifth, n.stage === 3 ? 0.19 : 0.16)
    audio.playSnare(startAudioTime + n.relaxAt, 0.18, 1350)
    audio.playHat(startAudioTime + n.relaxAt, 0.075)
  } else {
    audio.playQuickPop(playAt)
    audio.playSnare(startAudioTime + n.relaxAt, 0.16, 1650)
  }
}

export function scheduleNeckAudio(audio: WorkoutAudio, startAudioTime: number, n: NeckNote): void {
  const playAt = startAudioTime + n.time
  audio.playKick(playAt, 0.42, 0.15)
  audio.playHat(playAt, 0.06)
  const freqs: Record<NeckNote['pose'], [number, number]> = {
    tiltL: [261.63, 392.0],
    tiltR: [293.66, 440.0],
    turnL: [293.66, 440.0],
    turnR: [329.63, 493.88],
    stretch: [349.23, 523.25],
    nodDown: [261.63, 392.0],
    nodUp: [293.66, 493.88],
  }
  const [root, fifth] = freqs[n.pose]
  audio.playSoftHoldChord(playAt, n.hold, root, fifth, 0.15)
  audio.playGentleRelax(startAudioTime + n.relaxAt)
  audio.playHat(startAudioTime + n.relaxAt, 0.065)
}

export function scheduleYtwlAudio(audio: WorkoutAudio, p0: number, r: YtwlNote): void {
  if (!r.twoStage) {
    const ch = r.letter === 'Y' ? [261.63, 329.63, 392.0] : [293.66, 369.99, 440.0]
    audio.playKick(p0, 0.58)
    audio.playPluck(p0, ch, 0.15, 0.34)
    audio.playHat(p0, 0.075)
    audio.playSnare(p0 + 0.5, 0.17, 1500)
    audio.playKick(p0 + 1.0, 0.44)
    audio.playHat(p0 + 1.0, 0.075)
    audio.playSnare(p0 + 1.5, 0.18, 1380)
  } else {
    const s = r.stepDur ?? 0.8
    const c1 = r.letter === 'W' ? [261.63, 329.63] : [293.66, 349.23]
    const c2 = r.letter === 'W' ? [329.63, 392.0, 493.88] : [349.23, 440.0, 523.25]
    audio.playKick(p0, 0.52)
    audio.playPluck(p0, c1, 0.13, 0.28)
    audio.playHat(p0, 0.075)
    audio.playKick(p0 + s, 0.64)
    audio.playPluck(p0 + s, c2, 0.17, 0.4)
    audio.playHat(p0 + s, 0.085)
    audio.playSnare(p0 + s * 2, 0.19, 1480)
    audio.playHat(p0 + s * 2, 0.065)
    audio.playKick(p0 + s * 3, 0.38)
    audio.playSnare(p0 + s * 3, 0.12, 1150)
  }
}
