import { FINISH_LABELS, FOAM_LABELS, MILK_LABELS, getCoffee, recipeModel } from './catalog.js'
import { computeVolumes } from './volumes.js'

const WEIGHTS = { ice: 1.1, espresso: 1.1, milk: 1.8, water: 1.8, foam: 0.9, finish: 0.8 }
const LEAD_IN = 0.02
const LEAD_OUT = 0.03
// Share of a pour stage spent with the stream still travelling to the surface.
export const STREAM_FALL = 0.08

export const clamp01 = (value) => Math.min(1, Math.max(0, value))
export const smooth = (value) => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}

export function getSteps(recipe) {
  const coffee = getCoffee(recipe.coffeeId)
  let steps
  if (coffee.recipeFamily === 'espresso') steps = recipeModel.espresso.steps
  else if (coffee.recipeFamily === 'americano') {
    steps = recipe.temperature === 'iced' ? recipeModel.americano.stepsIced : recipeModel.americano.stepsHot
  } else steps = (recipe.temperature === 'iced' ? recipeModel.icedLatte : recipeModel.hotLatte).steps

  return steps.filter((step) => {
    if (step === 'foam') return recipe.foam !== 'none'
    if (step === 'finish') return recipe.finish !== 'none'
    return true
  })
}

export function stageLabel(step, recipe) {
  const volumes = computeVolumes(recipe)
  const ml = (value) => `${Math.round(value)} ml`
  switch (step) {
    case 'ice':
      return { title: 'Ice', detail: 'Settles in first' }
    case 'espresso':
      return { title: 'Espresso', detail: ml(volumes.espressoMl) }
    case 'milk':
      return {
        title: `${recipe.temperature === 'hot' ? 'Steamed' : 'Cold'} ${MILK_LABELS[recipe.milk].toLowerCase()} milk`,
        detail: ml(volumes.milkMl),
      }
    case 'water':
      return { title: recipe.temperature === 'hot' ? 'Hot water' : 'Cold water', detail: ml(volumes.waterMl) }
    case 'foam':
      return { title: FOAM_LABELS[recipe.foam], detail: ml(volumes.foamMl) }
    case 'finish':
      return { title: FINISH_LABELS[recipe.finish], detail: 'On top' }
    default:
      return { title: step, detail: '' }
  }
}

export function buildTimeline(recipe) {
  const steps = getSteps(recipe)
  const total = steps.reduce((sum, step) => sum + WEIGHTS[step], 0)
  const span = 1 - LEAD_IN - LEAD_OUT
  let cursor = LEAD_IN
  return steps.map((id, index) => {
    const start = cursor
    cursor += (WEIGHTS[id] / total) * span
    return { id, start, end: index === steps.length - 1 ? 1 - LEAD_OUT : cursor }
  })
}

/**
 * Everything a renderer needs to draw the drink at a given progress (0..1).
 * Pure: scrubbing backwards gives exactly the same frames in reverse.
 */
export function frameState(recipe, progress) {
  const p = clamp01(progress)
  const volumes = computeVolumes(recipe)
  const timeline = buildTimeline(recipe)
  const local = {}
  for (const stage of timeline) local[stage.id] = clamp01((p - stage.start) / (stage.end - stage.start))

  const poured = (id) => (id in local ? clamp01((local[id] - STREAM_FALL) / (1 - STREAM_FALL)) : 0)
  const espressoMl = volumes.espressoMl * poured('espresso')
  const milkMl = volumes.milkMl * poured('milk')
  const waterMl = volumes.waterMl * poured('water')
  const liquidMl = espressoMl + milkMl + waterMl

  // Ice lifts the level only as liquid surrounds it; fully submerged by half the pour.
  const ice = local.ice ?? 0
  const submergedIceMl = volumes.iceMl * clamp01(liquidMl / (volumes.bodyMl * 0.5))
  const foam = smooth(local.foam ?? 0)
  const foamMl = volumes.foamMl * foam

  const liquidLevel = (liquidMl + submergedIceMl) / volumes.capacityMl
  const topLevel = liquidLevel + foamMl / volumes.capacityMl

  const active = timeline.find((stage) => local[stage.id] > 0 && local[stage.id] < 1) ?? null
  const isPour = active && ['espresso', 'milk', 'water'].includes(active.id)

  return {
    progress: p,
    timeline,
    local,
    volumes,
    ice,
    espresso: poured('espresso'),
    milk: poured('milk'),
    water: poured('water'),
    foam,
    finish: smooth(local.finish ?? 0),
    espressoMl,
    milkMl,
    waterMl,
    liquidMl,
    foamMl,
    liquidLevel,
    topLevel,
    activeId: active?.id ?? null,
    stream: isPour ? { kind: active.id, local: local[active.id] } : null,
    done: p >= 0.999,
  }
}
