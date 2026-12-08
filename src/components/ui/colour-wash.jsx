// Adapted from the 21st.dev "colour wash" slider (TSX) to this project's JavaScript stack.
// Changes: the photo card is any node you pass, images preload only when the section is near,
// arrow keys act only while focus is inside, and autoplay has a pause button.
import { useCallback, useEffect, useRef, useState } from 'react'

const EASE = 'cubic-bezier(0.76, 0, 0.24, 1)'
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A full-screen slider where three things change together: the background colour washes across from the side
 * you're heading, the giant word rolls out through a mask as the next rolls in, and the subject swings out one
 * side as the next swings in from the other. The subject leans toward the pointer.
 *
 * slides: { id, src, word, title, caption, colour, ink } — keep ink at 4.5:1 or more against colour.
 *
 * Optional, and off unless passed (so other uses are unchanged):
 *  - renderBackdrop(slide, leaving): drawn on the colour, behind the word, and washed in with it.
 *  - renderOverlay(slide, leaving): drawn over the word, behind the subject; the old one is kept while it leaves.
 *  - loadSlide(slide): a promise for extra pictures the slide needs, awaited with its image before the slide moves in.
 *  While the pointer leans the subject, --lean-x and --lean-y (-1 to 1) are set on the section for depth effects.
 */
export function ColourWash({
  slides,
  renderMedia,
  renderBackdrop,
  renderOverlay,
  loadSlide,
  renderAction,
  heading,
  interval = 5,
  duration = 1.1,
  near = true,
  mediaRef,
  label = 'Featured',
  id,
  className = '',
}) {
  const host = useRef(null)
  const card = useRef(null)
  const line = useRef(null)
  const [index, setIndex] = useState(0)
  const [prev, setPrev] = useState(null)
  const [held, setHeld] = useState(false)
  const state = useRef({ index: 0, busy: false, offscreen: false, held: false, timer: null, release: 0 })
  const goRef = useRef(() => {})
  const n = slides.length

  useEffect(() => {
    if (!near) return
    slides.forEach((slide) => {
      const img = new Image()
      img.src = slide.src
      img.decode().catch(() => {})
    })
  }, [slides, near])

  const sync = () => {
    const s = state.current
    if (s.offscreen || s.held) s.timer?.pause()
    else s.timer?.play()
  }

  // The countdown: the line fills from the left over the interval, then the next slide comes.
  const countdown = useCallback(() => {
    const s = state.current
    const el = line.current
    s.timer?.cancel()
    s.timer = null
    if (!el || !interval || reducedMotion()) return
    const timer = el.animate(
      { transform: ['scaleX(0)', 'scaleX(1)'], transformOrigin: ['left', 'left'] },
      { duration: interval * 1000, easing: 'linear', fill: 'forwards' },
    )
    if (s.offscreen || s.held) timer.pause()
    timer.onfinish = () => goRef.current(s.index + 1)
    s.timer = timer
  }, [interval])

  const go = useCallback(
    (to) => {
      const s = state.current
      if (s.busy || n < 2) return
      const next = ((to % n) + n) % n
      if (next === s.index) return
      const dir = to > s.index ? 1 : -1
      s.busy = true
      // The filled part of the line drains away to the right rather than snapping back.
      const timer = s.timer
      const k = timer && interval ? Math.min(1, Number(timer.currentTime ?? 0) / (interval * 1000)) : 0
      timer?.cancel()
      s.timer = null
      if (k > 0) {
        line.current?.animate({ transform: [`scaleX(${k})`, 'scaleX(0)'], transformOrigin: ['right', 'right'] }, { duration: 600, easing: EASE })
      }
      const img = new Image()
      img.src = slides[next].src
      Promise.all([img.decode().catch(() => {}), loadSlide?.(slides[next])?.catch?.(() => {})])
        .then(() => {
          setPrev({ index: s.index, dir })
          s.index = next
          setIndex(next)
          s.release = setTimeout(
            () => {
              s.busy = false
              countdown()
            },
            duration * 1000 + 150,
          )
        })
    },
    [n, slides, duration, interval, countdown],
  )

  useEffect(() => {
    goRef.current = go
  })

  // Start the clock, and hold it while the slider is off screen.
  useEffect(() => {
    countdown()
    const el = host.current
    const s = state.current
    const observer = new IntersectionObserver(
      (entries, _observer, entry = entries.at(-1)) => {
        s.offscreen = !entry.isIntersecting
        sync()
      },
      { threshold: 0.35 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      clearTimeout(s.release)
      s.busy = false
      s.timer?.cancel()
    }
  }, [countdown]) // eslint-disable-line react-hooks/exhaustive-deps

  const hold = () => {
    state.current.held = !held
    setHeld(!held)
    sync()
  }

  // Keys, swipes, and the subject leaning softly toward the pointer.
  useEffect(() => {
    const el = host.current
    const s = state.current
    const reduced = reducedMotion()
    const aim = { x: 0, y: 0 }
    const lean = { x: 0, y: 0 }
    let raf = 0
    let visible = false
    // The lean runs a frame loop only while it's catching up with the pointer, and only on screen.
    let running = false
    let then = performance.now()
    const tick = () => {
      const now = performance.now()
      // The same easing as 0.07 a frame at 60 frames a second, whatever the display's rate.
      const k = 1 - Math.pow(0.93, Math.min(0.1, (now - then) / 1000) * 60)
      then = now
      if (!visible || !card.current) {
        running = false
        return
      }
      lean.x += (aim.x - lean.x) * k
      lean.y += (aim.y - lean.y) * k
      if (Math.abs(aim.x - lean.x) + Math.abs(aim.y - lean.y) < 0.002) {
        lean.x = aim.x
        lean.y = aim.y
        running = false
      } else raf = requestAnimationFrame(tick)
      card.current.style.transform = `rotateX(${(-lean.y * 8).toFixed(3)}deg) rotateY(${(lean.x * 10).toFixed(3)}deg)`
      el.style.setProperty('--lean-x', lean.x.toFixed(3))
      el.style.setProperty('--lean-y', lean.y.toFixed(3))
    }
    const wake = () => {
      if (running || !visible || reduced) return
      running = true
      then = performance.now()
      raf = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver((entries, _observer, entry = entries.at(-1)) => {
      visible = entry.isIntersecting
      wake()
    })
    observer.observe(el)

    const onKey = (e) => {
      if (e.key === 'ArrowRight') go(s.index + 1)
      if (e.key === 'ArrowLeft') go(s.index - 1)
    }
    let start = null
    const move = (e) => {
      if (e.pointerType !== 'mouse') return
      const box = el.getBoundingClientRect()
      aim.x = ((e.clientX - box.left) / box.width) * 2 - 1
      aim.y = ((e.clientY - box.top) / box.height) * 2 - 1
      wake()
    }
    const leave = () => {
      aim.x = 0
      aim.y = 0
      wake()
    }
    const down = (e) => {
      start = e.target.closest('button') ? null : { x: e.clientX, y: e.clientY }
    }
    const up = (e) => {
      if (!start) return
      const dx = e.clientX - start.x
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - start.y)) go(s.index + (dx < 0 ? 1 : -1))
      start = null
    }
    el.addEventListener('keydown', onKey)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointerup', up)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      el.removeEventListener('keydown', onKey)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
    }
  }, [go])

  const slide = slides[index]
  const dir = prev?.dir ?? 1
  const ms = duration * 1000
  const moving = (name, delay = 0) => (prev ? `${name} ${ms}ms ${EASE} ${delay}ms both` : undefined)

  const word = (i, leaving) => (
    <div
      key={leaving ? `out-${i}-${index}` : `in-${i}`}
      className={`[grid-area:1/1] whitespace-nowrap ${leaving ? 'wash-leave' : ''}`}
      // Longer words are set smaller so that every name fits the screen.
      style={{ color: slides[i].ink, fontSize: `min(24rem, ${slides[i].wordSize ?? Math.min(30, 140 / slides[i].word.length)}vw)` }}
    >
      {[...slides[i].word].map((ch, k) => (
        <span
          key={k}
          className="wash-move inline-block"
          style={{ '--dir': dir, animation: moving(leaving ? 'wash-down' : 'wash-up', k * 45 + (leaving ? 0 : 120)) }}
        >
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </div>
  )

  const subject = (i, leaving) => (
    <div
      key={leaving ? `out-${i}-${index}` : `in-${i}`}
      className={`wash-move absolute inset-0 ${leaving ? 'wash-leave' : ''}`}
      style={{ '--dir': dir, animation: moving(leaving ? 'wash-card-out' : 'wash-card-in', leaving ? 0 : 60) }}
      aria-hidden={leaving || undefined}
    >
      {renderMedia(slides[i], leaving)}
    </div>
  )

  return (
    <section
      id={id}
      ref={host}
      aria-roledescription="carousel"
      aria-label={label}
      className={`relative h-svh min-h-[38rem] touch-pan-y overflow-hidden transition-[color] duration-1000 select-none ${className}`}
      style={{ color: slide.ink }}
    >
      {/* The old colour stays underneath while the new one washes across from the side we're heading. */}
      <div aria-hidden="true" className="absolute inset-0" style={{ background: slides[prev ? prev.index : index].colour }}>
        {renderBackdrop?.(slides[prev ? prev.index : index], true)}
      </div>
      <div
        key={`wash-${index}`}
        aria-hidden="true"
        className="wash-move absolute inset-0"
        style={{ background: slide.colour, animation: moving(dir > 0 ? 'wash-from-right' : 'wash-from-left') }}
      >
        {renderBackdrop?.(slide, false)}
      </div>

      {heading}

      {/* The giant word, clipped top and bottom only. On a phone it sits higher, so the subject only overlaps its foot. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[30%] grid -translate-y-1/2 justify-items-center py-[0.12em] leading-[0.8] font-extrabold tracking-[-0.05em] uppercase [clip-path:inset(0_-50vw)] sm:top-[46%]"
      >
        {prev && prev.index !== index && word(prev.index, true)}
        {word(index, false)}
      </div>

      {renderOverlay && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {prev && prev.index !== index && <div key={`ov-out-${prev.index}-${index}`}>{renderOverlay(slides[prev.index], true)}</div>}
          <div key={`ov-in-${index}`}>{renderOverlay(slide, false)}</div>
        </div>
      )}

      <div className="absolute top-[47%] left-1/2 w-[54vw] -translate-x-1/2 -translate-y-1/2 [perspective:1200px] max-sm:[@media(max-height:700px)]:top-[44%] max-sm:[@media(max-height:700px)]:w-[40vw] sm:top-1/2 sm:w-[clamp(260px,min(36vw,46svh),380px)]">
        <div ref={card} className="relative [transform-style:preserve-3d]">
          <div ref={mediaRef} className="relative aspect-[4/5]">
            {prev && prev.index !== index && subject(prev.index, true)}
            {subject(index, false)}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-[5vw] bottom-[4vh]">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="max-w-[24rem]">
            <Swap index={index} prev={prev} className="text-[clamp(1.5rem,2.8vw,2.5rem)] leading-none font-extrabold tracking-[-0.03em]">
              {(i) => slides[i].title}
            </Swap>
            <Swap index={index} prev={prev} delay={90} className="mt-1 text-base leading-snug">
              {(i) => slides[i].caption}
            </Swap>
          </div>
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-3">
            {renderAction?.(slide)}
            {[-1, 1].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => go(index + d)}
                aria-label={d < 0 ? 'Previous coffee' : 'Next coffee'}
                className="wash-btn"
              >
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <path d={d < 0 ? 'M11 4 6 9l5 5' : 'm7 4 5 5-5 5'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            ))}
            {interval > 0 && (
              <button type="button" onClick={hold} aria-label={held ? 'Resume slideshow' : 'Pause slideshow'} className="wash-btn wash-hold">
                <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                  {held ? <path d="M6 4l8 5-8 5z" /> : <path d="M5 4h3v10H5zM10 4h3v10h-3z" />}
                </svg>
              </button>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-4 text-sm font-bold tabular-nums">
          <span>{String(index + 1).padStart(2, '0')}</span>
          <div aria-hidden="true" className="relative h-px flex-1">
            <div className="absolute inset-0 bg-current opacity-30" />
            <div ref={line} className="absolute inset-0 origin-left scale-x-0 bg-current" />
          </div>
          <span>{String(n).padStart(2, '0')}</span>
        </div>
      </div>
      {/* Announced only while the visitor is driving, so autoplay stays quiet. */}
      <p className="sr-only" aria-live={held || !interval ? 'polite' : 'off'}>
        {index + 1} of {n}: {slide.title}
      </p>
      <style>{`
        @keyframes wash-from-right { from { clip-path: ellipse(0% 75% at 100% 50%); } to { clip-path: ellipse(150% 150% at 100% 50%); } }
        @keyframes wash-from-left { from { clip-path: ellipse(0% 75% at 0% 50%); } to { clip-path: ellipse(150% 150% at 0% 50%); } }
        @keyframes wash-up { from { transform: translateY(calc(var(--dir) * 170%)); } to { transform: none; } }
        @keyframes wash-down { from { transform: none; } to { transform: translateY(calc(var(--dir) * -170%)); } }
        @keyframes wash-card-in { from { transform: translate3d(calc(var(--dir) * (50vw + 120%)), 8vh, 0) rotate(calc(var(--dir) * 16deg)); } to { transform: none; } }
        @keyframes wash-card-out { from { transform: none; } to { transform: translate3d(calc(var(--dir) * (-50vw - 120%)), 8vh, 0) rotate(calc(var(--dir) * -16deg)); } }
        .wash-btn { display: grid; width: 3rem; height: 3rem; place-items: center; border-radius: 999px; border: 1.5px solid currentColor; transition: transform 0.18s; }
        .wash-btn:active { transform: scale(0.94); }
        .wash-btn:focus-visible { outline: 3px solid currentColor; outline-offset: 3px; }
        @media (max-width: 399px) { .wash-btn { width: 2.75rem; height: 2.75rem; } }
        @media (prefers-reduced-motion: reduce) { .wash-move { animation: none !important; } .wash-leave, .wash-hold { display: none; } }
      `}</style>
    </section>
  )
}

/** Old and new text in one cell: the old leaves and the new arrives in the direction of travel. */
function Swap({ index, prev, delay = 0, className = '', children }) {
  const dir = prev?.dir ?? 1
  const part = (i, leaving) => (
    <span className="inline-block py-[0.15em] [clip-path:inset(0_-0.3em)]">
      <span
        className="wash-move inline-block"
        style={{ '--dir': dir, animation: prev ? `${leaving ? 'wash-down' : 'wash-up'} 1s ${EASE} ${delay + (leaving ? 0 : 120)}ms both` : undefined }}
      >
        {children(i)}
      </span>
    </span>
  )
  return (
    <div className={`grid ${className}`}>
      {prev && prev.index !== index && (
        <div key={`out-${prev.index}-${index}`} aria-hidden="true" className="wash-leave [grid-area:1/1]">
          {part(prev.index, true)}
        </div>
      )}
      <div key={`in-${index}`} className="[grid-area:1/1]">
        {part(index, false)}
      </div>
    </div>
  )
}

export default ColourWash
