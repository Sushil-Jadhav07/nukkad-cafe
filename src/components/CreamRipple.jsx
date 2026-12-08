import { priceRecipe, formatPrice } from '../lib/pricing.js'
import { receiptRows } from '../lib/presentation.js'
import { getCoffee } from '../lib/catalog.js'
import { prepAsset, prepManifest } from '../lib/preparation.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Icon from './Icon.jsx'
import { useAddToBag } from './Receipt.jsx'
import Stepper from './Stepper.jsx'

const ROW_ICONS = { Served: 'cold', Size: 'cup', Milk: 'drop', Syrup: 'drop', Sweetness: 'cup', Foam: 'foam', Topping: 'foam' }

/**
 * The completion section for the filmed drink. The glass that arrives here is drawn by the
 * shared layer in FilmedPreparation; `refs.anchor` is where it comes to rest. With `still`
 * (reduced motion) the section draws its own glass.
 */
export default function CreamRipple({ refs, still }) {
  const { drink, dispatch, setDrawer } = useApp()
  const coffee = getCoffee(drink.coffeeId)
  const price = priceRecipe(drink)
  const { add, added, room } = useAddToBag(drink)
  // Until the scroll takes over, nothing of the reveal is shown.
  const hidden = still ? undefined : { opacity: 0 }

  const makeOwn = () => {
    dispatch({ type: 'customize' })
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('make', { focus: true })))
  }

  // A control reached by keyboard while the section is still arriving must be on screen.
  const settle = (event) => {
    if (event.currentTarget.getBoundingClientRect().top > 1 && event.target.matches(':focus-visible')) scrollToId('ready')
  }

  return (
    <section id="ready" ref={refs?.ready} aria-labelledby="ready-title" className="nk-cream" onFocus={still ? undefined : settle}>
      <img ref={refs?.ripple} className="nk-cream-bg" src={prepAsset('cream-ripple.webp')} alt="" loading="lazy" style={hidden} />
      <div className="nk-cream-veil" />

      <div ref={refs?.heading} className="nk-cream-heading" style={hidden}>
        <p className="nk-cream-kicker">Your coffee is ready</p>
        <h2 id="ready-title" data-focus-target tabIndex={-1} className="nk-cream-title">
          Made for your moment.
        </h2>
      </div>

      <div
        ref={refs?.anchor}
        className="nk-cream-anchor"
        style={{ aspectRatio: `${prepManifest.glass.width} / ${prepManifest.glass.height}` }}
        role="img"
        aria-label={`Your finished ${coffee.name} with cold foam in a clear glass`}
        data-testid="glass-anchor"
      >
        <img ref={refs?.shadow} className="nk-cream-shadow" src={prepAsset('contact-shadow.svg')} alt="" style={hidden} />
        {still && <img className="relative size-full" src={prepAsset('glass.webp')} alt="" />}
      </div>

      <div ref={refs?.panel} className="nk-cream-panel" data-testid="ready-panel" style={hidden}>
        <h3 className="text-3xl leading-tight font-extrabold">{coffee.name}</h3>
        <p className="mt-1 text-[15px] font-bold text-orange">Filmed signature recipe</p>
        <dl className="nk-cream-rows">
          {receiptRows(drink).map(([term, value]) => (
            <div key={term}>
              <dt>
                <Icon name={ROW_ICONS[term] ?? 'cup'} className="size-4" />
                {term}
              </dt>
              <dd data-testid={`ready-${term.toLowerCase()}`}>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-bold">Quantity</span>
          <Stepper label="Quantity" value={drink.quantity} onChange={(value) => dispatch({ type: 'set', field: 'quantity', value })} />
        </div>
        <p className="mt-2 flex items-baseline justify-between text-3xl font-extrabold tabular-nums">
          <span>Total</span>
          <span data-testid="ready-total">{formatPrice(price.total)}</span>
        </p>
        <button type="button" className="nk-btn nk-btn-primary mt-3 w-full" onClick={add} disabled={room <= 0}>
          <Icon name="bag" className="size-4" />
          {room <= 0 ? 'Bag already holds 9' : 'Add to bag'}
        </button>
        <p className="min-h-6 pt-1 text-center text-sm font-bold" role="status" data-testid="ready-added">
          {added}
        </p>
        <div className="flex justify-between gap-3 text-[15px]">
          <button type="button" className="nk-link" onClick={makeOwn}>
            Make my own instead
          </button>
          <button type="button" className="nk-link" onClick={() => setDrawer('bag')}>
            View bag
          </button>
        </div>
        <p className="mt-2 text-sm">Size and options are fixed for the filmed pour. Demo prices. No payment is taken.</p>
      </div>
    </section>
  )
}
