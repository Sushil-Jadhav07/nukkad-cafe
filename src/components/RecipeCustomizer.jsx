import { useEffect, useRef, useState } from 'react'
import { getCoffee, menu } from '../lib/catalog.js'
import { priceRecipe } from '../lib/pricing.js'
import { useInView } from '../hooks/index.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Lanyard from './order-window/Lanyard.jsx'
import OptionGroups from './order-window/OptionGroups.jsx'
import OrderReceipt from './order-window/OrderReceipt.jsx'
import WindowStage from './order-window/WindowStage.jsx'
import { useShutter, warmCups } from './order-window/useShutter.js'
import './order-window/order-window.css'

/**
 * "One coffee. All you." The Order Window customiser. The recipe, its rules, its price and the Prepare my coffee
 * flow are the app's own (studio state, allowedOptions, priceRecipe); this component only presents them. Choosing a
 * different coffee runs the shutter once: the new picture loads, the shutter closes, the coffee changes while it is
 * shut, and it opens on the new cup. See src/lib/orderWindow.js for the state machine.
 */
export default function RecipeCustomizer() {
  const { studio, dispatch } = useApp()
  const { recipe } = studio
  const cinematic = studio.mode === 'cinematic'
  // This button always makes the mix on screen, never the filmed one.
  const prepared = studio.prepared && !cinematic
  const price = priceRecipe(recipe)
  const set = (field) => (value) => dispatch({ type: 'set', field, value })
  const [openGroup, setOpenGroup] = useState('milk')

  const { shutterRef, ui, request } = useShutter({
    coffeeId: recipe.coffeeId,
    onCommit: (coffeeId) => dispatch({ type: 'selectCoffee', coffeeId }),
  })
  const shown = getCoffee(ui.displayed)
  const wanted = getCoffee(ui.requested)
  // Everything below the window follows the committed recipe, which is the cup on show; the tabs follow the click.
  const pending = ui.requested !== ui.displayed
  const busy = pending || ui.phase !== 'open'

  const [ref, near] = useInView('600px', true)
  const warmed = useRef(false)
  useEffect(() => {
    if (near && !warmed.current) {
      warmed.current = true
      const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 400))
      idle(() => warmCups(ui.displayed))
    }
  }, [near, ui.displayed])

  const prepare = () => {
    if (pending) return
    if (cinematic) dispatch({ type: 'customize' })
    if (!prepared) dispatch({ type: 'prepare' })
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('prepare', { focus: true })))
  }

  const coffee = getCoffee(recipe.coffeeId)

  return (
    <section id="make" ref={ref} aria-labelledby="make-title" className="ow">
      <div className="ow-wrap">
        <div className="ow-grid">
          <div className="ow-lead">
            <h2 id="make-title" data-focus-target tabIndex={-1} className="ow-title">
              One coffee. <span>All you.</span>
            </h2>
            <p className="ow-caption">
              <span className="ow-rule" aria-hidden="true" />
              Customize your <b key={ui.displayed}>{shown.name}</b>
            </p>
          </div>

          <div className="ow-centre" aria-busy={busy}>
            <WindowStage coffeeId={ui.displayed} coffeeName={shown.name} shutterRef={shutterRef}>
              <OrderReceipt recipe={recipe} coffeeName={coffee.name} price={price} pending={pending} prepared={prepared} onPrepare={prepare} />
            </WindowStage>
            <p className="ow-packaging">Packaging preview. What is inside the cup is shown in the recipe, not the picture.</p>
          </div>

          <form className="ow-controls" onSubmit={(event) => event.preventDefault()} aria-label={`Options for ${coffee.name}`}>
            <OptionGroups recipe={recipe} coffee={coffee} openId={openGroup} onOpen={setOpenGroup} onSet={set} />
            {cinematic && studio.session > 0 && (
              <p className="ow-plain" role="status">
                The cinematic recipe is selected below. Your own mix is kept here; preparing or changing it switches back.
              </p>
            )}
          </form>
        </div>

        <fieldset className="ow-tabs">
          <legend className="sr-only">Choose a coffee</legend>
          {menu.map((entry) => (
            <label key={entry.id} className="ow-tab">
              <input
                type="radio"
                className="sr-only"
                name="coffee"
                value={entry.id}
                checked={ui.requested === entry.id}
                onChange={() => request(entry.id)}
              />
              <span className="ow-tab-name">{entry.name}</span>
              <span className="ow-tab-line" aria-hidden="true" />
            </label>
          ))}
        </fieldset>
        <p className="ow-status" role="status">
          {ui.failed
            ? `${getCoffee(ui.failed).name} could not be loaded just now. Still showing ${shown.name}.`
            : pending
              ? `Changing to ${wanted.name}`
              : ''}
        </p>
      </div>
      <Lanyard />
    </section>
  )
}
