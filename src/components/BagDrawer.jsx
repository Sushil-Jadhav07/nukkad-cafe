import { cartTotal } from '../lib/cart.js'
import { thumbnail } from '../lib/catalog.js'
import { formatPrice, priceRecipe } from '../lib/pricing.js'
import { drinkTitle, recipeSummary } from '../lib/presentation.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Drawer from './Drawer.jsx'
import Stepper from './Stepper.jsx'

export default function BagDrawer() {
  const { drawer, setDrawer, lines, cartDispatch } = useApp()

  const startMaking = () => {
    setDrawer(null)
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('make', { focus: true })))
  }

  return (
    <Drawer open={drawer === 'bag'} onClose={() => setDrawer(null)} title="Your bag">
      {lines.length === 0 ? (
        <div className="py-8">
          <p className="text-lg">Nothing in the bag yet.</p>
          <button type="button" className="nk-btn nk-btn-primary mt-5" onClick={startMaking}>
            Make yours
          </button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {lines.map((line) => {
              const price = priceRecipe(line.recipe)
              return (
                <li key={line.id} className="flex gap-3 rounded-2xl bg-cream-deep p-3">
                  <img src={thumbnail(line.recipe.coffeeId)} alt="" className="size-16 shrink-0 object-contain" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-snug">{drinkTitle(line.recipe)}</p>
                    <p className="mt-0.5 text-sm leading-snug">{recipeSummary(line.recipe).slice(1).join(', ')}</p>
                    <p className="mt-1 text-sm tabular-nums">{formatPrice(price.unit)} each</p>
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      <Stepper
                        label={`Quantity of ${drinkTitle(line.recipe)}`}
                        value={line.recipe.quantity}
                        onChange={(quantity) => cartDispatch({ type: 'setQuantity', id: line.id, quantity })}
                      />
                      <p className="font-extrabold tabular-nums">{formatPrice(price.total)}</p>
                    </div>
                    <button type="button" className="nk-link text-sm" onClick={() => cartDispatch({ type: 'remove', id: line.id })}>
                      Remove
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-5 flex items-baseline justify-between text-2xl font-extrabold">
            <span>Total</span>
            <span className="tabular-nums" data-testid="bag-total">{formatPrice(cartTotal(lines))}</span>
          </p>
        </>
      )}
      <p className="mt-6 rounded-xl bg-cream-deep p-4 text-sm">
        This is a demo bag saved on this device only. Nothing is ordered and no payment is taken.
      </p>
    </Drawer>
  )
}
