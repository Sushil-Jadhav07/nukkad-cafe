import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { OPEN_Y, SHUTTER_EASE, WINDOW, createShutter, windowAsset } from '../../lib/orderWindow.js'

const LOAD_LIMIT_MS = 10000

// One picture cache for the page. A picture that failed is dropped so that choosing it again tries again.
const pictures = new Map()
const loaded = new Set()
function loadCup(id) {
  const cup = WINDOW.cups[id]
  if (!cup) return Promise.reject(new Error(`No cup for ${id}`))
  if (!pictures.has(id)) {
    const img = new Image()
    img.src = windowAsset(cup.file)
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), LOAD_LIMIT_MS)
      const done = (ok) => {
        clearTimeout(timer)
        if (ok) resolve()
        else reject(new Error('load'))
      }
      if (img.decode) img.decode().then(() => done(true), () => done(false))
      else {
        img.onload = () => done(true)
        img.onerror = () => done(false)
      }
    }).then(
      () => loaded.add(id),
      (error) => {
        pictures.delete(id)
        throw error
      },
    )
    pictures.set(id, ready)
  }
  return pictures.get(id)
}

/** Loads the other cups once the section is near, so the first switch does not wait. Failures here are ignored. */
export function warmCups(except) {
  for (const id of Object.keys(WINDOW.cups)) if (id !== except) loadCup(id).catch(() => {})
}

/**
 * Runs the shutter for the Order Window. `coffeeId` is the coffee the app is on; `onCommit(id)` is called at the
 * moment the shutter is shut, to change it. WAAPI moves only `transform`; every animation and timer is stopped
 * on unmount, and when the tab is hidden the cycle finishes at once so the shutter is never left shut.
 */
export function useShutter({ coffeeId, onCommit }) {
  const shutterRef = useRef(null)
  const controller = useRef(null)
  const commit = useRef(onCommit)
  const current = useRef(coffeeId)
  const [ui, setUi] = useState({ phase: 'open', requested: coffeeId, displayed: coffeeId, failed: null })

  useEffect(() => {
    commit.current = onCommit
    current.current = coffeeId
  })

  useEffect(() => {
    let animation = null
    let timer = null
    let stopWait = null
    const rest = (y) => {
      if (shutterRef.current) shutterRef.current.style.transform = `translateY(${y}%)`
    }
    const effects = {
      displayed: current.current,
      preload: loadCup,
      isLoaded: (id) => loaded.has(id),
      move: (from, to, ms) =>
        new Promise((resolve, reject) => {
          const el = shutterRef.current
          if (!el) return reject(new Error('no shutter'))
          const a = el.animate([{ transform: `translateY(${from}%)` }, { transform: `translateY(${to}%)` }], {
            duration: ms,
            easing: SHUTTER_EASE,
            fill: 'forwards',
          })
          animation = { a, reject }
          a.finished.then(
            () => {
              el.style.transform = `translateY(${to}%)`
              a.cancel()
              animation = null
              resolve()
            },
            () => {},
          )
        }),
      cancelMove: () => {
        if (!animation) return
        const { a, reject } = animation
        animation = null
        a.cancel()
        rest(OPEN_Y)
        reject(new Error('cancelled'))
      },
      wait: (ms) =>
        new Promise((resolve, reject) => {
          stopWait = reject
          timer = setTimeout(() => {
            timer = null
            stopWait = null
            resolve()
          }, ms)
        }),
      cancelWait: () => {
        clearTimeout(timer)
        timer = null
        stopWait?.(new Error('cancelled'))
        stopWait = null
      },
      commit: (id) => commit.current(id),
      reduced: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onChange: setUi,
    }
    const machine = createShutter(effects)
    controller.current = machine
    const onVisibility = () => {
      if (document.hidden) {
        machine.settle()
        rest(OPEN_Y)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      machine.destroy()
      rest(OPEN_Y)
      controller.current = null
    }
  }, [])

  // The coffee changed from somewhere else (the moods section, the bag): show it before the next paint, no shutter.
  useLayoutEffect(() => {
    const machine = controller.current
    if (machine && coffeeId !== machine.state.displayed) machine.adopt(coffeeId)
  }, [coffeeId])

  return { shutterRef, ui, request: (id) => controller.current?.request(id) }
}
