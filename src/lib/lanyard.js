// Pure physics for the hanging recipe card: a verlet rope. Two straps come down from above the frame and meet at a
// buckle; a short strap carries a ring; the card hangs from the ring. Points have an inverse mass `w`; w = 0 pins one.

/** One verlet step. */
export function integrate(pts, dt, gravity, damping) {
  for (const p of pts) {
    if (!p.w) continue
    const vx = (p.x - p.px) * damping
    const vy = (p.y - p.py) * damping
    p.px = p.x
    p.py = p.y
    p.x += vx
    p.y += vy + gravity * dt * dt
  }
}

/** Relaxes the distance constraints; the heavier point moves less. */
export function solve(pts, links, iterations) {
  for (let k = 0; k < iterations; k += 1) {
    for (const [i, j, rest] of links) {
      const a = pts[i]
      const b = pts[j]
      const total = a.w + b.w
      if (!total) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d = Math.hypot(dx, dy) || 1e-6
      const f = (d - rest) / (d * total)
      a.x += dx * f * a.w
      a.y += dy * f * a.w
      b.x -= dx * f * b.w
      b.y -= dy * f * b.w
    }
  }
}

/** How far the card swings from hanging straight down, in radians. Right is positive. */
export const swingAngle = (top, bottom) => Math.atan2(bottom.x - top.x, bottom.y - top.y)

/**
 * The rope, laid out so that it hangs exactly straight with the ring at `ringY`.
 * `topY` is where the two straps are fixed (above the visible area); `arm` is the ring-to-card-centre distance.
 */
export function buildRope({ cx, ringY, topY, spread, lowLen, arm, segments = 12 }) {
  const pts = []
  const links = []
  const add = (x, y, w) => {
    pts.push({ x, y, px: x, py: y, w })
    return pts.length - 1
  }
  const strand = (from, to, n) => {
    const a = pts[from]
    const b = pts[to]
    const rest = Math.hypot(b.x - a.x, b.y - a.y) / n
    const ids = [from]
    for (let i = 1; i < n; i += 1) ids.push(add(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, 1))
    ids.push(to)
    for (let i = 0; i < n; i += 1) links.push([ids[i], ids[i + 1], rest])
    return { ids, rest }
  }
  const buckleY = ringY - lowLen
  const fixedLeft = add(cx - spread, topY, 0)
  const buckle = add(cx, buckleY, 1.4)
  const left = strand(fixedLeft, buckle, segments)
  const fixedRight = add(cx + spread, topY, 0)
  const right = strand(fixedRight, buckle, segments)
  const ring = add(cx, ringY, 0.8)
  const low = strand(buckle, ring, 3)
  const card = add(cx, ringY + arm, 0.25)
  links.push([ring, card, arm])
  return { pts, links, left, right, low, buckle, ring, card, segments }
}
