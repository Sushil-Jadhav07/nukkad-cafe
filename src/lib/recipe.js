import { getCoffee, options } from './catalog.js'

export const QUANTITY = options.quantity

// What each drink looks like out of the box. Matches the supplied product photo where it can.
const SIGNATURES = {
  espresso: { size: 'single', sweetness: 'none' },
  americano: { size: 'medium', sweetness: 'none' },
  'flat-white': { size: 'medium', sweetness: 'none', finish: { hot: 'none' } },
  'vanilla-latte': { size: 'medium', sweetness: 'regular', foam: { iced: 'none' } },
  'caramel-latte': {
    size: 'medium',
    sweetness: 'regular',
    foam: { iced: 'cold-foam' },
    finish: { iced: 'caramel-drizzle', hot: 'caramel-drizzle' },
  },
  mocha: {
    size: 'medium',
    sweetness: 'regular',
    foam: { iced: 'none' },
    finish: { iced: 'chocolate-drizzle', hot: 'cocoa-dust' },
  },
}

export function clampQuantity(value) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return QUANTITY.min
  return Math.min(QUANTITY.max, Math.max(QUANTITY.min, number))
}

/** The compatibility rules, in one place. */
export function allowedOptions(coffeeId, temperature) {
  const coffee = getCoffee(coffeeId)
  const isLatte = coffee.recipeFamily === 'latte'
  const temp = coffee.temperatures.includes(temperature) ? temperature : coffee.defaultTemperature
  return {
    temperatures: coffee.temperatures,
    sizes: coffee.sizes,
    milks: coffee.milkAllowed ? options.milks.map((milk) => milk.id) : [],
    sweetness: options.sweetness,
    foams: isLatte
      ? options.foam.filter((foam) => !foam.temperature || foam.temperature === temp).map((foam) => foam.id)
      : ['none'],
    finishes: isLatte ? options.finish.map((finish) => finish.id) : ['none'],
  }
}

export function signatureRecipe(coffeeId, temperature) {
  const coffee = getCoffee(coffeeId)
  const temp = coffee.temperatures.includes(temperature) ? temperature : coffee.defaultTemperature
  const signature = SIGNATURES[coffee.id] ?? {}
  const isLatte = coffee.recipeFamily === 'latte'
  return {
    coffeeId: coffee.id,
    temperature: temp,
    size: signature.size ?? coffee.sizes[0].id,
    milk: coffee.milkAllowed ? 'dairy' : null,
    sweetness: signature.sweetness ?? 'regular',
    foam: isLatte ? (signature.foam?.[temp] ?? (temp === 'hot' ? 'milk-foam' : 'none')) : 'none',
    finish: isLatte ? (signature.finish?.[temp] ?? 'none') : 'none',
    quantity: 1,
  }
}

/** Turn any input (stored cart line, UI action) into a recipe the café can actually make. */
export function normalizeRecipe(input = {}) {
  const coffee = getCoffee(input.coffeeId)
  const base = signatureRecipe(coffee.id, input.temperature)
  const allowed = allowedOptions(coffee.id, base.temperature)
  const pick = (value, list, fallback) => (list.includes(value) ? value : fallback)

  return {
    ...base,
    size: pick(input.size, allowed.sizes.map((size) => size.id), base.size),
    milk: coffee.milkAllowed ? pick(input.milk, allowed.milks, base.milk) : null,
    sweetness: pick(input.sweetness, allowed.sweetness, base.sweetness),
    foam: pick(input.foam, allowed.foams, base.foam),
    finish: pick(input.finish, allowed.finishes, base.finish),
    quantity: clampQuantity(input.quantity ?? 1),
  }
}

export function recipeReducer(recipe, action) {
  switch (action.type) {
    case 'selectCoffee':
      return signatureRecipe(action.coffeeId, action.temperature)
    case 'set': {
      if (action.field === 'quantity') return { ...recipe, quantity: clampQuantity(action.value) }
      if (action.field === 'temperature') {
        // Foam is temperature-specific, so it follows the drink's default for the new temperature.
        if (!getCoffee(recipe.coffeeId).temperatures.includes(action.value)) return recipe
        if (action.value === recipe.temperature) return recipe
        return normalizeRecipe({
          ...recipe,
          temperature: action.value,
          foam: signatureRecipe(recipe.coffeeId, action.value).foam,
        })
      }
      return normalizeRecipe({ ...recipe, [action.field]: action.value })
    }
    default:
      return recipe
  }
}

/** Identity of the drink itself. Quantity is deliberately excluded. */
export const recipeKey = (recipe) =>
  [
    recipe.coffeeId,
    recipe.temperature,
    recipe.size,
    recipe.milk ?? '-',
    recipe.sweetness,
    recipe.foam,
    recipe.finish,
  ].join('|')

export const sizeMl = (recipe) => getCoffee(recipe.coffeeId).sizes.find((size) => size.id === recipe.size).ml
