import bounds from '../data/paper-cup-bounds.json' with { type: 'json' }
import layers from '../data/paper-cup-layers.json' with { type: 'json' }
import looks from '../data/paper-cup-looks.json' with { type: 'json' }
import { SIZE_LABELS, TEMPERATURE_LABELS, asset, menu } from './catalog.js'
import { formatPrice, priceRecipe } from './pricing.js'
import { normalizeRecipe, recipeKey, sizeMl } from './recipe.js'

// Pure logic for the paper-cup moods section: its slides, the recipe each one adds, and the
// pointer depth. Products, prices and recipe rules always come from the shared catalog code.

export const paperCupAsset = (path) => asset(`assets/nukkad-moods/${path}`)

// Six different cups, one per coffee. This map belongs to this section only; the catalog's own
// product pictures and the older colour wash are untouched, and no coffee falls back to another's cup.
export const CUP_FILES = {
  espresso: 'espresso',
  americano: 'americano',
  'flat-white': 'flat-white',
  'vanilla-latte': 'iced-vanilla',
  'caramel-latte': 'iced-caramel',
  mocha: 'mocha',
}

// The cups keep the relative heights the older colour wash gave them (its LOOKS.height), so an
// espresso stays an espresso. They are scaled so the tallest stands at the stage share the kit
// designed for (its manifest's largest visibleCupHeight). The art is not a calibrated volume.
const LOOK_HEIGHT = { espresso: 0.58, americano: 0.97, 'flat-white': 0.95, 'vanilla-latte': 0.93, 'caramel-latte': 0.93, mocha: 0.97 }
const TALLEST = Math.max(...Object.values(layers).map((layer) => layer.visibleCupHeight))
export const CUP_HEIGHT = Object.fromEntries(
  Object.entries(LOOK_HEIGHT).map(([id, ratio]) => [id, (ratio / Math.max(...Object.values(LOOK_HEIGHT))) * TALLEST]),
)

/** A manifest path ("assets/espresso/circle.png") as the site serves it. */
const layerUrl = (path) => paperCupAsset(path.replace(/^assets\//, ''))

/**
 * Where a picture sits so that its visible part (not its transparent padding) fills a box.
 * Every number is a percentage of that box, which is the visible part's own rectangle.
 */
export function cupBox({ width, height, left, top, right, bottom }) {
  const visibleW = right - left
  const visibleH = bottom - top
  return {
    aspect: visibleW / visibleH,
    imgWidth: (width / visibleW) * 100,
    imgHeight: (height / visibleH) * 100,
    imgLeft: (-left / visibleW) * 100,
    imgTop: (-top / visibleH) * 100,
  }
}

/** The recipe "Add to bag" adds: the drink as the café serves it by default, one of it. */
export const defaultRecipe = (coffeeId) => {
  const coffee = menu.find((entry) => entry.id === coffeeId)
  return normalizeRecipe({ coffeeId, temperature: coffee.defaultTemperature, quantity: 1 })
}

export const slideFor = (coffee) => {
  const look = looks[coffee.id]
  const recipe = defaultRecipe(coffee.id)
  const price = priceRecipe(recipe)
  return {
    id: coffee.id,
    title: coffee.name,
    word: look.word,
    colour: look.colour,
    ink: look.ink,
    note: look.note,
    cup: {
      id: CUP_FILES[coffee.id],
      src: layerUrl(layers[coffee.id].cup),
      height: CUP_HEIGHT[coffee.id],
      naturalWidth: bounds.cups[CUP_FILES[coffee.id]].width,
      naturalHeight: bounds.cups[CUP_FILES[coffee.id]].height,
      ...cupBox(bounds.cups[CUP_FILES[coffee.id]]),
    },
    // The other layers, back to front: background, luminous circle, and the ingredient picture
    // (a 16:9 canvas) with the edges its artwork touches, which get a soft end.
    layers: {
      background: layerUrl(layers[coffee.id].background),
      circle: layerUrl(layers[coffee.id].circle),
      disc: bounds.discs[coffee.id],
      ingredients: layerUrl(layers[coffee.id].ingredients),
      ratio: bounds.ingredients[coffee.id].width / bounds.ingredients[coffee.id].height,
      ingredientsWidth: bounds.ingredients[coffee.id].width,
      ingredientsHeight: bounds.ingredients[coffee.id].height,
      softEdges: Object.entries(bounds.ingredients[coffee.id].touches).filter(([, touched]) => touched).map(([edge]) => edge),
    },
    from: formatPrice(coffee.basePrice),
    recipe,
    lineId: recipeKey(recipe),
    unit: price.unit,
    served: `${TEMPERATURE_LABELS[recipe.temperature]} · ${SIZE_LABELS[recipe.size]} ${sizeMl(recipe)} ml`,
  }
}

const EDGE_FADE = { left: 'to right', right: 'to left', top: 'to bottom', bottom: 'to top' }

/** Where the artwork itself was cut off at the canvas edge, its end fades out softly instead of ending in a straight line. */
export const softEnds = (edges) =>
  edges.length
    ? {
        maskImage: edges.map((edge) => `linear-gradient(${EDGE_FADE[edge]}, transparent 0%, #000 7%)`).join(','),
        maskComposite: 'intersect',
        WebkitMaskComposite: 'source-in',
      }
    : undefined

/** Every picture a slide needs, so they can be loaded before it moves in. */
export const slideImages = (slide) => [slide.layers.background, slide.layers.circle, slide.layers.ingredients, slide.cup.src]

// Pictures are loaded and decoded before a slide moves in, so the wash never reveals a half-loaded
// stage. One shared cache for the page (the colour wash and this section use the same pictures); a
// picture that fails is simply not marked ready. Browser only: these run when called, never on import.
const loading = new Map()
function loadPicture(url) {
  if (!loading.has(url)) {
    const img = new Image()
    img.src = url
    const settled = new Promise((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
    })
    loading.set(url, img.decode ? img.decode().then(() => true, () => settled) : settled)
  }
  return loading.get(url)
}
export function preloadSlide(slide) {
  return Promise.all(slideImages(slide).map(loadPicture)).then((results) => {
    return results.every(Boolean)
  })
}

/** One slide per coffee on the menu, in menu order. */
export const slides = menu.filter((coffee) => looks[coffee.id] && CUP_FILES[coffee.id] && layers[coffee.id]).map(slideFor)
