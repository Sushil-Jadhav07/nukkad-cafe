import { serveStore } from '../state/valueStore.js'
import { glideTo, settleScroll } from './smoothScroll.js'

// "Select this one" in the colour wash: the chosen cup lifts off, floats down the page while the page
// glides to the hand-off section, and settles on the podium where the takeaway cup stands. The flying
// cup is a copy of the one on screen (the original is hidden meanwhile); only transform and opacity move.
//
// Purpose: spatial consistency, to show where the choice went. It happens once per deliberate choice.

/** How far the cup leans on the podium (degrees), so the flight can settle into the same lean. */
export const PODIUM_TILT = -4

const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)'
const GLIDE_SECONDS = 1.5
const LAND_MS = 420
const FADE_MS = 220

let busy = false

const frames = (count) =>
  new Promise((resolve) => {
    let left = count
    const step = () => (left-- <= 0 ? resolve() : requestAnimationFrame(step))
    step()
  })

/** Resolves with the first truthy result of `test`, or null after `limit` ms. */
const until = (test, limit) =>
  new Promise((resolve) => {
    const began = performance.now()
    const tick = () => {
      const found = test()
      if (found || performance.now() - began > limit) resolve(found || null)
      else requestAnimationFrame(tick)
    }
    tick()
  })

/** Where to scroll so the hand-off stage shows its finished state: cup on the podium, receipt open. */
function landingTop() {
  const node = document.getElementById('handoff')
  if (!node) return null
  const rect = node.getBoundingClientRect()
  const top = rect.top + window.scrollY
  // Pinned (a tall section the stage slides through) or a plain stacked section.
  return node.classList.contains('h-[210svh]') ? top + (rect.height - window.innerHeight) * 0.9 : top
}

// The cup's own box (not the leaning picture inside it), so measuring it does not depend on the tilt.
const podiumCup = () => document.querySelector('#handoff [data-testid="traveller"][data-stage="cup"] > div') ?? null

/** Where the podium cup will be on screen once the page has glided to `goal` (the scroll position it is heading for). */
function landingRect(cup, goal) {
  const r = cup.getBoundingClientRect()
  const stage = document.querySelector('#handoff > div')
  // A pinned stage sits at the top of the screen at the landing place; a plain section has scrolled by `goal`.
  const stuck = stage && getComputedStyle(stage).position === 'sticky'
  const top = stuck ? r.top - stage.getBoundingClientRect().top : r.top + window.scrollY - goal
  return { left: r.left, width: r.width, height: r.height, top, bottom: top + r.height }
}

function flyingCopy(float) {
  const rect = float.getBoundingClientRect()
  const holder = document.createElement('div')
  Object.assign(holder.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    zIndex: '70',
    pointerEvents: 'none',
    transformOrigin: '50% 100%',
    willChange: 'transform, opacity',
    filter: 'drop-shadow(0 26px 30px rgba(20, 6, 4, 0.35))',
  })
  holder.setAttribute('aria-hidden', 'true')
  const copy = float.cloneNode(true)
  copy.style.animation = 'none'
  holder.append(copy)
  document.body.append(holder)
  return { holder, rect, tilt: copy.querySelector('.cw-tilt') }
}

/**
 * Carries the cup inside `float` down to the hand-off podium. `serve()` makes the drink ready (it
 * mounts the hand-off section). Resolves when the cup has landed.
 */
export async function serveCupToHandoff({ float, serve }) {
  if (busy) return
  busy = true
  const root = document.documentElement
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const hidden = []
  let flight = null
  let holding = false
  const hide = (node) => {
    if (!node) return
    node.style.visibility = 'hidden'
    hidden.push(node)
  }

  try {
    let glide = null
    if (!reduced && float) {
      flight = flyingCopy(float)
      root.dataset.serving = ''
      hide(float)
      hide(float.parentElement?.querySelector('.cw-contact'))
      // A small lift while the hand-off gets ready; the real flight starts once the podium's place is known.
      flight.holder.animate(
        [{ transform: 'translate(0, 0) scale(1)' }, { transform: 'translate(0, -14px) scale(1.03)' }],
        { duration: 240, easing: OUT, fill: 'forwards' },
      )
    }

    // The hand-off shows its finished state at once, so the landing place never depends on scroll timing.
    serveStore.set(true)
    serve()
    // Let the drink reach the hand-off (it is always on the page) before measuring where the cup stands.
    await frames(4)
    // The sections above settle as the drink is made ready, so wait until the hand-off stops moving.
    let last = null
    let same = 0
    const top = await until(() => {
      const now = document.getElementById('handoff-title')?.textContent === 'Yours.' ? landingTop() : null
      same = now != null && now === last ? same + 1 : 0
      last = now
      return same >= 6 ? now : null
    }, 4000)
    if (top == null) return
    settleScroll()
    // The flight is one smooth path from where the cup is to where it will stand, over the same time the page
    // glides, so cup and podium meet at the end instead of the cup dropping straight down and then snapping.
    const podium = flight ? podiumCup() : null
    if (flight && podium) {
      const to = landingRect(podium, top)
      const from = flight.rect
      glide = flight.holder.animate(
        [
          { transform: getComputedStyle(flight.holder).transform },
          {
            transform: `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.bottom - from.bottom}px) scale(${to.height / from.height})`,
          },
        ],
        { duration: GLIDE_SECONDS * 1000, easing: IN_OUT, fill: 'forwards' },
      )
      // The lean settles into the podium cup's lean on the way.
      flight.tilt?.animate(
        [{ transform: getComputedStyle(flight.tilt).transform }, { transform: `rotate(${PODIUM_TILT}deg)` }],
        { duration: GLIDE_SECONDS * 1000, easing: IN_OUT, fill: 'forwards' },
      )
    }
    const go = (to) => {
      if (reduced || !glideTo(to, GLIDE_SECONDS)) window.scrollTo({ top: to, behavior: reduced ? 'instant' : 'smooth' })
    }
    go(top)

    // Arrived: at the landing place, and the takeaway cup standing still on the podium.
    let seen = ''
    let still = 0
    const settled = () => {
      const goal = landingTop()
      const cup = podiumCup()
      if (goal == null || !cup || Math.abs(window.scrollY - goal) > 4) return (still = 0)
      const r = cup.getBoundingClientRect()
      const key = `${Math.round(r.left)}|${Math.round(r.bottom)}|${Math.round(r.height)}`
      still = key === seen ? still + 1 : 0
      seen = key
      return still >= 6 ? cup : null
    }
    let arrived = await until(settled, 5000)
    if (!arrived) {
      // Something moved while gliding: go to where the stage is now.
      const again = landingTop()
      if (again != null) go(again)
      arrived = await until(settled, 3000)
    }
    await glide?.finished.catch(() => {})

    if (flight && arrived) {
      const target = arrived.getBoundingClientRect()
      const from = flight.rect
      const dx = target.left + target.width / 2 - (from.left + from.width / 2)
      const dy = target.bottom - from.bottom
      const settle = flight.holder.animate(
        [
          { transform: getComputedStyle(flight.holder).transform },
          { transform: `translate(${dx}px, ${dy}px) scale(${target.height / from.height})` },
        ],
        { duration: LAND_MS, easing: OUT, fill: 'forwards' },
      )
      await settle.finished.catch(() => {})
      // The real cup fades in (CSS) as the flying copy fades out.
      delete root.dataset.serving
      await flight.holder.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease', fill: 'forwards' }).finished.catch(() => {})
    }
    document.getElementById('handoff-title')?.focus({ preventScroll: true })
    // Keep the finished state until the visitor scrolls away from where the cup landed.
    holding = true
    const release = () => {
      const goal = landingTop()
      if (goal != null && Math.abs(window.scrollY - goal) <= 60) return
      window.removeEventListener('scroll', release)
      serveStore.set(false)
    }
    setTimeout(() => window.addEventListener('scroll', release, { passive: true }), 400)
  } finally {
    if (!holding) serveStore.set(false)
    flight?.holder.remove()
    delete root.dataset.serving
    for (const node of hidden) node.style.visibility = ''
    busy = false
  }
}
