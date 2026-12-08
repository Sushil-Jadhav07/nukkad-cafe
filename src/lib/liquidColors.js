import { getCoffee, options } from './catalog.js'

const hex = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))

export function mixColor(a, b, t) {
  const from = hex(a)
  const to = hex(b)
  const k = Math.min(1, Math.max(0, t))
  return `#${from.map((channel, i) => Math.round(channel + (to[i] - channel) * k).toString(16).padStart(2, '0')).join('')}`
}

export const ESPRESSO = '#32160a'
export const CREMA = '#9a5a22'
const SYRUP_COLORS = { vanilla: '#e6bd74', caramel: '#c4731c', chocolate: '#4a2213' }

/** Colours of the liquid at this moment, used by the glass drawing. */
export function liquidColors(recipe, frame) {
  const coffee = getCoffee(recipe.coffeeId)
  const milk = options.milks.find((entry) => entry.id === recipe.milk)?.color ?? '#f7eacd'
  const mocha = coffee.defaultSyrup === 'chocolate'
  const syrup = SYRUP_COLORS[coffee.defaultSyrup] ?? null
  const family = coffee.recipeFamily

  const tan = mocha ? mixColor(milk, '#4c1400', 0.7) : mixColor(milk, '#8f4000', 0.6)
  let body = ESPRESSO
  let top = CREMA
  let bottom = ESPRESSO

  if (family === 'espresso') {
    body = ESPRESSO
    bottom = '#241006'
  } else if (family === 'americano') {
    const dilution = frame.water
    body = mixColor(ESPRESSO, '#53230c', dilution * 0.9)
    bottom = mixColor('#241006', '#3d190a', dilution)
    top = mixColor(CREMA, '#7a3d14', dilution)
  } else if (recipe.temperature === 'iced') {
    // Milk first: stays milky underneath, espresso marbles down from the top.
    const milkBase = mocha ? mixColor(milk, '#6d3820', 0.34) : milk
    body = mixColor(milkBase, tan, frame.espresso * 0.35)
    bottom = syrup ? mixColor(milkBase, syrup, mocha ? 0.5 : 0.35) : mixColor(milkBase, '#caa874', 0.2)
    top = mixColor(ESPRESSO, '#8c4a1c', 0.35)
  } else {
    // Hot: espresso first, steamed milk folds into it.
    const folded = frame.milk
    body = mixColor(ESPRESSO, tan, folded)
    bottom = mixColor('#241006', mixColor(tan, '#6b3512', 0.35), folded)
    top = mixColor(CREMA, mixColor(tan, '#a85f26', 0.3), folded)
  }

  return {
    milk,
    body,
    top,
    bottom,
    tan,
    syrup,
    // Surface colour right now.
    surface:
      family === 'latte' && recipe.temperature === 'iced'
        ? mixColor(milk, '#9a5726', frame.espresso * 0.75)
        : top,
    foam: recipe.foam === 'cold-foam' ? '#f6ecd9' : '#ecd9b8',
    streams: { espresso: '#4a1f0a', milk, water: '#e8eef0' },
  }
}
