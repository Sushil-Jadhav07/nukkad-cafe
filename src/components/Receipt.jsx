import { useEffect, useState } from 'react'
import { roomFor } from '../lib/cart.js'
import { asset, getCoffee } from '../lib/catalog.js'
import { formatPrice, priceRecipe } from '../lib/pricing.js'
import { receiptRows } from '../lib/presentation.js'
import { recipeKey } from '../lib/recipe.js'
import { scrollToId, useApp } from '../state/AppContext.jsx'
import Stepper from './Stepper.jsx'

/** Adding the drink on screen to the bag, with the confirmation to show. */
export function useAddToBag(recipe) {
  const { lines, cartDispatch } = useApp()
  const room = roomFor(lines, recipe)
  const [added, setAdded] = useState('')
  const key = recipeKey(recipe)

  useEffect(() => setAdded(''), [key, recipe.quantity])

  const add = () => {
    const count = Math.min(recipe.quantity, room)
    cartDispatch({ type: 'add', recipe })
    setAdded(`${count} added to your bag.${count < recipe.quantity ? ' A drink is limited to 9 in the bag.' : ''}`)
  }

  return { add, added, room }
}

export default function Receipt() {
  const { studio, drink: recipe, dispatch, setDrawer } = useApp()
  const cinematic = studio.mode === 'cinematic'
  const coffee = getCoffee(recipe.coffeeId)
  const price = priceRecipe(recipe)
  const { add, added, room } = useAddToBag(recipe)

  // The filmed pour cannot change, so editing always goes back to the visitor's own mix.
  const edit = () => {
    if (!cinematic) return scrollToId('make', { focus: true })
    dispatch({ type: 'customize' })
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToId('make', { focus: true })))
  }

  return (
    <article className="nk-receipt" style={{ backgroundImage: `url(${asset('assets/ui/receipt-paper.svg')})` }} aria-labelledby="receipt-title" data-testid="receipt">
      <img src={asset('assets/brand/wordmark-dark.svg')} alt="NUKKAD Coffee House" className="mx-auto h-12 w-44 object-cover" />
      <h3 id="receipt-title" className="mt-1 text-2xl leading-tight font-extrabold">
        {coffee.name}
      </h3>
      {cinematic && <p className="text-sm font-bold" data-testid="receipt-cinematic">Cinematic signature recipe</p>}
      <dl className="nk-receipt-block">
        {receiptRows(recipe).map(([term, value]) => (
          <div key={term} className="nk-receipt-row">
            <dt>{term}</dt>
            <dd data-testid={`receipt-${term.toLowerCase()}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <dl className="nk-receipt-block">
        <div className="nk-receipt-row">
          <dt>{coffee.name}, base</dt>
          <dd>{formatPrice(price.base)}</dd>
        </div>
        {price.extras.map((extra) => (
          <div key={extra.id} className="nk-receipt-row">
            <dt>{extra.label}</dt>
            <dd>+{formatPrice(extra.amount)}</dd>
          </div>
        ))}
        {price.extras.length === 0 && (
          <div className="nk-receipt-row">
            <dt>Extras</dt>
            <dd>None</dd>
          </div>
        )}
        <div className="nk-receipt-row font-bold">
          <dt>Unit price</dt>
          <dd data-testid="receipt-unit">{formatPrice(price.unit)}</dd>
        </div>
      </dl>
      <div className="mt-2 flex items-center justify-between">
        <span className="font-bold">Quantity</span>
        <Stepper label="Quantity" value={recipe.quantity} onChange={(value) => dispatch({ type: 'set', field: 'quantity', value })} />
      </div>
      <p className="mt-1 flex items-baseline justify-between text-2xl font-extrabold">
        <span>Total</span>
        <span data-testid="receipt-total">{formatPrice(price.total)}</span>
      </p>
      <button type="button" className="nk-btn nk-btn-primary mt-3 w-full" onClick={add} disabled={room <= 0}>
        {room <= 0 ? 'Bag already holds 9' : 'Add to bag'}
      </button>
      <p className="min-h-5 text-center text-sm font-bold" role="status">
        {added}
      </p>
      <div className="flex justify-between gap-3 text-[15px]">
        <button type="button" className="nk-link" onClick={edit}>
          {cinematic ? 'Make my own instead' : 'Edit my recipe'}
        </button>
        <button type="button" className="nk-link" onClick={() => setDrawer('bag')}>
          View bag
        </button>
      </div>
      <p className="mt-1 text-center text-sm">
        {cinematic ? 'Size and options are fixed for the filmed pour. ' : ''}Demo prices. No payment is taken.
      </p>
    </article>
  )
}
