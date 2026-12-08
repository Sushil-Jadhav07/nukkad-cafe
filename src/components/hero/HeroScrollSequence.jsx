import { useEffect, useRef, useState } from 'react'
import { createFrameCache } from '../../lib/frameCache.js'
import {
  copyOpacity,
  heroFrame,
  heroFrameCount,
  heroIndex,
  heroManifest,
  heroSequences,
  heroSettings,
  heroTransform,
  heroUrl,
  heroWanted,
} from '../../lib/hero.js'
import { settleScroll } from '../../lib/smoothScroll.js'
import { clamp01, smooth } from '../../lib/stages.js'
import { useElementSize, useReducedMotion } from '../../hooks/index.js'
import { scrollToId } from '../../state/AppContext.jsx'
import Icon from '../Icon.jsx'

const MAX_PIXEL_RATIO = 1.5
// Moving this many frames in one step is a seek, not a scroll.
const JUMP = 40

const pickVariant = () => (window.innerWidth < 900 ? 'mobile' : 'desktop')

function OpeningCopy() {
  return (
    <>
      <h1 className="nk-hero-title">
        Your corner.
        <br />
        Your coffee.
      </h1>
      <p className="mt-3 max-w-md text-lg leading-snug sm:text-xl">A little pause in a city that never stops.</p>
    </>
  )
}

/** The words that arrive with the last frames, when the film has gone through the door and inside. */
function ClosingCopy() {
  return (
    <>
      <h2 className="nk-hero-title">
        Come on in.
        <br />
        Pick your cup.
      </h2>
      <p className="mt-3 max-w-md text-lg leading-snug sm:text-xl">Six coffees. Pick one and make it yours.</p>
      <button type="button" className="nk-btn nk-btn-light pointer-events-auto mt-5" onClick={() => scrollToId('make', { focus: true })}>
        Make yours
        <Icon name="arrow" className="size-4" />
      </button>
    </>
  )
}

/** The first frame, placed exactly as the canvas will place it. */
function Poster({ variant, width, height, alt = '' }) {
  const box = width && height ? heroTransform(width, height, 0) : null
  return (
    <img
      src={heroUrl(0, variant)}
      alt={alt}
      fetchPriority="high"
      className="absolute max-w-none"
      style={box ? { left: box.x, top: box.y, width: box.width, height: box.height } : { inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
    />
  )
}

function SkipButton({ buttonRef, onSkip, label = 'Skip to the end' }) {
  return (
    <button ref={buttonRef} type="button" className="nk-skip" onClick={onSkip}>
      {label}
      <Icon name="arrow" className="size-4" />
    </button>
  )
}

/**
 * Four filmed sequences played as one on a single canvas, driven by native scrolling.
 * Nothing here re-renders per scroll pixel: one animation-frame loop writes to the DOM.
 */
export default function HeroScrollSequence() {
  const reduced = useReducedMotion()
  const [variant] = useState(pickVariant)
  const [status, setStatus] = useState('loading')
  const section = useRef(null)
  const viewport = useRef(null)
  const media = useRef(null)
  const canvas = useRef(null)
  const copy = useRef(null)
  const track = useRef(null)
  const cue = useRef(null)
  const ending = useRef(null)
  const skip = useRef(null)
  const cacheRef = useRef(null)
  const [sizeRef, size] = useElementSize()

  // Jumps to the last frame of the film, where the closing words and the Make yours button are.
  const skipToEnd = () => {
    const node = section.current
    const pin = viewport.current
    if (!node || !pin) return
    settleScroll()
    window.scrollTo({ top: node.getBoundingClientRect().top + window.scrollY + node.offsetHeight - pin.offsetHeight, behavior: 'instant' })
    // The words are shown by the next painted frame; the button can take focus after that.
    requestAnimationFrame(() => requestAnimationFrame(() => ending.current?.querySelector('button')?.focus({ preventScroll: true })))
  }

  const attachMedia = useRef((node) => {
    media.current = node
    sizeRef(node)
  }).current

  useEffect(() => {
    if (reduced) return undefined
    const node = section.current
    const pin = viewport.current
    const frameBox = media.current
    const surface = canvas.current
    const context = surface.getContext('2d')
    const source = heroManifest.variants[variant]
    // `?herodebug` writes what the loop is doing onto the section, for testing.
    const debug = new URLSearchParams(window.location.search).has('herodebug')
    let view = null
    let desired = 0
    let direction = 1
    let speed = 1
    let shown = null
    let shownBitmap = null
    let drawnAt = ''
    let request = 0
    let slow = 0
    let onScreen = true
    let travel = 0
    let progress = 0

    // A rotate or resize changes how long the scroll is; stay at the same place in the film.
    const keepPlace = () => {
      const next = Math.max(1, node.offsetHeight - pin.offsetHeight)
      if (next === travel) return
      if (travel && progress > 0 && progress < 1) {
        window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top + progress * next, behavior: 'instant' })
      }
      travel = next
    }

    const cache = createFrameCache({
      ...heroSettings.cache[variant],
      dispose: (bitmap) => bitmap.close(),
      onChange: () => schedule(),
      load: async (index, signal) => {
        const response = await fetch(heroUrl(index, variant), { signal })
        if (!response.ok) throw new Error(`Frame ${index}: ${response.status}`)
        return createImageBitmap(await response.blob())
      },
    })
    cacheRef.current = cache

    const draw = (bitmap, index) => {
      const box = heroTransform(view.width, view.height, index)
      const { ratio } = view
      context.drawImage(bitmap, box.x * ratio, box.y * ratio, box.width * ratio, box.height * ratio)
    }

    const report = (next) => setStatus((previous) => (previous === next ? previous : next))
    const stopTimer = () => {
      clearTimeout(slow)
      slow = 0
    }
    const show = (element, opacity) => {
      element.style.opacity = opacity
      element.style.visibility = opacity <= 0.001 ? 'hidden' : 'visible'
    }

    function paint() {
      request = 0
      if (!view || document.hidden || !onScreen) return
      // Measured from the elements themselves, so toolbars and zoom cannot skew it.
      keepPlace()
      progress = clamp01(-node.getBoundingClientRect().top / travel)
      const index = heroIndex(progress)
      let jumped = false
      if (index !== desired) {
        const moved = Math.abs(index - desired)
        direction = index > desired ? 1 : -1
        // A scrollbar jump says nothing about how fast the visitor is scrolling.
        jumped = moved > JUMP
        speed = jumped ? 1 : (speed + moved) / 2
        desired = index
      }
      cache.want(heroWanted(desired, direction, speed), desired, jumped)

      // While the exact frame loads, only step towards it: never back to an older request and
      // never past it. Until something nearer arrives, the canvas keeps what it has.
      const onTheWay = (i) => shown === null || (i - shown) * (i - desired) <= 0
      const candidate = cache.get(desired) ? desired : (cache.nearest(desired, onTheWay) ?? shown)
      const bitmap = candidate === null ? null : (cache.get(candidate) ?? (candidate === shown ? shownBitmap : null))
      const key = `${candidate}:${surface.width}x${surface.height}`
      if (bitmap && key !== drawnAt) {
        draw(bitmap, candidate)
        shown = candidate
        shownBitmap = bitmap
        drawnAt = key
        cache.hold(candidate)
      }

      const words = copyOpacity(desired)
      show(copy.current, words)
      copy.current.style.transform = `translateY(${(words - 1) * 24}px)`
      // The closing words rise in over the last tenth of the film and stay until the page moves on.
      const closing = smooth((progress - 0.88) / 0.08)
      show(ending.current, closing)
      ending.current.style.transform = `translateY(${(1 - closing) * 24}px)`
      show(skip.current, 1 - closing)
      show(cue.current, progress < 0.01 ? 1 : 0)
      track.current.style.setProperty('--p', desired / (heroFrameCount - 1))
      track.current.setAttribute('aria-valuenow', String(Math.round(progress * 100)))
      track.current.setAttribute('aria-valuetext', heroFrame(desired).name)
      if (debug) {
        const at = heroFrame(shown ?? 0)
        Object.assign(node.dataset, {
          frame: shown ?? '',
          wanted: desired,
          clip: at.id,
          local: at.frame,
          cached: cache.stats().cached,
        })
      }

      if (shown === desired) {
        stopTimer()
        report('ready')
      } else if (cache.failed(desired)) {
        // A pending "loading" timer must not cover the error and its retry button.
        stopTimer()
        report('error')
      } else if (shown !== null && !slow) {
        slow = setTimeout(() => {
          slow = 0
          if (shown !== desired) report('loading')
        }, 600)
      }
    }

    function schedule() {
      if (!request) request = requestAnimationFrame(paint)
    }
    const cancelPaint = () => {
      cancelAnimationFrame(request)
      request = 0
    }

    const measure = () => {
      const { width, height } = frameBox.getBoundingClientRect()
      if (!width || !height) return
      // Never more canvas pixels than the footage can fill.
      const drawn = heroTransform(width, height, 0).width
      const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO, source.width / drawn))
      const w = Math.round(width * ratio)
      const h = Math.round(height * ratio)
      view = { width, height, ratio }
      keepPlace()
      if (surface.width !== w || surface.height !== h) {
        surface.width = w
        surface.height = h
        context.imageSmoothingQuality = 'high'
        // Resizing clears a canvas, so redraw before the browser paints.
        if (shownBitmap) draw(shownBitmap, shown)
        drawnAt = shownBitmap ? `${shown}:${w}x${h}` : ''
      }
      schedule()
    }

    const onVisibility = () => {
      if (document.hidden) {
        cancelPaint()
        cache.want([], desired)
      } else schedule()
    }

    const resizes = new ResizeObserver(measure)
    resizes.observe(frameBox)
    // Far down the page the opening stops loading and gives its decoded frames back.
    const visibility = new IntersectionObserver(
      (entries, _observer, entry = entries.at(-1)) => {
        onScreen = entry.isIntersecting
        if (onScreen) schedule()
        else {
          // Reading further down: a resize there must not pull the page back into the film.
          progress = 0
          cancelPaint()
          cache.want([], desired)
          cache.reset()
        }
      },
      { rootMargin: '50% 0px' },
    )
    visibility.observe(node)
    window.addEventListener('scroll', schedule, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      resizes.disconnect()
      visibility.disconnect()
      window.removeEventListener('scroll', schedule)
      document.removeEventListener('visibilitychange', onVisibility)
      cancelPaint()
      stopTimer()
      cache.destroy()
      cacheRef.current = null
    }
  }, [reduced, variant])

  if (reduced) {
    return (
      <section id="arrival" aria-label="Arriving at NUKKAD" data-testid="hero">
        <div ref={sizeRef} className="relative h-[100svh] min-h-[480px] overflow-hidden bg-burgundy-deep text-cream">
          <Poster variant={variant} width={size.width} height={size.height} alt="Marine Drive curving along the sea at sunset" />
          <div className="nk-hero-scrim absolute inset-0" />
          <div className="nk-hero-copy">
            <OpeningCopy />
          </div>
          <SkipButton label="Make yours" onSkip={() => scrollToId('make', { focus: true })} />
        </div>
      </section>
    )
  }

  return (
    // Plain native scrolling over the opening: page smoothing leaves the wheel alone here.
    <section
      id="arrival"
      ref={section}
      aria-label="Arriving at NUKKAD"
      className="relative bg-burgundy-deep"
      style={{ height: `${heroSettings.trackScreens * 100}svh` }}
      data-testid="hero"
      data-lenis-prevent
      onWheel={settleScroll}
    >
      <div ref={viewport} className="sticky top-0 h-[100svh] overflow-hidden text-cream" data-testid="hero-pin">
        <div ref={attachMedia} className="nk-hero-media" data-testid="hero-media">
          <Poster variant={variant} width={size.width} height={size.height} />
          <canvas
            ref={canvas}
            className="absolute inset-0 size-full"
            role="img"
            aria-label="A sunset flight along Marine Drive, down to the NUKKAD Coffee House corner, through its doors and inside"
          />
        </div>
        <div ref={copy} className="nk-hero-copy">
          <OpeningCopy />
        </div>
        <div ref={ending} className="nk-hero-copy" style={{ visibility: 'hidden', opacity: 0 }}>
          <ClosingCopy />
        </div>

        <p ref={cue} className="nk-hero-cue" aria-hidden="true">
          Scroll to arrive
          <Icon name="arrow" className="size-4 rotate-90" />
        </p>
        <div ref={track} className="nk-journey" role="progressbar" aria-label="Journey to the café" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          {heroSequences.map((sequence) => (
            <span
              key={sequence.id}
              style={{ flexGrow: sequence.count, '--from': sequence.offset / heroFrameCount, '--share': sequence.count / heroFrameCount }}
            >
              <i />
              {sequence.name}
            </span>
          ))}
        </div>
        <SkipButton buttonRef={skip} onSkip={skipToEnd} />

        {status === 'loading' && (
          <p className="nk-frame-note nk-hero-note" role="status">
            Loading the journey…
          </p>
        )}
        {status === 'error' && (
          <div className="nk-frame-note nk-hero-note flex items-center gap-3" role="alert">
            <span>Part of the journey did not load.</span>
            <button type="button" className="nk-link" onClick={() => cacheRef.current?.retry()}>
              Try again
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
