import { menu } from './catalog.js'
import { priceRecipe } from './pricing.js'
import { QUANTITY, clampQuantity, normalizeRecipe, recipeKey } from './recipe.js'

export const CART_STORAGE_KEY = 'nukkad.demo-bag.v1'

const line = (recipe) => {
  const normalized = normalizeRecipe(recipe)
  return { id: recipeKey(normalized), recipe: normalized }
}

export function cartReducer(lines, action) {
  switch (action.type) {
    case 'add': {
      const next = line(action.recipe)
      const existing = lines.find((item) => item.id === next.id)
      if (!existing) return [...lines, next]
      const quantity = clampQuantity(existing.recipe.quantity + next.recipe.quantity)
      return lines.map((item) => (item.id === next.id ? { ...item, recipe: { ...item.recipe, quantity } } : item))
    }
    case 'setQuantity':
      return lines.map((item) =>
        item.id === action.id
          ? { ...item, recipe: { ...item.recipe, quantity: clampQuantity(action.quantity) } }
          : item,
      )
    case 'remove':
      return lines.filter((item) => item.id !== action.id)
    case 'replace':
      return action.lines
    default:
      return lines
  }
}

export const cartCount = (lines) => lines.reduce((sum, item) => sum + item.recipe.quantity, 0)
export const cartTotal = (lines) => lines.reduce((sum, item) => sum + priceRecipe(item.recipe).total, 0)
export const roomFor = (lines, recipe) => {
  const held = lines.find((item) => item.id === recipeKey(recipe))?.recipe.quantity ?? 0
  return QUANTITY.max - held
}

/** Only recipes are stored; prices are always recalculated. Bad data is dropped. */
export function loadCart(storage) {
  try {
    const parsed = JSON.parse(storage.getItem(CART_STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && menu.some((coffee) => coffee.id === item.coffeeId))
      .reduce((lines, recipe) => cartReducer(lines, { type: 'add', recipe }), [])
  } catch {
    return []
  }
}

export function saveCart(storage, lines) {
  try {
    storage.setItem(CART_STORAGE_KEY, JSON.stringify(lines.map((item) => item.recipe)))
  } catch {
    // Private mode or a full quota: the bag still works for this visit.
  }
}
