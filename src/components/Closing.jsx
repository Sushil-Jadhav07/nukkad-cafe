import { useRef } from 'react'
import { asset } from '../lib/catalog.js'
import { clamp01 } from '../lib/stages.js'
import { useElementSize, useInView, useMergedRef, useReducedMotion, useScrollFrame } from '../hooks/index.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import CupImage from './CupImage.jsx'
import Icon from './Icon.jsx'
import './closing-lineup.css'

// Left position (%), height as a share of the tallest cup, depth (higher sits in front). The cups stand on an
// arc: the middle one highest, the outer ones lower and tipped outward (see `arc`). `d` is the reveal delay.
const LINEUP = [
  { cup: 'americano', x: 15, h: 0.76, z: 2, d: 260, bob: 5.4 },
  { cup: 'iced-caramel', x: 31, h: 0.82, z: 3, d: 130, bob: 6.2 },
  { cup: 'flat-white', x: 50, h: 1, z: 5, d: 0, bob: 5.8 },
  { cup: 'mocha', x: 69, h: 0.88, z: 4, d: 130, bob: 6.6 },
  { cup: 'espresso', x: 85, h: 0.52, z: 3, d: 260, bob: 5 },
]
const ARC_REACH = 35 // percent from the middle to the outer cups
const arc = (x) => {
  const t = (x - 50) / ARC_REACH
  return { drop: t * t, tilt: t * 9 }
}

const BEANS = [
  { x: 4, y: 30, w: 120, r: -24, depth: 90, blur: 0 },
  { x: 91, y: 12, w: 96, r: 38, depth: 140, blur: 0 },
  { x: 23, y: 48, w: 54, r: 70, depth: 40, blur: 3 },
  { x: 77, y: 44, w: 66, r: -52, depth: 60, blur: 2 },
  { x: 6, y: 62, w: 118, r: 20, depth: 130, blur: 1 },
]

export default function Closing() {
  const { setDrawer } = useApp()
  const section = useRef(null)
  const reduced = useReducedMotion()
  const [nearRef, near] = useInView('40% 0px', true)
  const [sizeRef, { width }] = useElementSize()
  const [seenRef, shown] = useInView('0px 0px -18% 0px', true)
  const stageRef = useMergedRef(sizeRef, seenRef)
  const tallest = Math.min(400, Math.max(170, width * 0.28))
  // How far the outer cups sit below the middle one.
  const sag = tallest * 0.2
  const height = tallest + sag + 44

  useScrollFrame(
    section,
    (rect, vh) => {
      const p = clamp01((vh - rect.top) / (rect.height || 1))
      section.current.style.setProperty('--drift', (1 - p).toFixed(3))
    },
    !reduced,
  )

  const go = (event, id) => {
    event.preventDefault()
    scrollToId(id, { focus: true })
  }

  return (
    <div ref={nearRef}>
      <section
        ref={section}
        id="closing"
        aria-labelledby="closing-title"
        data-in={shown ? '' : undefined}
        className="relative overflow-hidden bg-burgundy-deep bg-cover text-cream"
        style={near ? { backgroundImage: `url(${asset('assets/ui/closing-background.svg')})` } : undefined}
      >
        {near &&
          BEANS.map((bean) => (
            <img
              key={`${bean.x}-${bean.y}`}
              src={asset('assets/decor/coffee-bean.webp')}
              alt=""
              loading="lazy"
              className="cl-bean pointer-events-none absolute z-0 max-sm:scale-60"
              style={{
                left: `${bean.x}%`,
                top: `${bean.y}%`,
                width: bean.w * 1.4,
                marginLeft: -bean.w * 0.3,
                filter: bean.blur ? `blur(${bean.blur}px)` : undefined,
                translate: `0 calc(var(--drift, 0) * ${bean.depth}px)`,
                rotate: `${bean.r}deg`,
                '--d': `${bean.x * 12}ms`,
                '--bob': `${6 + (bean.y % 5)}s`,
              }}
            />
          ))}

        {/* The line stands behind the cups: the stage below pulls up over its lower half. */}
        <div className="relative z-10 mx-auto flex max-w-[1360px] flex-col items-center px-5 pt-24 text-center sm:pt-28">
          <h2 id="closing-title" data-focus-target tabIndex={-1} className="cl-title">
            A little pause.
            <br />
            A proper coffee.
          </h2>
        </div>

        <div
          ref={stageRef}
          className="cl-stage relative z-20 mx-auto max-w-[1180px]"
          style={{ height }}
          role="img"
          aria-label="Five NUKKAD cups lined up: black coffee, iced caramel latte, flat white, mocha and espresso"
        >
          <span className="cl-glow" aria-hidden="true" />
          {near &&
            width > 0 &&
            LINEUP.map((item) => {
              const { drop, tilt } = arc(item.x)
              return (
                <div
                  key={item.cup}
                  className="absolute"
                  style={{
                    left: `${item.x}%`,
                    bottom: 14 + sag - drop * sag,
                    zIndex: item.z,
                    translate: `-50% calc(var(--drift, 0) * ${item.z * 16}px)`,
                  }}
                >
                  <div className="cl-arc" style={{ '--rot': `${tilt.toFixed(2)}deg`, '--d': `${item.d}ms`, '--bob': `${item.bob}s` }}>
                    <span className="cl-shadow" style={{ width: tallest * item.h * 0.78 }} />
                    <div className="cl-bob">
                      <CupImage src={asset(`assets/cups/${item.cup}.webp`)} height={tallest * item.h} />
                    </div>
                  </div>
                </div>
              )
            })}
        </div>

        <div className="relative z-30 flex justify-center px-5">
          <button type="button" className="nk-btn nk-btn-light text-lg" onClick={() => scrollToId('make', { focus: true })}>
            Make yours
            <Icon name="arrow" className="size-5" />
          </button>
        </div>

        <footer className="relative z-10 px-5 pt-8 pb-5 sm:px-10">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-x-10 gap-y-4">
            <img src={asset('assets/brand/wordmark-light.svg')} alt="NUKKAD Coffee House" className="h-20 w-60 object-cover" loading="lazy" />
            <p className="max-w-xs text-sm">NUKKAD is a concept café. Prices are for demonstration; nothing is ordered or charged.</p>
          </div>
          {/* A thin line, then the links with dividers at the left and the copyright at the right. */}
          <div className="mx-auto mt-6 max-w-[1360px] border-t border-cream/55 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 text-[15px]">
              <nav aria-label="Footer" className="flex flex-wrap items-center gap-y-2">
                {[
                  ['moods', 'Coffee'],
                  ['story', 'Our café'],
                  ['visit', 'Contact'],
                  ['make', 'Make yours'],
                ].map(([id, label]) => (
                  <a key={id} href={`#${id}`} className="nk-link cl-foot-link" onClick={(event) => go(event, id)}>
                    {label}
                  </a>
                ))}
                <button type="button" className="nk-link cl-foot-link" onClick={() => setDrawer('bag')}>
                  Your bag
                </button>
              </nav>
              <p className="text-sm font-semibold tracking-[0.04em] uppercase">© {new Date().getFullYear()} NUKKAD Coffee House</p>
            </div>
          </div>
        </footer>
      </section>
    </div>
  )
}
