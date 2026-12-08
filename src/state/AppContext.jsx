import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useState } from 'react'
import { CART_STORAGE_KEY, cartReducer, loadCart, saveCart } from '../lib/cart.js'
import { activeRecipe, initialStudio, studioReducer } from './studio.js'
import { progressStore } from './valueStore.js'
import { glideTo, settleScroll } from '../lib/smoothScroll.js'

const AppContext = createContext(null)

const safeStorage = () => {
  try {
    return window.localStorage
  } catch {
    return { getItem: () => null, setItem: () => {} }
  }
}

// Layout position, which ignores the tilt a section may be wearing while it slides in.
const layoutTop = (node) => {
  let top = 0
  for (let el = node; el; el = el.offsetParent) top += el.offsetTop
  return top
}

export function scrollToId(id, { focus = false, smooth = false, glide = 0, glideFrom } = {}) {
  const node = document.getElementById(id)
  if (!node) return
  settleScroll()
  const top = layoutTop(node)
  const start = glideFrom && document.getElementById(glideFrom)
  if (!glide || !glideTo(top, glide, start ? layoutTop(start) : undefined)) window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' })
  if (focus) {
    const target = node.querySelector('[data-focus-target]') ?? node
    target.focus({ preventScroll: true })
  }
}

export function AppProvider({ children }) {
  const [studio, dispatch] = useReducer(studioReducer, undefined, initialStudio)
  const [lines, cartDispatch] = useReducer(cartReducer, undefined, () => loadCart(safeStorage()))
  const [drawer, setDrawer] = useState(null)
  // The confirmation shown before switching the Preparation section to the filmed recipe (opened from the header).
  const [askCinematic, setAskCinematic] = useState(false)

  useEffect(() => saveCart(safeStorage(), lines), [lines])

  // Another tab changed the bag.
  useEffect(() => {
    const sync = (event) => {
      if (event.key === CART_STORAGE_KEY) cartDispatch({ type: 'replace', lines: loadCart(safeStorage()) })
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  useLayoutEffect(() => progressStore.set(0), [studio.session])

  const chooseCoffee = useCallback((coffeeId, temperature) => {
    dispatch({ type: 'selectCoffee', coffeeId, temperature })
    setDrawer(null)
    // Wait for the dialog to close and the reset sections to collapse before scrolling.
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('make', { focus: true })))
  }, [])

  // Picks a coffee and has it ready at the hand-off (as "Finish my coffee" does), without the filmed pour.
  const serveCoffee = useCallback((coffeeId, temperature) => {
    dispatch({ type: 'selectCoffee', coffeeId, temperature })
    dispatch({ type: 'prepare' })
    setDrawer(null)
    requestAnimationFrame(() => {
      progressStore.set(1)
      dispatch({ type: 'complete' })
    })
  }, [])

  const drink = useMemo(() => activeRecipe(studio), [studio])

  const value = useMemo(
    () => ({ studio, drink, dispatch, lines, cartDispatch, drawer, setDrawer, askCinematic, setAskCinematic, chooseCoffee, serveCoffee }),
    [studio, drink, lines, drawer, askCinematic, chooseCoffee, serveCoffee],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const useApp = () => useContext(AppContext)
