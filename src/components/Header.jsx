import { useCallback, useEffect, useRef, useState } from 'react'
import { cartCount } from '../lib/cart.js'
import { asset } from '../lib/catalog.js'
import { settleScroll } from '../lib/smoothScroll.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import PrepModeMenu from './PrepModeMenu.jsx'

const LINKS = [
  ['moods', 'Menu'],
  ['make', 'Make yours'],
]

const COLLAPSED_WIDTH = 52 // px; the round button (3.25rem)
const HIDE_AFTER = 150 // px scrolled before the pill may shrink
const REOPEN_AFTER = 80 // px scrolled back up before it opens again
const MOVE_MS = 480

/**
 * A small glass pill at the top centre. Scrolling down shrinks it to a round button so it stays out of the way;
 * scrolling up a little, or tapping the button, opens it again. Only width, opacity and transform change.
 */
export default function Header() {
  const { lines, setDrawer } = useApp()
  const [overHero, setOverHero] = useState(true)
  const [overPour, setOverPour] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [moving, setMoving] = useState(false)
  const [width, setWidth] = useState(null)
  const count = cartCount(lines)
  const nav = useRef(null)
  const row = useRef(null)
  const open = useRef(true)
  const lastY = useRef(0)
  const shrankAt = useRef(0)
  const focusAfter = useRef(false)

  const set = useCallback((next) => {
    open.current = next
    setExpanded(next)
    setMoving(true)
  }, [])

  // The pill is as wide as its content; measured so the width can be animated.
  useEffect(() => {
    const measure = () => row.current && setWidth(Math.ceil(row.current.offsetWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!moving) return undefined
    const timer = setTimeout(() => setMoving(false), MOVE_MS)
    return () => clearTimeout(timer)
  }, [moving, expanded])

  useEffect(() => {
    if (expanded && focusAfter.current) {
      focusAfter.current = false
      row.current?.querySelector('a, button')?.focus({ preventScroll: true })
    }
  }, [expanded])

  useEffect(() => {
    const update = () => {
      const arrival = document.getElementById('arrival')
      setOverHero(!arrival || arrival.getBoundingClientRect().bottom > 80)
      const pour = document.querySelector('main [data-native-scroll]')?.getBoundingClientRect()
      setOverPour(Boolean(pour) && pour.top < 80 && pour.bottom > 80)

      const y = window.scrollY
      // Not while someone is using the pill with the keyboard, or has the Preparation menu open.
      const busy = nav.current?.querySelector(':focus-visible, .pm-trigger[aria-expanded="true"]')
      if (open.current && y > lastY.current + 2 && y > HIDE_AFTER && !busy) {
        shrankAt.current = y
        set(false)
      } else if (!open.current) {
        // The turning point is the furthest point reached while shrunk; opening needs a short scroll back up from there.
        shrankAt.current = Math.max(shrankAt.current, y)
        if (y < 100 || (y < lastY.current - 2 && shrankAt.current - y > REOPEN_AFTER)) set(true)
      }
      lastY.current = y
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [set])

  const go = (event, id) => {
    event.preventDefault()
    // Going down to "Pick a cup" glides, so the sections on the way are seen.
    const below = id === 'moods' && document.getElementById(id)?.getBoundingClientRect().top > 0
    // From inside the opening, start just after it: gliding would fast-forward the whole film.
    const inOpening = below && document.getElementById('arrival').getBoundingClientRect().bottom > window.innerHeight + 1
    scrollToId(id, { focus: true, glide: below ? 2.8 : 0, glideFrom: inOpening ? 'make' : undefined })
  }

  return (
    // Over the filmed scenes the wheel stays native on the header too, as it does on the film itself.
    <header className="nk-header" data-lenis-prevent={overHero || overPour || undefined} onWheel={overHero || overPour ? settleScroll : undefined}>
      <div
        ref={nav}
        className="nk-pill-nav"
        data-collapsed={expanded ? undefined : ''}
        data-moving={moving ? '' : undefined}
        style={width ? { width: expanded ? width : COLLAPSED_WIDTH } : undefined}
      >
        <nav aria-label="Main" ref={row} className="nk-pill-row" inert={!expanded}>
          <a href="#arrival" className="nk-brand" onClick={(event) => go(event, 'arrival')} aria-label="NUKKAD Coffee House, back to the street">
            <img src={asset('assets/brand/wordmark-light.svg')} alt="" />
          </a>
          {LINKS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="nk-nav-link" onClick={(event) => go(event, id)}>
              {label}
            </a>
          ))}
          <PrepModeMenu />
          <button type="button" className="nk-nav-link nk-nav-bag" onClick={() => setDrawer('bag')} aria-haspopup="dialog">
            <Icon name="bag" className="hidden size-5 sm:block" />
            <span>Bag</span>
            <span className="tabular-nums" data-testid="bag-count">({count})</span>
          </button>
        </nav>
        <button
          type="button"
          className="nk-pill-dot"
          aria-label={count ? `Open menu, ${count} in bag` : 'Open menu'}
          aria-expanded={expanded}
          tabIndex={expanded ? -1 : 0}
          aria-hidden={expanded || undefined}
          onClick={() => {
            focusAfter.current = true
            set(true)
          }}
        >
          <Icon name="menu" className="size-6" />
          {count > 0 && <span className="nk-pill-count">{count}</span>}
        </button>
      </div>
    </header>
  )
}
