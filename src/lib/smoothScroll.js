import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

let lenis = null

/** Starts wheel smoothing for the whole page and returns the function that removes it. */
export function startSmoothScroll() {
  const instance = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  })
  lenis = instance
  let frame = requestAnimationFrame(function raf(time) {
    instance.raf(time)
    frame = requestAnimationFrame(raf)
  })
  return () => {
    cancelAnimationFrame(frame)
    instance.destroy()
    if (lenis === instance) lenis = null
  }
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * Travels to `top` slowly enough to watch the scroll-driven scenes on the way.
 * Returns false when smoothing is off (reduced motion), so the caller can jump instead.
 */
export function glideTo(top, seconds, from) {
  if (!lenis) return false
  lenis.resize()
  // Start the glide from here, skipping whatever is above it.
  if (from != null) lenis.scrollTo(from, { immediate: true, force: true })
  lenis.scrollTo(top, { duration: seconds, easing: easeInOut })
  return true
}

/** Call before moving the page from code, so leftover wheel momentum cannot drag it back. */
export function settleScroll() {
  if (lenis?.isScrolling === 'smooth') {
    lenis.stop()
    lenis.start()
  }
}
