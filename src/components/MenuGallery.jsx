import { useEffect, useRef, useState } from 'react'
import { roomFor } from '../lib/cart.js'
import { asset, menu } from '../lib/catalog.js'
import { formatPrice } from '../lib/pricing.js'
import { cupBounds } from '../lib/presentation.js'
import { signatureRecipe } from '../lib/recipe.js'
import { revealOnce } from '../lib/reveal.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import './menu-gallery.css'

const GALLERY = '/assets/nukkad-coffee-gallery'

// The gallery is drawn on a 1672 x 941 stage. `h` is how tall each of the café's own cups stands on it (the
// espresso is the small one), measured on the opaque part of the photograph, so the cups keep their real proportions.
const HEIGHTS = { espresso: 153, americano: 243, 'flat-white': 225, 'vanilla-latte': 228, 'caramel-latte': 222, mocha: 242 }
// The cup in the photograph decides how a drink is first opened: the two clear cups hold iced drinks.
const PICTURED = { 'vanilla-latte': 'iced', 'caramel-latte': 'iced' }

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'hot', label: 'Hot' },
  { id: 'iced', label: 'Iced' },
]

/** Whether a drink is on the menu for the chosen filter: from the temperatures it is really made in. */
const offered = (coffee, group) => group === 'all' || coffee.temperatures.includes(group)

/**
 * Sends a copy of the cup to the bag in the header: it lifts off, curves up and shrinks into the Bag button, which
 * then gives a small pulse. With reduced motion nothing flies.
 */
function flyToBag(cup) {
  const bag = document.querySelector('.nk-pill-nav[data-collapsed]') ? document.querySelector('.nk-pill-dot') : document.querySelector('.nk-nav-bag')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!cup || !bag || reduced || !cup.animate) return
  const from = cup.getBoundingClientRect()
  const to = bag.getBoundingClientRect()
  const dx = to.left + to.width / 2 - (from.left + from.width / 2)
  const dy = to.top + to.height / 2 - (from.top + from.height / 2)
  const end = Math.min(0.22, 30 / from.height)
  const sway = dx < 0 ? 90 : -90

  const ghost = cup.cloneNode(true)
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: '0',
    zIndex: '90',
    pointerEvents: 'none',
    transformOrigin: '50% 50%',
    willChange: 'transform, opacity',
  })
  document.body.append(ghost)
  const flight = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.5 + sway}px, ${dy * 0.5 - 30}px) scale(${(1 + end) / 2.2}) rotate(${sway > 0 ? 10 : -10}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(0deg)`, opacity: 1, offset: 0.92 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end * 0.6}) rotate(0deg)`, opacity: 0, offset: 1 },
    ],
    { duration: 820, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' },
  )
  flight.onfinish = () => {
    ghost.remove()
    bag.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  }
  flight.oncancel = () => ghost.remove()
}

/** The cup, cropped to its opaque bounds, so its base is the bottom edge of the box and it can stand on the shelf. */
function Cup({ coffee }) {
  const src = asset(coffee.image)
  const b = cupBounds(src)
  return (
    <span className="mg-cup">
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable="false"
        style={{
          width: `${(b.width / b.contentWidth) * 100}%`,
          left: `${(-b.left / b.contentWidth) * 100}%`,
          top: `${(-b.top / b.contentHeight) * 100}%`,
        }}
      />
    </span>
  )
}

/** Width over height of the cup's opaque part, so its box is exactly as wide as the cup. */
const ratio = (coffee) => {
  const b = cupBounds(asset(coffee.image))
  return (b.contentWidth / b.contentHeight).toFixed(4)
}

function Product({ coffee, index, group, added, onChoose, onAdd }) {
  const off = !offered(coffee, group)
  return (
    <li className="mg-item" data-off={off ? '' : undefined} inert={off} aria-hidden={off ? 'true' : undefined} style={{ '--h': HEIGHTS[coffee.id], '--r': ratio(coffee), '--i': index }}
      onClick={() => onChoose(coffee)}
    >
      <div className="mg-stand" aria-hidden="true">
        <span className="mg-contact" />
        <span className="mg-lift">
          <Cup coffee={coffee} />
        </span>
      </div>
      <span className="mg-seg" aria-hidden="true" />
      <div className="mg-info">
        <h3 className="mg-name">
          <button type="button" className="mg-namebtn" aria-label={`Choose ${coffee.name}`}>
            {coffee.name}
          </button>
        </h3>
        <div className="mg-row">
          <p className="mg-price">{formatPrice(coffee.basePrice)}</p>
          {/* The plus puts the drink in the bag (the cup flies there); the name, the cup and the rest of the drink open it in the Order Window. */}
          <button
            type="button"
            className="mg-plus"
            data-added={added ? '' : undefined}
            aria-label={`Add ${coffee.name} to your bag`}
            onClick={(event) => {
              event.stopPropagation()
              onAdd(coffee, event.currentTarget.closest('.mg-item').querySelector('.mg-cup'))
            }}
          >
            <Icon name={added ? 'check' : 'plus'} className="mg-plus-icon" />
          </button>
        </div>
      </div>
    </li>
  )
}

function Shelf({ name, children }) {
  return (
    <div className={`mg-shelf mg-shelf-${name}`}>
      <div className="mg-board" aria-hidden="true">
        <img className="mg-wallshadow" src={`${GALLERY}/shelf-wall-shadow.svg`} alt="" />
        <img className="mg-wood" src={`${GALLERY}/gallery-shelf.webp`} alt="" loading="lazy" decoding="async" />
      </div>
      <ul className="mg-items">{children}</ul>
    </div>
  )
}

/**
 * "Your next usual", as a coffee gallery: the café's six cups standing on two wall shelves. The menu data is the
 * only source of the names and prices; a plus (or the whole drink) opens that drink in the Order Window.
 */
export default function MenuGallery() {
  const { chooseCoffee, lines, cartDispatch } = useApp()
  const section = useRef(null)
  const [group, setGroup] = useState('all')
  const [added, setAdded] = useState(null)
  const [note, setNote] = useState('')
  const timer = useRef(0)

  useEffect(() => revealOnce(section.current, { threshold: 0.2 }), [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const count = menu.filter((coffee) => offered(coffee, group)).length
  const served = (coffee) => (group === 'all' ? (PICTURED[coffee.id] ?? 'hot') : group)
  const choose = (coffee) => chooseCoffee(coffee.id, served(coffee))
  const add = (coffee, cup) => {
    const recipe = signatureRecipe(coffee.id, served(coffee))
    if (roomFor(lines, recipe) < 1) {
      setNote(`${coffee.name} is already at the limit of 9 in the bag.`)
      return
    }
    cartDispatch({ type: 'add', recipe })
    flyToBag(cup)
    setAdded(coffee.id)
    setNote(`${coffee.name} added to your bag.`)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAdded(null), 1500)
  }

  const top = menu.slice(0, 3)
  const low = menu.slice(3, 6)
  const product = (coffee, i) => <Product key={coffee.id} coffee={coffee} index={i} group={group} added={added === coffee.id} onChoose={choose} onAdd={add} />

  return (
    <section id="menu" ref={section} aria-labelledby="menu-title" className="mg">
      <div className="mg-stage">
        <img className="mg-wall" src={`${GALLERY}/gallery-wall.webp`} alt="" aria-hidden="true" loading="lazy" decoding="async" />
        <div className="mg-frame">
          <h2 id="menu-title" data-focus-target tabIndex={-1} className="mg-title">
            <span>Your next</span> <span>usual.</span>
          </h2>
          <p className="mg-sub">Choose a favourite. We will take it from here.</p>

          <div className="mg-filters" role="group" aria-label="Filter the menu">
            {FILTERS.map((filter) => (
              <button key={filter.id} type="button" className="mg-pill" aria-pressed={group === filter.id} onClick={() => setGroup(filter.id)}>
                {filter.label}
              </button>
            ))}
          </div>

          <Shelf name="top">{top.map((coffee, i) => product(coffee, i))}</Shelf>
          <Shelf name="low">{low.map((coffee, i) => product(coffee, i + 3))}</Shelf>

          <button type="button" className="mg-full" onClick={() => scrollToId('moods', { focus: true })}>
            View full menu
            <Icon name="arrow" className="mg-full-icon" />
          </button>
        </div>
      </div>
      <p className="sr-only" role="status">
        {note || (count === menu.length ? `Showing all ${count} drinks.` : `Showing ${count} ${count === 1 ? 'drink' : 'drinks'}.`)}
      </p>
    </section>
  )
}
