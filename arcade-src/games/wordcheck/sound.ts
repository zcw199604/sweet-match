/** Web Audio API 轻量合成音效：不依赖任何外部音频文件，静默失败不影响游玩。 */

let ctx: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    try {
      ctx = new Ctor()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return ctx
}

export function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, endFreq?: number, delay = 0) {
  const ac = audio()
  if (!ac) return
  try {
    const t = ac.currentTime + delay
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + dur)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(g).connect(ac.destination)
    osc.start(t)
    osc.stop(t + dur + 0.01)
  } catch {
    // 忽略浏览器音频策略异常
  }
}

export function playTap(): void {
  tone(520, 0.045, 'triangle', 0.07, 680)
}

export function playStamp(): void {
  tone(170, 0.11, 'square', 0.14, 65)
  tone(95, 0.14, 'sine', 0.16, 48, 0.02)
}

export function playGood(combo: number): void {
  const pitch = 1 + Math.min(combo, 10) * 0.045
  tone(780 * pitch, 0.1, 'sine', 0.11)
  tone(1170 * pitch, 0.16, 'sine', 0.11, undefined, 0.08)
}

export function playAlarm(): void {
  tone(420, 0.14, 'sawtooth', 0.08, 300)
  tone(360, 0.18, 'sawtooth', 0.08, 220, 0.15)
}
