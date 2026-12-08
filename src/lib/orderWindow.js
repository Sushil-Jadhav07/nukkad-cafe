import windowData from '../data/order-window.json' with { type: 'json' }
import { FINISH_LABELS, FOAM_LABELS, MILK_LABELS, SIZE_LABELS, SWEETNESS_LABELS, TEMPERATURE_LABELS, asset, getCoffee } from './catalog.js'
import { allowedOptions, sizeMl } from './recipe.js'

// The Order Window: where a cup stands inside the window, and the machine that runs the shutter.

export const windowAsset = (file) => asset(`assets/nukkad-order-window/${file}`)
export const WINDOW = windowData
export const SHUTTER_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'
export const CLOSE_MS = 380
export const HOLD_MS = 90
export const OPEN_MS = 480
/** The shutter's open rest is a little above the aperture so none of it shows. */
export const OPEN_Y = -102

// Distance of the cup's visible base above the aperture's bottom edge, as a share of the aperture's height.
// The sill is a wooden shelf, so the base stands a little way up it, not on its very front edge.
const BASE = 0.035

/**
 * Where a cup's picture sits inside the aperture, in percent of the aperture, so that the VISIBLE cup (not its
 * transparent padding) is centred, stands on the sill and is as tall as the manifest says. Nothing is stretched:
 * the aperture is a fixed share of a square, so its own aspect ratio is known.
 */
export function cupPlacement(coffeeId, aperture = windowData.aperture) {
  const cup = windowData.cups[coffeeId]
  if (!cup) return null
  const visibleH = cup.bottom - cup.top
  const apertureAspect = aperture.height / aperture.width // height / width
  const heightFraction = (cup.ratio * cup.height) / visibleH // picture height / aperture height
  const widthFraction = heightFraction * apertureAspect * (cup.width / cup.height)
  const visibleWidth = ((cup.right - cup.left) / cup.width) * widthFraction
  const bottom = BASE - ((cup.height - cup.bottom) / cup.height) * heightFraction
  const left = 0.5 - ((cup.left + cup.right) / 2 / cup.width) * widthFraction
  const pct = (value) => `${(value * 100).toFixed(3)}%`
  return {
    src: windowAsset(cup.file),
    width: cup.width,
    height: cup.height,
    style: { left: pct(left), bottom: pct(bottom), width: pct(widthFraction), height: pct(heightFraction) },
    // The soft shadow where the base meets the sill.
    shadow: { width: pct(visibleWidth * 0.92), bottom: pct(BASE - 0.022) },
  }
}

/**
 * The recipe as the rows the receipt and the option groups show, from the same rules the customiser has always
 * used: a coffee without milk has no Milk row, and Foam and Topping appear only where the drink can have them.
 */
export function recipeRows(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  const allowed = allowedOptions(recipe.coffeeId, recipe.temperature)
  const rows = [
    { id: 'temperature', label: 'Temperature', icon: recipe.temperature === 'iced' ? 'cold' : 'heat', value: TEMPERATURE_LABELS[recipe.temperature] },
    {
      id: 'size',
      label: coffee.recipeFamily === 'espresso' ? 'Shot' : 'Size',
      icon: 'cup',
      value: `${SIZE_LABELS[recipe.size]} ${sizeMl(recipe)} ml`,
    },
  ]
  if (allowed.milks.length) rows.push({ id: 'milk', label: 'Milk', icon: 'drop', value: MILK_LABELS[recipe.milk] })
  rows.push({ id: 'sweetness', label: 'Sweetness', icon: 'sugar', value: SWEETNESS_LABELS[recipe.sweetness] })
  if (allowed.foams.length > 1) rows.push({ id: 'foam', label: 'Foam', icon: 'foam', value: FOAM_LABELS[recipe.foam] })
  if (allowed.finishes.length > 1) rows.push({ id: 'finish', label: 'Topping', icon: 'swirl', value: FINISH_LABELS[recipe.finish] })
  return rows
}

/**
 * The shutter's state machine: open, loading, closing, closed, opening. Plain logic with its effects handed in, so
 * it can be tested without a browser.
 *
 *  - `requested` is what the visitor asked for last; `displayed` is the cup actually standing in the window.
 *  - Choosing a different coffee loads its picture first (the old cup stays), closes the shutter, swaps while it is
 *    shut, holds a moment, then opens. Same coffee: nothing.
 *  - Clicks during a run only change `requested`. The swap uses the latest one, so animations never stack and
 *    nothing is queued: after opening, if `requested` still differs, one more run starts.
 *  - A picture that fails to load leaves the old cup in place and reports it.
 *
 * effects: {
 *   preload(id): Promise            resolves when the cup picture is decoded, rejects when it cannot be
 *   isLoaded(id): boolean           true when preload(id) already succeeded
 *   move(from, to, ms): Promise     moves the shutter (percent of its own height); rejects when cancelled
 *   cancelMove(): void              stops the move in flight
 *   wait(ms): Promise               resolves later; rejects when cancelled
 *   cancelWait(): void
 *   commit(id): void                the swap itself: recipe, cup, receipt and prices change together
 *   reduced(): boolean              true when the visitor asked for less motion
 *   onChange(snapshot): void        the controller's state, for the UI
 * }
 */
export function createShutter({ displayed, ...effects }) {
  let requested = displayed
  let shown = displayed
  let phase = 'open'
  let failed = null
  let running = false
  let epoch = 0
  let dead = false

  const snapshot = () => ({ phase, requested, displayed: shown, failed })
  const emit = () => !dead && effects.onChange(snapshot())
  const setPhase = (next) => {
    phase = next
    emit()
  }
  const fail = (id) => {
    if (requested === id) requested = shown
    failed = id
  }
  const commit = (id) => {
    if (id === shown) return
    shown = id
    effects.commit(id)
    emit() // the recipe and the cup change in the same render
  }

  async function run() {
    if (running || dead) return
    running = true
    const mine = epoch
    const stale = () => dead || mine !== epoch
    try {
      while (!stale() && requested !== shown) {
        const target = requested
        setPhase('loading')
        try {
          await effects.preload(target)
        } catch {
          if (stale()) break
          fail(target)
          continue
        }
        if (stale()) break
        if (requested !== target) continue // changed while loading: load the newest first, the old cup still showing
        failed = null
        const quiet = effects.reduced()
        if (!quiet) {
          setPhase('closing')
          await effects.move(OPEN_Y, 0, CLOSE_MS)
          if (stale()) break
          setPhase('closed')
        }
        // Fully closed: the latest choice wins. It is usually already loaded; if not, the shutter waits for it.
        let final = requested
        if (final !== target && !effects.isLoaded(final)) {
          try {
            await effects.preload(final)
          } catch {
            if (stale()) break
            fail(final)
            final = shown
          }
          if (stale()) break
        }
        commit(final)
        if (!quiet) {
          await effects.wait(HOLD_MS)
          if (stale()) break
          setPhase('opening')
          await effects.move(0, OPEN_Y, OPEN_MS)
          if (stale()) break
        }
        setPhase('open')
      }
    } catch {
      // A cancelled move or wait: whoever cancelled it has already put everything in a resting state.
    } finally {
      running = false
      if (!dead && mine === epoch) {
        if (phase !== 'open') setPhase('open')
      } else if (!dead && requested !== shown) {
        run()
      }
    }
  }

  return {
    get state() {
      return snapshot()
    },
    /** The visitor chose a coffee. */
    request(id) {
      if (dead || id === requested) return
      requested = id
      failed = null
      emit()
      run()
    },
    /** Finish at once: stop moving, show the latest choice if it can be shown, leave the shutter open. */
    settle() {
      if (dead) return
      epoch += 1
      effects.cancelMove()
      effects.cancelWait()
      if (requested !== shown) {
        if (effects.isLoaded(requested)) commit(requested)
        else requested = shown
      }
      phase = 'open'
      emit()
    },
    /** The coffee changed from outside (the moods section, the bag): show it, no shutter. */
    adopt(id) {
      if (dead || (id === shown && id === requested)) return
      epoch += 1
      effects.cancelMove()
      effects.cancelWait()
      requested = id
      shown = id
      failed = null
      phase = 'open'
      emit()
    },
    destroy() {
      dead = true
      epoch += 1
      effects.cancelMove()
      effects.cancelWait()
    },
  }
}
