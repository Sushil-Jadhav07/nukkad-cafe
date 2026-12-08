import { useEffect, useRef } from 'react'
import { buildRope, integrate, solve, swingAngle } from '../../lib/lanyard.js'

// The recipe card hangs from a printed strap, like a badge on a lanyard. Two straps come down from above the
// section, meet at a buckle, a short strap carries a ring, and the brass clip of the card hooks the ring. A rope
// simulation (src/lib/lanyard.js) moves the strap; the card is the page's own HTML, only moved with a transform.
// Drag the card and it swings; it also gives one small swing when the section first comes into view.
//
// It only runs where the card overlaps the window (the wide layout). On narrow screens the card stays in the
// page flow, and with reduced motion it hangs still.

const STEP = 1 / 120
const GRAVITY = 2400
const DAMPING = 0.992
const ITERATIONS = 18
const STRIP = 520 // css px: the canvas is a strip this wide, centred on the card
const INK = '#e8cf95'
const STRAP = '#4b2025'

function makeStrap(length, width, dpr, { text, font, plain }) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(width * dpr))
  c.height = Math.max(1, Math.round(length * dpr))
  const ctx = c.getContext('2d')
  // strap space: x runs down the strap, y across it
  ctx.setTransform(0, dpr, -dpr, 0, c.width, 0)
  ctx.fillStyle = STRAP
  ctx.fillRect(0, 0, length, width)
  ctx.fillStyle = ctx.strokeStyle = INK
  if (!plain) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, length, width)
    ctx.clip()
    ctx.textBaseline = 'middle'
    ctx.font = `800 ${Math.round(width * 0.44)}px ${font}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${(width * 0.07).toFixed(1)}px`
    const gap = width * 0.55
    const textWidth = ctx.measureText(text).width
    const diamond = width * 0.16
    let x = width * 0.5
    while (x < length) {
      ctx.globalAlpha = 0.95
      ctx.fillText(text, x, width * 0.53)
      x += textWidth + gap
      ctx.globalAlpha = 0.7
      ctx.beginPath()
      ctx.moveTo(x, width / 2 - diamond)
      ctx.lineTo(x + diamond, width / 2)
      ctx.lineTo(x, width / 2 + diamond)
      ctx.lineTo(x - diamond, width / 2)
      ctx.closePath()
      ctx.fill()
      x += gap
    }
    ctx.restore()
  }
  // woven edges catch a little light
  ctx.globalAlpha = 0.35
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, 1.5)
  ctx.lineTo(length, 1.5)
  ctx.moveTo(0, width - 1.5)
  ctx.lineTo(length, width - 1.5)
  ctx.stroke()
  return c
}

export default function Lanyard() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const section = canvas?.parentElement
    const card = section?.querySelector('.ow-receipt')
    const ctx = canvas?.getContext('2d')
    if (!ctx || !card) return undefined
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let rope = null
    let rest = null // where the ring settled, the card's zero
    let dpr = 1
    let height = 1
    let sw = 20
    let ringR = 6
    let strapTex = null
    let plainTex = null
    let live = false
    let inView = false
    let kicked = false
    let raf = 0
    let acc = 0
    let last = 0
    let drag = null
    let sig = ''
    let frames = 0
    // Where the card sits in the page flow (offset values ignore the swing transform). The card's place is a
    // percentage of the window, so it moves when a picture loads without the card itself changing size.
    const layoutSig = () => {
      const stage = card.offsetParent
      return `${card.offsetLeft}|${card.offsetTop}|${card.offsetWidth}|${card.offsetHeight}|${stage?.offsetLeft}|${stage?.offsetTop}|${section.offsetWidth}`
    }

    const metal = (x0, y0, x1, y1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1)
      g.addColorStop(0, '#f4e7c0')
      g.addColorStop(0.45, '#c79b45')
      g.addColorStop(0.55, '#8d6420')
      g.addColorStop(1, '#f1dfae')
      return g
    }

    const ribbon = (ids, tex, restLength, light) => {
      const across = tex.width
      for (let i = 0; i < ids.length - 1; i += 1) {
        const a = rope.pts[ids[i]]
        const b = rope.pts[ids[i + 1]]
        const dx = (b.x - a.x) * dpr
        const dy = (b.y - a.y) * dpr
        const len = Math.hypot(dx, dy) || 1e-6
        const tx = dx / len
        const ty = dy / len
        const nx = ty
        const ny = -tx
        const v0 = i * restLength * dpr
        const dv = restLength * dpr
        const k = len / dv
        ctx.setTransform(nx, ny, tx * k, ty * k, a.x * dpr - (nx * across) / 2 - tx * k * v0, a.y * dpr - (ny * across) / 2 - ty * k * v0)
        // overlaps the next slice, so a bend never shows a hairline
        const src = Math.min(dv + 1.5, tex.height - v0)
        if (src > 0) ctx.drawImage(tex, 0, v0, across, src, 0, v0, across, src)
        // a strand turned away from the light reads darker
        ctx.fillStyle = `rgba(0,0,0,${(0.22 * (1 - Math.max(0, nx * light))).toFixed(3)})`
        ctx.fillRect(0, v0, across, dv + 1)
      }
    }

    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingEnabled = true
      ribbon(rope.left.ids, strapTex, rope.left.rest, -1)
      ribbon(rope.right.ids, strapTex, rope.right.rest, 1)
      ribbon(rope.low.ids, plainTex, rope.low.rest, 0)

      // the buckle, turned to follow the short strap
      const buckle = rope.pts[rope.buckle]
      const ring = rope.pts[rope.ring]
      const angle = Math.atan2(ring.x - buckle.x, ring.y - buckle.y)
      const u = sw / 20
      ctx.setTransform(dpr, 0, 0, dpr, buckle.x * dpr, buckle.y * dpr)
      ctx.rotate(-angle)
      ctx.shadowColor = 'rgba(0,0,0,0.3)'
      ctx.shadowBlur = 6 * dpr
      ctx.shadowOffsetY = 2 * dpr
      ctx.fillStyle = metal(-16 * u, 0, 16 * u, 0)
      ctx.beginPath()
      ctx.roundRect(-15 * u, -14 * u, 30 * u, 17 * u, 3 * u)
      ctx.fill()
      ctx.beginPath()
      ctx.roundRect(-11 * u, 1 * u, 22 * u, 15 * u, [2 * u, 2 * u, 6 * u, 6 * u])
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = 'rgba(60,36,10,0.5)'
      ctx.fillRect(-10 * u, -9 * u, 20 * u, 2.2 * u)
      ctx.fillRect(-5 * u, 6 * u, 10 * u, 3 * u)

      // the ring the card's clip hooks onto
      ctx.setTransform(dpr, 0, 0, dpr, ring.x * dpr, (ring.y + ringR * 0.5) * dpr)
      ctx.lineWidth = Math.max(2.4, ringR * 0.4)
      ctx.strokeStyle = metal(-ringR, -ringR, ringR, ringR)
      ctx.beginPath()
      ctx.arc(0, 0, ringR, 0, Math.PI * 2)
      ctx.stroke()
    }

    const place = () => {
      const ring = rope.pts[rope.ring]
      const swing = swingAngle(ring, rope.pts[rope.card])
      card.style.transform = `translate3d(${(ring.x - rest.x).toFixed(2)}px, ${(ring.y - rest.y).toFixed(2)}px, 0) rotate(${(-swing).toFixed(4)}rad)`
    }

    const advance = (now) => {
      acc += Math.min(0.05, (now - last) / 1000)
      last = now
      let steps = 0
      while (acc >= STEP && steps < 8) {
        acc -= STEP
        steps += 1
        if (drag) {
          const ring = rope.pts[rope.ring]
          ring.px = ring.x
          ring.py = ring.y
          ring.x += (drag.x - ring.x) * 0.35
          ring.y += (drag.y - ring.y) * 0.35
        }
        integrate(rope.pts, STEP, GRAVITY, DAMPING)
        solve(rope.pts, rope.links, ITERATIONS)
      }
    }

    const tick = (now) => {
      raf = 0
      if (!live) return
      frames += 1
      if (frames % 20 === 0 && layoutSig() !== sig) {
        build()
        return
      }
      advance(now)
      draw()
      place()
      raf = requestAnimationFrame(tick)
    }
    const start = () => {
      if (reduced || raf || !live || !inView || document.hidden) return
      last = performance.now()
      acc = 0
      raf = requestAnimationFrame(tick)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }

    const build = () => {
      stop()
      card.style.transform = ''
      sig = layoutSig()
      const wide = getComputedStyle(card).position === 'absolute'
      live = wide
      card.toggleAttribute('data-hanging', wide && !reduced)
      canvas.hidden = !wide
      if (!wide) return
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const S = section.getBoundingClientRect()
      const R = card.getBoundingClientRect()
      const clip = card.querySelector('.ow-clip')?.getBoundingClientRect()
      const clipH = clip?.height ?? 30
      const cx = R.left + R.width / 2 - S.left
      const left = Math.max(0, Math.round(cx - STRIP / 2))
      sw = Math.max(14, Math.round(R.width * 0.1))
      ringR = Math.max(6, Math.round(R.width * 0.034))
      const ringY = R.top - S.top + clipH * 0.12
      height = Math.ceil(ringY + clipH + 24)
      canvas.style.left = `${left}px`
      canvas.style.width = `${STRIP}px`
      canvas.style.height = `${height}px`
      canvas.width = Math.round(STRIP * dpr)
      canvas.height = Math.round(height * dpr)
      const lowLen = sw * 1.5
      rope = buildRope({
        cx: cx - left,
        ringY,
        topY: -sw * 2,
        spread: Math.min(R.width * 0.5, 110),
        lowLen,
        arm: clipH * 0.9 + R.height * 0.52,
      })
      const font = getComputedStyle(section.querySelector('.ow-title') ?? section).fontFamily
      strapTex = makeStrap(rope.left.rest * rope.segments + 4, sw, dpr, { text: 'NUKKAD COFFEE HOUSE', font })
      plainTex = makeStrap(rope.low.rest * 3 + 4, sw * 0.8, dpr, { plain: true })
      card.style.transformOrigin = `50% ${(clipH * 0.12).toFixed(1)}px`
      // let it hang once, so the card's zero is where the rope really settles
      for (let i = 0; i < 900; i += 1) {
        integrate(rope.pts, STEP, GRAVITY, DAMPING)
        solve(rope.pts, rope.links, ITERATIONS)
      }
      rest = { x: rope.pts[rope.ring].x, y: rope.pts[rope.ring].y }
      draw()
      place()
      kicked = false
      kick()
      start()
    }

    // One small swing when it first comes into view, as if someone had just hung it up.
    function kick() {
      if (reduced || kicked || !inView || !rope) return
      kicked = true
      const body = rope.pts[rope.card]
      body.px = body.x - 4.5
    }

    // ---- dragging ----
    let press = null
    const local = (event) => {
      const box = canvas.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const onDown = (event) => {
      if (!live || reduced || event.button > 0 || event.target.closest('button, a')) return
      const at = local(event)
      const ring = rope.pts[rope.ring]
      press = { id: event.pointerId, sx: at.x, sy: at.y, ox: ring.x - at.x, oy: ring.y - at.y }
    }
    const onMove = (event) => {
      if (!press || event.pointerId !== press.id) return
      const at = local(event)
      if (!drag) {
        if (Math.hypot(at.x - press.sx, at.y - press.sy) < 5) return
        drag = { x: at.x + press.ox, y: at.y + press.oy }
        rope.pts[rope.ring].w = 0
        card.setPointerCapture(event.pointerId)
        card.toggleAttribute('data-dragging', true)
      }
      // The strap has a limited reach: the ring stays within the strip and below the buckle's strap.
      const centre = STRIP / 2
      drag.x = Math.max(centre - 230, Math.min(centre + 230, at.x + press.ox))
      drag.y = Math.max(rest.y - 40, Math.min(rest.y + 160, at.y + press.oy))
    }
    const onUp = (event) => {
      if (!press || event.pointerId !== press.id) return
      press = null
      if (drag) {
        drag = null
        rope.pts[rope.ring].w = 0.8
        card.toggleAttribute('data-dragging', false)
      }
    }
    card.addEventListener('pointerdown', onDown)
    card.addEventListener('pointermove', onMove)
    card.addEventListener('pointerup', onUp)
    card.addEventListener('pointercancel', onUp)

    // Runs only while the section is on screen and the tab is visible.
    const observer = new IntersectionObserver(
      (entries, _observer, entry = entries.at(-1)) => {
        inView = entry.isIntersecting
        if (inView) {
          kick()
          start()
        } else stop()
      },
      { rootMargin: '80px' },
    )
    observer.observe(section)
    const onVisibility = () => (document.hidden ? stop() : start())
    document.addEventListener('visibilitychange', onVisibility)

    const sizes = new ResizeObserver(() => build())
    sizes.observe(section)
    sizes.observe(card)
    if (card.offsetParent) sizes.observe(card.offsetParent)
    const onLoad = () => build()
    section.addEventListener('load', onLoad, true)
    document.fonts?.ready.then(() => build())
    build()

    return () => {
      stop()
      observer.disconnect()
      sizes.disconnect()
      section.removeEventListener('load', onLoad, true)
      document.removeEventListener('visibilitychange', onVisibility)
      card.removeEventListener('pointerdown', onDown)
      card.removeEventListener('pointermove', onMove)
      card.removeEventListener('pointerup', onUp)
      card.removeEventListener('pointercancel', onUp)
      card.style.transform = ''
      card.removeAttribute('data-hanging')
      card.removeAttribute('data-dragging')
    }
  }, [])

  return <canvas ref={canvasRef} className="ow-lanyard" aria-hidden="true" />
}
