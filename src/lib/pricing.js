import {
  FINISH_LABELS,
  FOAM_LABELS,
  MILK_LABELS,
  SIZE_LABELS,
  extraFor,
  getCoffee,
  options,
} from './catalog.js'
import { clampQuantity } from './recipe.js'

/**
 * The one price calculator. The drink's default syrup is part of the base price;
 * size, milk, foam and finish extras are each added once. No tax or fees.
 */
export function priceRecipe(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  const size = coffee.sizes.find((entry) => entry.id === recipe.size) ?? coffee.sizes[0]
  const extras = []
  const add = (id, label, amount) => amount > 0 && extras.push({ id, label, amount })

  add('size', `${SIZE_LABELS[size.id]} size`, size.extra)
  if (coffee.milkAllowed) add('milk', `${MILK_LABELS[recipe.milk]} milk`, extraFor(options.milks, recipe.milk))
  add('foam', FOAM_LABELS[recipe.foam], extraFor(options.foam, recipe.foam))
  add('finish', FINISH_LABELS[recipe.finish], extraFor(options.finish, recipe.finish))

  const extrasTotal = extras.reduce((sum, extra) => sum + extra.amount, 0)
  const unit = coffee.basePrice + extrasTotal
  const quantity = clampQuantity(recipe.quantity)
  return { base: coffee.basePrice, extras, extrasTotal, unit, quantity, total: unit * quantity }
}

export const formatPrice = (amount) => `₹${amount.toLocaleString('en-IN')}`
