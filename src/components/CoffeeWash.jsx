import { menu } from '../lib/catalog.js'
import { formatPrice } from '../lib/pricing.js'
import { preloadSlide, slides as layered, softEnds } from '../lib/paperCup.js'
import { useElementSize, useInView } from '../hooks/index.js'
import { useEffect } from 'react'
import { serveCupToHandoff } from '../lib/serveFlight.js'
import { useApp } from '../state/AppContext.jsx'
import ColourWash from './ui/colour-wash.jsx'
import CupVisible from './CupVisible.jsx'
import Icon from './Icon.jsx'
import './coffee-wash-layers.css'

// One colour world per coffee, picked so the cup stands out and the text stays readable.
// `height` is the cup's share of the stage, so an espresso stays an espresso.
const LOOKS = {
  espresso: { word: 'Gully', colour: '#4b2025', ink: '#fbf0dc', height: 0.58, note: 'Short, dark and direct.' },
  americano: { word: 'Black', colour: '#e8c39a', ink: '#4b2025', height: 0.97, note: 'Long, clean, no milk.' },
  'flat-white': { word: 'White', colour: '#a8440f', ink: '#fff6e8', height: 0.95, note: 'Silky milk, thin foam.' },
  'vanilla-latte': { word: 'Vanilla', colour: '#c98a6d', ink: '#2a0f12', height: 0.93, note: 'Soft and sweet over ice.' },
  'caramel-latte': { word: 'Chowk', wordSize: 24, colour: '#6e2f10', ink: '#ffe6bf', height: 0.93, note: 'Caramel through cold milk.' },
  mocha: { word: 'Mocha', wordSize: 23.5, colour: '#2a1216', ink: '#f6d3b0', height: 0.97, note: 'Chocolate after dark.' },
}

// The cups, background, circle and ingredients come from the six-layer artwork (lib/paperCup.js);
// the words, colours, notes, names, prices and sizes are the ones this section always had.
// Gully Espresso comes last; the others keep the menu's order.
const ORDER = [...menu.filter((coffee) => coffee.id !== 'espresso'), ...menu.filter((coffee) => coffee.id === 'espresso')]
const SLIDES = ORDER.map((coffee) => {
  const art = layered.find((entry) => entry.id === coffee.id)
  return {
    id: coffee.id,
    src: art.cup.src,
    art,
    title: coffee.name,
    caption: `From ${formatPrice(coffee.basePrice)}. ${LOOKS[coffee.id].note}`,
    temperature: coffee.defaultTemperature,
    ...LOOKS[coffee.id],
  }
})

// The layer pictures a slide needs are fetched before it moves in (but never for longer than this).
const LOAD_LIMIT_MS = 2500
const loadSlide = (slide) => {
  let limit
  const waited = new Promise((resolve) => {
    limit = setTimeout(resolve, LOAD_LIMIT_MS)
  })
  return Promise.race([preloadSlide(slide.art), waited]).finally(() => clearTimeout(limit))
}

// Each cup leans a little, and a different way, so they do not stand like a row of bottles (degrees).
const CUP_TILT = { espresso: -6, americano: 5, 'flat-white': -4, 'vanilla-latte': 6, 'caramel-latte': -5, mocha: 4 }

const backdrop = (slide, leaving) => (
  <>
    <img className="cw-bg" src={slide.art.layers.background} alt="" draggable="false" />
    <div className="cw-disc-wrap" style={{ '--disc': slide.art.layers.disc }} {...(leaving ? { 'data-leaving': '' } : {})}>
      <div className="cw-disc-move">
        <div className="cw-disc" />
      </div>
    </div>
  </>
)

const overlay = (slide, leaving) =>
  ['l', 'r'].map((side) => (
    <div key={side} className="cw-ing-wrap" data-side={side} {...(leaving ? { 'data-leaving': '' } : {})}>
      <div className="cw-ing-area">
        <div className="cw-ing-move" style={{ '--k': side === 'l' ? 1 : 0.8 }}>
          <img
            className="cw-ing"
            style={{ '--ratio': slide.art.layers.ratio, ...softEnds(slide.art.layers.softEdges) }}
            src={slide.art.layers.ingredients}
            width={slide.art.layers.ingredientsWidth}
            height={slide.art.layers.ingredientsHeight}
            alt=""
            draggable="false"
          />
        </div>
      </div>
    </div>
  ))

export default function CoffeeWash() {
  const { serveCoffee } = useApp()
  const [nearRef, near] = useInView('50% 0px', true)
  const [stageRef, stage] = useElementSize()

  // The first two slides' layer pictures are ready before the section is reached.
  useEffect(() => {
    if (near) SLIDES.slice(0, 2).forEach((slide) => preloadSlide(slide.art))
  }, [near])

  return (
    <div ref={nearRef} data-testid="coffee-wash">
      <ColourWash
        id="moods"
        label="Six NUKKAD coffees"
        slides={SLIDES}
        near={near}
        mediaRef={stageRef}
        renderBackdrop={backdrop}
        renderOverlay={overlay}
        loadSlide={loadSlide}
        heading={
          <h2 tabIndex={-1} data-focus-target className="absolute inset-x-[5vw] top-24 outline-none text-[clamp(1.25rem,2.2vw,2rem)] leading-tight font-extrabold tracking-[-0.02em]">
            Pick a cup, pick a mood.
          </h2>
        }
        renderMedia={(slide, leaving) =>
          near && stage.height > 0 ? (
            <div className="flex size-full items-end justify-center">
              <div className="relative drop-shadow-[0_26px_30px_rgba(20,6,4,0.35)]">
                <span className="nk-contact cw-contact" style={{ left: '50%', top: '100%', width: stage.width * 0.8 }} />
                <span className="cw-float block">
                  <span className="cw-tilt block" style={{ '--tilt': `${CUP_TILT[slide.id] ?? 0}deg` }}>
                    <CupVisible cup={slide.art.cup} height={stage.height * slide.height} alt={leaving ? '' : `${slide.title} in a NUKKAD cup`} />
                  </span>
                </span>
              </div>
            </div>
          ) : null
        }
        renderAction={(slide) => (
          <button
            type="button"
            className="nk-btn max-[399px]:px-4"
            style={{ background: slide.ink, color: slide.colour }}
            aria-label={`Select this one: ${slide.title}`}
            onClick={(event) => {
              const section = event.currentTarget.closest('#moods')
              // The cup that is on screen now (a leaving slide's copy has no alt text).
              const float = section?.querySelector('img[alt$="in a NUKKAD cup"]')?.closest('.cw-float')
              serveCupToHandoff({ float, serve: () => serveCoffee(slide.id, slide.temperature) })
            }}
          >
            Select this one
            <Icon name="arrow" className="size-4" />
          </button>
        )}
      />
    </div>
  )
}
