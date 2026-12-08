import {
  FINISH_LABELS,
  FOAM_LABELS,
  MILK_LABELS,
  SIZE_LABELS,
  SWEETNESS_LABELS,
  SYRUP_LABELS,
  TEMPERATURE_LABELS,
  asset,
  getCoffee,
  media,
} from './catalog.js'
import { sizeMl } from './recipe.js'

export const drinkTitle = (recipe) => `${getCoffee(recipe.coffeeId).name}, ${TEMPERATURE_LABELS[recipe.temperature].toLowerCase()}`

export function recipeSummary(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  return [
    TEMPERATURE_LABELS[recipe.temperature],
    `${SIZE_LABELS[recipe.size]} ${sizeMl(recipe)} ml`,
    coffee.milkAllowed ? `${MILK_LABELS[recipe.milk]} milk` : 'No milk',
    `Sweetness: ${SWEETNESS_LABELS[recipe.sweetness].toLowerCase()}`,
    recipe.foam !== 'none' ? FOAM_LABELS[recipe.foam] : null,
    recipe.finish !== 'none' ? FINISH_LABELS[recipe.finish] : null,
  ].filter(Boolean)
}

export function receiptRows(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  return [
    ['Served', TEMPERATURE_LABELS[recipe.temperature]],
    ['Size', `${SIZE_LABELS[recipe.size]}, ${sizeMl(recipe)} ml`],
    ['Milk', coffee.milkAllowed ? MILK_LABELS[recipe.milk] : 'None'],
    coffee.defaultSyrup !== 'none' ? ['Syrup', `${SYRUP_LABELS[coffee.defaultSyrup]}, included`] : null,
    ['Sweetness', SWEETNESS_LABELS[recipe.sweetness]],
    ['Foam', recipe.foam === 'none' ? 'None' : FOAM_LABELS[recipe.foam]],
    ['Topping', recipe.finish === 'none' ? 'None' : FINISH_LABELS[recipe.finish]],
  ].filter(Boolean)
}

const FALLBACK_PAPER_CUP = 'assets/cups/flat-white.webp'
const PAPER_CUPS = ['espresso', 'americano', 'flat-white', 'mocha']

/**
 * Which branded cup may stand for this drink after the handoff. A clear cup photo is only
 * used when what it shows is what was ordered; otherwise an opaque takeaway cup is used.
 */
export function finalCup(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  if (PAPER_CUPS.includes(coffee.id)) return { src: asset(coffee.image), kind: 'paper' }

  const iced = recipe.temperature === 'iced'
  const matchesPhoto =
    iced &&
    ((coffee.id === 'vanilla-latte' && recipe.foam === 'none' && recipe.finish === 'none') ||
      (coffee.id === 'caramel-latte' && recipe.foam === 'cold-foam' && recipe.finish === 'caramel-drizzle'))

  return matchesPhoto
    ? { src: asset(coffee.image), kind: 'clear' }
    : { src: asset(FALLBACK_PAPER_CUP), kind: 'paper' }
}

/** Video is offered only when a finished file and its fixed recipe are both configured. */
export function videoAvailability(config = media) {
  const video = config.preparationVideo
  const available = video?.status === 'ready' && Boolean(video.src) && Boolean(video.fixedRecipe)
  return {
    available,
    reason: available ? '' : 'A filmed pour of one fixed recipe has not been supplied yet.',
    recipe: available ? video.fixedRecipe : null,
  }
}

// Opaque bounds of each cup photograph (the NUKKAD paper cups, measured by `npm run cup:assets`): [image width, height, left, top, right, bottom].
const CUP_BOUNDS = {
  americano: [1086, 1448, 150, 111, 906, 1341],
  espresso: [1312, 1199, 227, 115, 1079, 1109],
  'flat-white': [1086, 1448, 116, 30, 967, 1416],
  'iced-caramel': [1199, 1312, 142, 65, 1057, 1262],
  'iced-vanilla': [1199, 1312, 141, 66, 1062, 1262],
  mocha: [1086, 1448, 112, 27, 969, 1418],
}

export function cupBounds(src) {
  const name = src.split('/').pop().replace('.webp', '')
  const [width, height, left, top, right, bottom] = CUP_BOUNDS[name]
  return { width, height, left, top, right, bottom, contentWidth: right - left, contentHeight: bottom - top }
}

// How large each size is drawn. Uniform scaling only, so the glass never stretches.
export const SIZE_SCALE = { single: 0.62, double: 0.7, small: 0.86, medium: 0.93, large: 1 }

export const DESCRIPTIONS = {
  espresso: 'A short, direct shot. Take it single or double.',
  americano: 'Espresso lengthened with water. Black and clean, hot or over ice.',
  'flat-white': 'Espresso under steamed milk with a thin cap of foam.',
  'vanilla-latte': 'Soft vanilla folded through milk and espresso.',
  'caramel-latte': 'Milk first, espresso swirled in, caramel over the top.',
  mocha: 'Chocolate and espresso, with milk to round it off.',
}
