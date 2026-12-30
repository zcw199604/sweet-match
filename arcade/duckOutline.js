const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]]

// 只追踪外露边，始终让本分区在行进方向的右边。
export function traceRegions(region, n) {
  const edges = Array.from({ length: n }, () => new Map())
  const key = (x, y, dir) => ((y * (n + 1) + x) * 4 + dir)
  for (let i = 0; i < region.length; i++) {
    const x = i % n, y = Math.floor(i / n), g = region[i]
    const sides = [
      [x, y, y === 0 || region[i - n] !== g],
      [x + 1, y, x === n - 1 || region[i + 1] !== g],
      [x + 1, y + 1, y === n - 1 || region[i + n] !== g],
      [x, y + 1, x === 0 || region[i - 1] !== g],
    ]
    sides.forEach(([sx, sy, visible], dir) => {
      if (visible) edges[g].set(key(sx, sy, dir), [sx, sy, dir])
    })
  }
  return edges.map((map) => {
    const loops = []
    while (map.size) {
      const first = map.values().next().value
      const loop = []
      let current = first
      do {
        const [x, y, dir] = current
        loop.push(current)
        map.delete(key(x, y, dir))
        const [dx, dy] = DIR[dir], ex = x + dx, ey = y + dy
        // 对角碰点优先右转，各走各的边，不绕出交叉轮廓。
        current = [1, 0, 3].map((turn) => {
          const next = (dir + turn) % 4
          return ex === first[0] && ey === first[1] && next === first[2] ? first : map.get(key(ex, ey, next))
        }).find(Boolean)
      } while (current && current !== first)
      loops.push(loop.filter((edge, i) => edge[2] !== loop.at(i - 1)[2]).map(([x, y]) => [x, y]))
    }
    return loops
  })
}

function direction(from, to) {
  return [Math.sign(to[0] - from[0]), Math.sign(to[1] - from[1])]
}

export function roundRegion(loops, pad, s, inset) {
  const radius = s * .139
  return loops.map((loop) => loop.map(([x, y], i) => {
    const [ux, uy] = direction(loop.at(i - 1), [x, y])
    const [vx, vy] = direction([x, y], loop[(i + 1) % loop.length])
    const cx = pad + x * s - (uy + vy) * inset
    const cy = pad + y * s + (ux + vx) * inset
    return [cx - ux * radius, cy - uy * radius, cx, cy, cx + vx * radius, cy + vy * radius]
  }))
}

export function pathRegion(ctx, loops, lift = 0) {
  ctx.beginPath()
  for (const loop of loops) {
    for (const [i, [x, y, cx, cy, xx, yy]] of loop.entries()) {
      if (i) ctx.lineTo(x, y + lift)
      else ctx.moveTo(x, y + lift)
      ctx.quadraticCurveTo(cx, cy + lift, xx, yy + lift)
    }
    ctx.closePath()
  }
}
