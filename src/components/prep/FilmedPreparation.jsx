import { useEffect, useRef, useState } from 'react'
import { createFrameCache } from '../../lib/frameCache.js'
import {
  glassPose,
  handoffState,
  prepAsset,
  prepBox,
  prepFrame,
  prepFrameCount,
  prepFrameUrl,
  prepIndex,
  prepManifest,
  prepSettings,
  prepStages,
  prepWanted,
  sourceGlass,
  wipeTop,
} from '../../lib/preparation.js'
import { settleScroll } from '../../lib/smoothScroll.js'
import { clamp01 } from '../../lib/stages.js'
import { useInView, useMediaQuery, useReducedMotion } from '../../hooks/index.js'
import { scrollToId, useApp } from '../../state/AppContext.jsx'
import CreamRipple from '../CreamRipple.jsx'
import Icon from '../Icon.jsx'

const MAX_PIXEL_RATIO = 1.5
// Moving this many frames in one step is a seek, not a scroll.
const JUMP = 40
const LABEL = 'A latte being made at the NUKKAD counter: ice, oat milk, espresso, the glass served, then cold foam'

function Heading() {
  return (
    <>
      <h2 id="prepare-title" data-focus-target tabIndex={-1} className="nk-film-title">
        Good things.
        <br />
        One pour at a time.
      </h2>
      <p className="mt-3 text-[15px] leading-snug max-[899px]:hidden">Our filmed signature: an iced oat latte with cold foam.</p>
      <button type="button" className="nk-btn nk-btn-light mt-3 max-[899px]:mt-2" onClick={() => scrollToId('ready', { focus: true })}>
        Skip to your coffee
        <Icon name="arrow" className="size-4 rotate-90" />
      </button>
    </>
  )
}

/** Reduced motion: the finished picture, then the completion section, with nothing pinned. */
function StillPreparation() {
  const { dispatch } = useApp()
  const [seen, inView] = useInView('0px', true)

  useEffect(() => {
    if (inView) dispatch({ type: 'filmed' })
  }, [inView, dispatch])

  return (
    <div>
      <section id="prepare" aria-labelledby="prepare-title" className="bg-burgundy-deep text-cream" data-mode="cinematic">
        <div className="px-4 pt-20 pb-6 min-[900px]:px-[4vw]">
          <Heading />
        </div>
        <img src={prepFrameUrl(prepFrameCount - 1)} alt="The finished latte on the counter beside the NUKKAD machine" className="block w-full" loading="lazy" />
      </section>
      <div ref={seen}>
        <CreamRipple still />
      </div>
    </div>
  )
}

/**
 * One canvas scrubbed by native scrolling, then one glass carried into the section below.
 * Nothing re-renders per scroll pixel: a single animation-frame loop writes to the DOM.
 */
function ScrollPreparation({ narrow }) {
  const { studio, dispatch } = useApp()
  const [status, setStatus] = useState('loading')
  const lengths = prepSettings.scroll[narrow ? 'narrow' : 'wide']
  const section = useRef(null)
  const stage = useRef(null)
  const media = useRef(null)
  const poster = useRef(null)
  const canvas = useRef(null)
  const words = useRef(null)
  const timeline = useRef(null)
  const wipe = useRef(null)
  const layer = useRef(null)
  const pin = useRef(null)
  const glass = useRef(null)
  const ready = useRef(null)
  const ripple = useRef(null)
  const anchor = useRef(null)
  const shadow = useRef(null)
  const heading = useRef(null)
  const panel = useRef(null)
  const cacheRef = useRef(null)
  // Where the visitor is in the two scroll stretches; survives a layout switch.
  const place = useRef(null)
  const completed = useRef(studio.completed)
  completed.current = studio.completed

  useEffect(() => {
    const node = section.current
    const surface = canvas.current
    const context = surface.getContext('2d', { alpha: false })
    // `?prepdebug` writes what the loop is doing onto the section, for testing.
    const debug = new URLSearchParams(window.location.search).has('prepdebug')
    let view = null
    let desired = 0
    let direction = 1
    let speed = 1
    let shown = null
    let shownBitmap = null
    let drawnAt = ''
    let marked = -1
    let applied = ''
    let request = 0
    let slow = 0
    let near = false

    const cache = createFrameCache({
      ...prepSettings.cache[narrow ? 'narrow' : 'wide'],
      dispose: (bitmap) => bitmap.close(),
      onChange: () => schedule(),
      load: async (index, signal) => {
        const response = await fetch(prepFrameUrl(index), { signal })
        if (!response.ok) throw new Error(`Frame ${index}: ${response.status}`)
        return createImageBitmap(await response.blob())
      },
    })
    cacheRef.current = cache

    const report = (next) => setStatus((previous) => (previous === next ? previous : next))
    const stopTimer = () => {
      clearTimeout(slow)
      slow = 0
    }
    const show = (element, opacity, lift = 0) => {
      element.style.opacity = opacity
      element.style.visibility = opacity <= 0.001 ? 'hidden' : 'visible'
      if (lift) element.style.transform = `translateY(${(1 - opacity) * lift}px)`
    }

    const draw = (bitmap, index) => {
      const box = prepBox(view.width, view.height, index)
      const { ratio } = view
      context.drawImage(bitmap, box.x * ratio, box.y * ratio, box.width * ratio, box.height * ratio)
    }

    // The two scroll stretches, measured from the elements so toolbars cannot skew them.
    const travels = () => ({
      film: Math.max(1, layer.current.offsetTop),
      hand: Math.max(1, layer.current.offsetHeight - pin.current.offsetHeight),
    })

    // A rotate or resize changes how long the scroll is; stay at the same place.
    const keepPlace = (now) => {
      const was = place.current
      if (!was || (was.travel.film === now.film && was.travel.hand === now.hand)) return
      let offset = null
      if (was.settled || (was.t > 0 && was.t < 1)) offset = now.film + was.t * now.hand
      else if (was.film > 0 && was.t === 0) offset = was.film * now.film
      if (offset !== null) {
        window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top + offset, behavior: 'instant' })
      }
    }

    const film = (progress) => {
      const index = prepIndex(progress)
      let jumped = false
      if (index !== desired) {
        const moved = Math.abs(index - desired)
        direction = index > desired ? 1 : -1
        jumped = moved > JUMP
        speed = jumped ? 1 : (speed + moved) / 2
        desired = index
      }

      if (near && !document.hidden) {
        cache.want(prepWanted(desired, direction, speed), desired, jumped)
        // While the exact frame loads, only step towards it; otherwise keep what is there.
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
          surface.style.visibility = 'visible'
        }
        if (shown === desired) {
          stopTimer()
          report('ready')
        } else if (cache.failed(desired)) {
          stopTimer()
          report('error')
        } else if (!slow) {
          slow = setTimeout(() => {
            slow = 0
            if (shown !== desired) report('loading')
          }, 600)
        }
      }

      if (marked !== desired) {
        marked = desired
        ;[...timeline.current.children].forEach((item, i) => {
          const { from, count } = prepStages[i]
          const fill = clamp01((desired - from + 1) / count)
          const current = desired >= from && desired < from + count
          item.style.setProperty('--fill', desired === 0 ? 0 : fill)
          if (current) item.setAttribute('aria-current', 'step')
          else item.removeAttribute('aria-current')
          item.dataset.state = fill >= 1 ? 'done' : current ? 'now' : 'waiting'
        })
      }
    }

    const handoff = (t) => {
      const state = handoffState(t)
      const sceneHeight = stage.current.offsetHeight
      const frameBox = media.current
      const box = prepBox(view.width, view.height, prepFrameCount - 1)
      const inFrame = sourceGlass(box)
      // Positions inside the stage equal positions on screen while it is pinned.
      const from = { ...inFrame, left: frameBox.offsetLeft + inFrame.left, top: frameBox.offsetTop + inFrame.top }

      show(words.current, state.words)
      show(timeline.current, state.words)

      const cream = wipe.current
      if (state.rise <= 0) cream.style.visibility = 'hidden'
      else {
        const top = wipeTop(state, sceneHeight, cream.offsetHeight, from.top)
        cream.style.visibility = 'visible'
        cream.style.transform = `translate3d(${-(1 - state.rise) * 6}%, ${top}px, 0)`
      }

      // Where the glass will rest, measured inside its own section so scrolling cannot move it.
      const home = ready.current.getBoundingClientRect()
      const spot = anchor.current.getBoundingClientRect()
      const to = { left: spot.left - home.left, top: spot.top - home.top, width: spot.width, height: spot.height }
      const cup = glass.current
      if (state.reveal <= 0) cup.style.visibility = 'hidden'
      else {
        const pose = glassPose(from, to, state.travel, { tilt: lengths.tilt, bow: view.width * 0.03, lift: view.height * 0.05 })
        cup.style.visibility = 'visible'
        cup.style.left = `${to.left}px`
        cup.style.top = `${to.top}px`
        cup.style.width = `${to.width}px`
        cup.style.height = `${to.height}px`
        cup.style.transform =
          `translate3d(${pose.centre - (to.left + to.width / 2)}px, ${pose.base - (to.top + to.height)}px, 0) ` +
          `rotate(${pose.tilt}deg) scale(${pose.width / to.width}, ${pose.height / to.height})`
        cup.style.opacity = state.reveal
      }

      ripple.current.style.opacity = state.ripple
      ripple.current.style.transform = `translateY(${(state.ripple - 1) * 3}%) scale(${1.04 - state.ripple * 0.04})`
      shadow.current.style.opacity = state.shadow
      shadow.current.style.transform = `translate(-50%, 50%) scale(${0.6 + state.shadow * 0.4})`
      for (const element of [heading.current, panel.current]) {
        element.style.opacity = state.copy
        element.style.translate = `0 ${(1 - state.copy) * 28}px`
        element.style.pointerEvents = state.copy < 0.6 ? 'none' : 'auto'
      }
    }

    function paint() {
      request = 0
      if (!view) return
      const travel = travels()
      keepPlace(travel)
      const scrolled = -node.getBoundingClientRect().top
      const progress = clamp01(scrolled / travel.film)
      const t = clamp01((scrolled - travel.film) / travel.hand)
      // Far from the section a resize there must not pull the page back into it.
      place.current = near
        ? { film: progress, t, settled: Math.abs(scrolled - travel.film - travel.hand) < 4, travel }
        : { film: 0, t: 0, settled: false, travel }

      const key = `${progress}:${t}:${view.width}x${view.height}`
      if (!near && key === applied) return
      applied = key

      film(progress)
      handoff(t)
      if (near && progress >= 0.999 && !completed.current) {
        completed.current = true
        dispatch({ type: 'filmed' })
      }
      if (debug) {
        const at = prepFrame(shown ?? 0)
        Object.assign(node.dataset, {
          frame: shown ?? '',
          wanted: desired,
          clip: at.id,
          local: at.frame,
          film: progress.toFixed(4),
          t: t.toFixed(4),
          cached: cache.stats().cached,
        })
      }
    }

    function schedule() {
      if (!request) request = requestAnimationFrame(paint)
    }

    const measure = () => {
      // The observer can fire once more as the section unmounts, after React has already cleared the ref.
      if (!media.current) return
      const { width, height } = media.current.getBoundingClientRect()
      if (!width || !height) return
      const drawn = prepBox(width, height, 0).width
      // Never more canvas pixels than the footage can fill.
      const ratio = Math.max(1, Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO, prepManifest.width / drawn))
      const w = Math.round(width * ratio)
      const h = Math.round(height * ratio)
      view = { width, height, ratio }
      const first = prepBox(width, height, 0)
      Object.assign(poster.current.style, { left: `${first.x}px`, top: `${first.y}px`, width: `${first.width}px`, height: `${first.height}px` })
      if (surface.width !== w || surface.height !== h) {
        surface.width = w
        surface.height = h
        context.imageSmoothingQuality = 'high'
        // Resizing clears a canvas, so redraw before the browser paints.
        if (shownBitmap) draw(shownBitmap, shown)
        else surface.style.visibility = 'hidden'
        drawnAt = shownBitmap ? `${shown}:${w}x${h}` : ''
      }
      schedule()
    }

    const sizes = new ResizeObserver(measure)
    sizes.observe(media.current)
    // The panel and heading set where the glass rests, for example once the font arrives.
    const moved = new ResizeObserver(() => {
      applied = ''
      schedule()
    })
    for (const element of [ready.current, heading.current, anchor.current]) moved.observe(element)
    // Frames load only near the section, and are given back when it is left behind.
    const visibility = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting
        applied = ''
        if (!near) {
          cache.want([], desired)
          cache.reset()
        }
        schedule()
      },
      { rootMargin: '50% 0px' },
    )
    visibility.observe(node)
    const onVisibility = () => {
      if (document.hidden) cache.want([], desired)
      else {
        applied = ''
        schedule()
      }
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      sizes.disconnect()
      moved.disconnect()
      visibility.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('visibilitychange', onVisibility)
      cancelAnimationFrame(request)
      stopTimer()
      cache.destroy()
      cacheRef.current = null
    }
  }, [narrow, lengths, dispatch])

  return (
    // Plain native scrolling here: page smoothing leaves the wheel alone.
    <div className="relative" data-native-scroll data-lenis-prevent onWheel={settleScroll}>
      <section
        id="prepare"
        ref={section}
        aria-labelledby="prepare-title"
        className="relative bg-burgundy-deep"
        style={{ height: `${lengths.film + lengths.handoff}svh` }}
        data-mode="cinematic"
      >
        <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden text-cream" data-testid="film-stage">
          <div ref={media} className="nk-film-media" data-testid="film-media">
            <img ref={poster} src={prepFrameUrl(0)} alt="" loading="lazy" className="absolute max-w-none" />
            <canvas ref={canvas} className="absolute inset-0 size-full" style={{ visibility: 'hidden' }} role="img" aria-label={LABEL} />
          </div>
          <div className="nk-film-scrim" />

          <div ref={words} className="nk-film-copy">
            <Heading />
          </div>

          <ol ref={timeline} className="nk-film-timeline" aria-label="Preparation steps">
            {prepStages.map((step) => (
              <li key={step.id} style={{ flexGrow: step.count }} data-step={step.id}>
                <i />
                {step.title}
              </li>
            ))}
          </ol>

          {status === 'loading' && (
            <p className="nk-frame-note nk-hero-note" role="status">
              Loading the pour…
            </p>
          )}
          {status === 'error' && (
            <div className="nk-frame-note nk-hero-note flex items-center gap-3" role="alert">
              <span>Part of the pour did not load.</span>
              <button type="button" className="nk-link" onClick={() => cacheRef.current?.retry()}>
                Try again
              </button>
            </div>
          )}

          <div ref={wipe} className="nk-wipe" style={{ backgroundImage: `url(${prepAsset('cream-wipe.svg')})` }} data-testid="wipe" />
        </div>
      </section>

      <CreamRipple refs={{ ready, ripple, anchor, shadow, heading, panel }} />

      {/* The one glass that travels. Pinned over both sections, it comes to rest with the lower one. */}
      <div ref={layer} className="nk-glass-layer" style={{ top: `${lengths.film}svh`, height: `${lengths.handoff + 100}svh` }} aria-hidden="true">
        <div ref={pin} className="sticky top-0 h-[100svh]">
          <img ref={glass} src={prepAsset('glass.webp')} alt="" className="nk-glass" style={{ visibility: 'hidden' }} data-testid="travel-glass" />
        </div>
      </div>
    </div>
  )
}

export default function FilmedPreparation() {
  const reduced = useReducedMotion()
  const narrow = useMediaQuery('(max-width: 899px)')
  if (reduced) return <StillPreparation />
  return <ScrollPreparation narrow={narrow} />
}
