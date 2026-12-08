import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRope, integrate, solve, swingAngle } from '../src/lib/lanyard.js'

const spec = { cx: 260, ringY: 230, topY: -50, spread: 100, lowLen: 30, arm: 250 }
const run = (rope, steps) => {
  for (let i = 0; i < steps; i += 1) {
    integrate(rope.pts, 1 / 120, 2400, 0.992)
    solve(rope.pts, rope.links, 18)
  }
}

describe('lanyard rope', () => {
  it('hangs straight down with the ring where it was built', () => {
    const rope = buildRope(spec)
    run(rope, 600)
    const ring = rope.pts[rope.ring]
    const card = rope.pts[rope.card]
    // The weight stretches the rope by a pixel or two; the page measures from where it actually settles.
    assert.ok(Math.abs(ring.x - spec.cx) < 0.5 && Math.abs(ring.y - spec.ringY) < 4, `ring at ${ring.x},${ring.y}`)
    assert.ok(Math.abs(swingAngle(ring, card)) < 0.01)
  })

  it('keeps the straps fixed and every link near its length while swinging', () => {
    const rope = buildRope(spec)
    rope.pts[rope.card].x += 140
    run(rope, 60) // the first moments after a sudden shove are allowed to give
    let worst = 0
    for (let i = 0; i < 300; i += 1) {
      run(rope, 1)
      for (const [a, b, rest] of rope.links) worst = Math.max(worst, Math.abs(Math.hypot(rope.pts[b].x - rope.pts[a].x, rope.pts[b].y - rope.pts[a].y) - rest) / rest)
    }
    assert.ok(worst < 0.1, `a link stretched by ${(worst * 100).toFixed(1)}%`)
    for (const id of [rope.left.ids[0], rope.right.ids[0]]) assert.equal(rope.pts[id].y, spec.topY)
  })

  it('swings back and settles', () => {
    const rope = buildRope(spec)
    rope.pts[rope.card].x += 140
    const start = Math.abs(swingAngle(rope.pts[rope.ring], rope.pts[rope.card]))
    assert.ok(start > 0.3)
    run(rope, 120 * 40)
    assert.ok(Math.abs(swingAngle(rope.pts[rope.ring], rope.pts[rope.card])) < 0.02)
  })

  it('swing is positive towards the right', () => {
    assert.ok(swingAngle({ x: 0, y: 0 }, { x: 10, y: 100 }) > 0)
    assert.ok(swingAngle({ x: 0, y: 0 }, { x: -10, y: 100 }) < 0)
  })

  it('a dragged ring follows its target and the card follows the ring', () => {
    const rope = buildRope(spec)
    const ring = rope.pts[rope.ring]
    ring.w = 0
    ring.x = 320
    ring.y = 250
    run(rope, 300)
    assert.equal(ring.x, 320)
    assert.ok(rope.pts[rope.card].y > ring.y)
  })
})
