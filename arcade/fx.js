export const unit = (p) => Math.max(0, Math.min(1, p))
export const mix = (a, b, p) => a + (b - a) * p
export const easeOut = (p) => 1 - (1 - p) ** 3
export const spring = (p) => {
  const t = p - 1
  return 1 + t * t * (2.65 * t + 1.65)
}

export function rollingNumber() {
  let from = 0
  let target = 0
  let start = -Infinity
  const value = (now) => mix(from, target, easeOut(unit((now - start) / 280)))
  return {
    value,
    set(next, now) {
      from = value(now)
      target = next
      start = now
    },
    reset() { from = target = 0; start = -Infinity },
    moving: (now) => target !== from && now < start + 280,
  }
}

const LIMIT = 120
const JADE = ['#247961', '#62b993', '#b5dfb4', '#fff8d2']
const GOLD = ['#fff6b6', '#f9cd70', '#c98436', '#ffe48e']

export function createFx(reduced) {
  const pool = Array.from({ length: LIMIT }, () => ({}))
  const samples = new Float64Array(60)
  let count = 0
  let sampled = 0
  let total = 0
  let degraded = false

  function remove(index) {
    const p = pool[index]
    pool[index] = pool[--count]
    pool[count] = p
  }

  function emit(x, y, amount, now, kind, { intensity = 1, group, pigment, spread = 0, powder = 0 } = {}) {
    if (reduced()) return
    const cap = degraded ? LIMIT / 2 : LIMIT
    const rain = kind === 'rain'
    for (let i = 0; i < amount; i++) {
      if (count >= cap) {
        if (!group || kind === 'sparks') break
        const oldest = pool.findIndex((p, index) => index < count && p.group !== group && p.kind !== 'rain')
        if (oldest < 0) break
        remove(oldest)
      }
      const p = pool[count++]
      const fan = Math.random() * Math.PI * 2
      const juice = kind === 'juice'
      const shard = kind === 'shards' && i < amount - powder
      const speed = juice ? (50 + Math.random() * 120) * intensity : shard ? 82 + Math.random() * (115 + intensity * 14) : 30 + Math.random() * 93
      Object.assign(p, {
        group, kind, shard,
        x: x + (Math.random() - .5) * spread,
        y: y + (rain ? Math.random() * 66 - 55 : 0),
        vx: rain ? Math.cos(fan) * 26 : Math.cos(fan) * speed,
        vy: rain ? 43 + Math.random() * 75 : Math.sin(fan) * speed * .78 - 52,
        gravity: rain ? 265 : shard ? 535 : 230,
        size: (shard ? 2.4 : 1.1) + Math.random() * (shard ? 5.3 : 2.5),
        spin: (Math.random() - .5) * (shard ? 33 : 19),
        angle: fan,
        color: juice ? pigment[i % pigment.length] : shard ? (i % 3 === 0 && pigment ? pigment : JADE[i % JADE.length]) : GOLD[i % GOLD.length],
        start: now + (rain ? Math.random() * 410 : 0),
        life: juice ? 360 + Math.random() * 320 : rain ? 1300 + Math.random() * 390 : shard ? 530 + Math.random() * 150 : 260 + Math.random() * 310,
      })
    }
  }

  return {
    burst(x, y, amount, now, options) { emit(x, y, amount, now, 'shards', options) },
    juice(x, y, amount, now, options) { emit(x, y, amount, now, 'juice', options) },
    sparks(x, y, amount, now, group) { emit(x, y, amount, now, 'sparks', { group }) },
    rain(x, y, amount, now, spread) { emit(x, y, amount, now, 'rain', { group: 'rain', spread }) },
    drop(group) {
      for (let i = count - 1; i >= 0; i--) if (pool[i].group === group) remove(i)
    },
    draw(ctx, now) {
      if (reduced()) count = 0
      for (let i = 0; i < count; i++) {
        const p = pool[i]
        const age = now - p.start
        if (age >= p.life) {
          remove(i--)
          continue
        }
        if (age < 0) continue
        const t = age / 1000
        ctx.save()
        ctx.globalAlpha *= Math.min(1, (1 - age / p.life) * 2.3)
        ctx.translate(p.x + p.vx * t, p.y + p.vy * t + .5 * p.gravity * t * t)
        ctx.rotate(p.angle + p.spin * t)
        ctx.fillStyle = p.color
        if (p.kind === 'juice') {
          ctx.beginPath()
          ctx.ellipse(0, 0, p.size * 1.6, p.size, 0, 0, 2 * Math.PI)
          ctx.fill()
        } else if (p.shard) {
          ctx.beginPath()
          ctx.moveTo(-p.size, -1)
          ctx.lineTo(p.size * .4, -p.size * .8)
          ctx.lineTo(p.size, p.size * .6)
          ctx.lineTo(-p.size * .2, p.size * .9)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = '#e6ffdcaa'
          ctx.fillRect(-p.size * .45, -1, p.size, .8)
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * .65)
        }
        ctx.restore()
      }
      return count > 0
    },
    sample(ms) {
      const index = sampled++ % samples.length
      total += ms - samples[index]
      samples[index] = ms
      if (!degraded && sampled >= samples.length && total / samples.length > 12) {
        degraded = true
        count = Math.min(count, LIMIT / 2)
      }
    },
    stats() { return { particles: count, averageDrawMs: total / Math.min(sampled || 1, 60), degraded } },
    clear() { count = 0 },
    reset() { count = sampled = total = 0; samples.fill(0); degraded = false },
  }
}

// 按长度而非拐点推进，转角两侧的光带速度才一致。
export function trail(points) {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  return (p) => {
    let d = unit(p) * total
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i] && d <= lengths[i]) {
        const f = d / lengths[i]
        return [mix(points[i][0], points[i + 1][0], f), mix(points[i][1], points[i + 1][1], f)]
      }
      d -= lengths[i]
    }
    return points.at(-1)
  }
}

export function lightRibbon(ctx, at, age, intensity) {
  const head = unit(age / 200)
  if (!head || age >= 350) return
  const fade = 1 - unit((age - 200) / 150)
  const width = 6.4 + intensity * .65
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  function stroke(from, to, size, color, alpha) {
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const [x, y] = at(mix(from, to, i / 24))
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.globalAlpha = alpha * fade
    ctx.lineWidth = size
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const tail = age >= 200 ? 0 : Math.max(0, head - .54)
  ctx.shadowColor = '#ffbb48'
  ctx.shadowBlur = 15 + intensity
  stroke(0, head, width + 10, '#f4a840', .27)
  stroke(tail, head, width + 2, '#ffcb62', .76)
  ctx.shadowBlur = 0
  stroke(0, head, width * .48, '#ffe29b', .62)
  stroke(tail, head, width * .47, '#fff8dc', .96)
  if (age < 200) {
    const [x, y] = at(head)
    ctx.globalAlpha = .93
    ctx.fillStyle = '#fffef1'
    ctx.beginPath()
    ctx.arc(x, y, width * .55, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function goldRing(ctx, x, y, p, radius, width = 3) {
  if (p <= 0 || p >= 1) return
  const r = radius * (.12 + .88 * easeOut(p))
  const half = Math.min(r * .85, width * 2.55 * (1 - p * .72))
  const band = ctx.createRadialGradient(x, y, r - half, x, y, r + half)
  band.addColorStop(0, '#e5a03300')
  band.addColorStop(.27, '#ecac4590')
  band.addColorStop(.43, '#fff4c5ef')
  band.addColorStop(.53, '#ffe29fdf')
  band.addColorStop(.73, '#ffbe595f')
  band.addColorStop(1, '#e5a03300')
  ctx.save()
  ctx.globalAlpha *= (1 - p) ** 1.55
  ctx.beginPath()
  ctx.arc(x, y, r + half, 0, Math.PI * 2)
  ctx.fillStyle = band
  ctx.fill()
  ctx.restore()
}

export const floatFont = (size) => `800 ${size}px Manrope, system-ui, sans-serif`
export const FLOAT_OUTLINE = 6

export function floatText(ctx, label, x, y, p, size, color) {
  ctx.save()
  ctx.globalAlpha *= (1 - unit((p - .45) / .55)) * unit(p * 12)
  ctx.font = floatFont(size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = FLOAT_OUTLINE
  ctx.strokeStyle = '#081b17'
  ctx.fillStyle = color
  const top = y - easeOut(p) * 38
  ctx.strokeText(label, x, top)
  ctx.fillText(label, x, top)
  ctx.restore()
}

export function vibrate(touch, duration) {
  if (touch) navigator.vibrate?.(duration)
}
