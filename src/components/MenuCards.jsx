import { useEffect, useRef, useState } from 'react'
import { asset, menu } from '../lib/catalog.js'
import { formatPrice } from '../lib/pricing.js'
import { cupBounds } from '../lib/presentation.js'
import { signatureRecipe } from '../lib/recipe.js'
import { revealOnce } from '../lib/reveal.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import './menu-cards.css'

// One colour per card, picked so each cup stands out and the name stays readable (card, ink, and the cup's size
// as a share of the card: an espresso stays an espresso). The cups are the café's own photographs.
const LOOKS = {
  espresso: { card: '#f1dcbc', ink: '#4b2025', share: 0.6 },
  americano: { card: '#e8c39a', ink: '#4b2025', share: 0.92 },
  'flat-white': { card: '#b8531c', ink: '#fff6e8', share: 0.92 },
  'vanilla-latte': { card: '#c98a6d', ink: '#2a0f12', share: 0.96 },
  'caramel-latte': { card: '#dda24a', ink: '#3a1a0a', share: 0.96 },
  mocha: { card: '#5a1f2b', ink: '#f6d3b0', share: 0.92 },
}
// The photograph decides hot or iced: the two clear cups hold iced drinks, the paper cups are served hot.
const ICED = ['vanilla-latte', 'caramel-latte']
const served = (coffee) => (ICED.includes(coffee.id) ? 'iced' : 'hot')

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'hot', label: 'Hot' },
  { id: 'iced', label: 'Iced' },
]

const CAN_TILT = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The cup, cropped to its opaque bounds with percentages, so it scales with the card. */
function Cup({ coffee }) {
  const src = asset(coffee.image)
  const b = cupBounds(src)
  return (
    <span className="mc-cup" style={{ aspectRatio: `${b.contentWidth} / ${b.contentHeight}` }}>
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

function Card({ coffee, index, added, onAdd, onOpen }) {
  const look = LOOKS[coffee.id]
  const node = useRef(null)

  // The card follows the pointer: it leans toward it, the cup and name float at different depths, and a soft
  // light slides across the surface. Only for a mouse or pen; a finger just taps.
  const move = (event) => {
    if (event.pointerType === 'touch' || !CAN_TILT()) return
    const box = node.current.getBoundingClientRect()
    const px = (event.clientX - box.left) / box.width - 0.5
    const py = (event.clientY - box.top) / box.height - 0.5
    const el = node.current
    el.dataset.live = ''
    el.style.setProperty('--px', px.toFixed(3))
    el.style.setProperty('--py', py.toFixed(3))
    el.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1))
    el.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1))
  }
  const leave = () => {
    const el = node.current
    delete el.dataset.live
    el.style.setProperty('--px', '0')
    el.style.setProperty('--py', '0')
  }

  return (
    <li
      ref={node}
      className="mc-item"
      style={{ '--i': index, '--card': look.card, '--ink': look.ink, '--share': look.share }}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerCancel={leave}
    >
      <article className="mc-card">
        <span className="mc-surface" aria-hidden="true" />
        <span className="mc-stage" aria-hidden="true">
          <span className="mc-shadow" />
          <Cup coffee={coffee} />
        </span>
        <div className="mc-foot">
          <h3 className="mc-name">{coffee.name}</h3>
          <p className="mc-price">{formatPrice(coffee.basePrice)}</p>
        </div>
        <button type="button" className="mc-open" onClick={() => onOpen(coffee)} aria-label={`Customise ${coffee.name}`} />
        <button
          type="button"
          className="mc-add"
          data-added={added ? '' : undefined}
          onClick={() => onAdd(coffee)}
          aria-label={`Add ${coffee.name} to your bag`}
        >
          <Icon name={added ? 'check' : 'plus'} className="size-5" />
        </button>
      </article>
    </li>
  )
}

/**
 * "Your next usual": the café's drinks as cards. A card opens that drink in the Order Window; the plus puts its
 * signature recipe in the (demo) bag.
 */
export default function MenuCards() {
  const { chooseCoffee, cartDispatch } = useApp()
  const section = useRef(null)
  const [group, setGroup] = useState('all')
  const [added, setAdded] = useState(null)
  const [note, setNote] = useState('')
  const timer = useRef(0)

  useEffect(() => revealOnce(section.current, { threshold: 0.15 }), [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const shown = menu.filter((coffee) => group === 'all' || served(coffee) === group)

  const add = (coffee) => {
    cartDispatch({ type: 'add', recipe: signatureRecipe(coffee.id, served(coffee)) })
    setAdded(coffee.id)
    setNote(`${coffee.name} added to your bag.`)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAdded(null), 1400)
  }

  return (
    <section id="menu" ref={section} aria-labelledby="menu-title" className="mc">
      <div className="mc-inner">
        <p className="mc-kicker">The menu</p>
        <h2 id="menu-title" data-focus-target tabIndex={-1} className="mc-title">
          Your next usual.
        </h2>
        <p className="mc-sub">Choose a favourite. We will take it from here.</p>

        <div className="mc-filters" role="group" aria-label="Filter the menu">
          {FILTERS.map((filter) => (
            <button key={filter.id} type="button" className="mc-pill" aria-pressed={group === filter.id} onClick={() => setGroup(filter.id)}>
              {filter.label}
            </button>
          ))}
        </div>

        <ul className="mc-grid" key={group}>
          {shown.map((coffee, index) => (
            <Card
              key={coffee.id}
              coffee={coffee}
              index={index}
              added={added === coffee.id}
              onAdd={add}
              onOpen={(item) => chooseCoffee(item.id, served(item))}
            />
          ))}
        </ul>
        <p className="sr-only" role="status">
          {note}
        </p>

        <div className="mc-more">
          <p>Choose a drink to customise it, or watch it being prepared.</p>
          <button type="button" className="mc-full" onClick={() => scrollToId('moods', { focus: true })}>
            View full menu
            <Icon name="arrow" className="size-4" />
          </button>
        </div>
      </div>
    </section>
  )
}
