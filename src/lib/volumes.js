import { getCoffee, recipeModel } from './catalog.js'
import { sizeMl } from './recipe.js'

const HEADSPACE_FRACTION = 0.05
// Espresso is poured into the same glass shown smaller: a 90 ml demo shot glass.
export const SHOT_GLASS_ML = 90

/** Ingredient volumes for a recipe, in millilitres. Illustrative demo model. */
export function computeVolumes(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  const size = sizeMl(recipe)

  if (coffee.recipeFamily === 'espresso') {
    return {
      sizeMl: size,
      capacityMl: SHOT_GLASS_ML,
      headspaceMl: SHOT_GLASS_ML - size,
      foamMl: 0,
      iceMl: 0,
      bodyMl: size,
      espressoMl: size,
      milkMl: 0,
      waterMl: 0,
    }
  }

  const headspaceMl = size * HEADSPACE_FRACTION
  const foamMl = recipe.foam === 'none' ? 0 : size * recipeModel.foamFraction
  const iceMl = recipe.temperature === 'iced' ? size * recipeModel.icedLatte.iceDisplacementFraction : 0
  const bodyMl = size - headspaceMl - foamMl - iceMl

  let ratio
  if (coffee.recipeFamily === 'americano') ratio = recipeModel.americano.bodyRatio
  else ratio = (recipe.temperature === 'iced' ? recipeModel.icedLatte : recipeModel.hotLatte).bodyRatio

  return {
    sizeMl: size,
    capacityMl: size,
    headspaceMl,
    foamMl,
    iceMl,
    bodyMl,
    espressoMl: bodyMl * (ratio.espresso ?? 0),
    milkMl: bodyMl * (ratio.milk ?? 0),
    waterMl: bodyMl * (ratio.water ?? 0),
  }
}

export const formatMl = (ml) => `${Math.round(ml)} ml`
