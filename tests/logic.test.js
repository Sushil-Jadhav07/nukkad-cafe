import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cartCount, cartReducer, cartTotal, loadCart, saveCart } from '../src/lib/cart.js'
import { menu, options } from '../src/lib/catalog.js'
import { surfaceYForFraction, GLASS } from '../src/lib/glassGeometry.js'
import { finalCup, videoAvailability } from '../src/lib/presentation.js'
import { priceRecipe } from '../src/lib/pricing.js'
import { allowedOptions, normalizeRecipe, recipeKey, recipeReducer, signatureRecipe } from '../src/lib/recipe.js'
import { buildTimeline, frameState, getSteps } from '../src/lib/stages.js'
import { computeVolumes } from '../src/lib/volumes.js'

/** Every recipe the interface can produce. */
function* everyRecipe() {
  for (const coffee of menu) {
    for (const temperature of coffee.temperatures) {
      const allowed = allowedOptions(coffee.id, temperature)
      for (const size of allowed.sizes) {
        for (const milk of allowed.milks.length ? allowed.milks : [null]) {
          for (const foam of allowed.foams) {
            for (const finish of allowed.finishes) {
              yield normalizeRecipe({ coffeeId: coffee.id, temperature, size: size.id, milk, foam, finish })
            }
          }
        }
      }
    }
  }
}

const memoryStorage = () => {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

describe('pricing', () => {
  it('keeps the default syrup inside the base price', () => {
    const plain = normalizeRecipe({ coffeeId: 'vanilla-latte', size: 'small', milk: 'dairy', foam: 'none', finish: 'none' })
    assert.equal(priceRecipe(plain).unit, 260)
    assert.deepEqual(priceRecipe(plain).extras, [])
  })

  it('adds size, milk, foam and finish once each, then multiplies by quantity', () => {
    const recipe = normalizeRecipe({
      coffeeId: 'caramel-latte',
      temperature: 'iced',
      size: 'large',
      milk: 'almond',
      foam: 'cold-foam',
      finish: 'caramel-drizzle',
      quantity: 3,
    })
    const price = priceRecipe(recipe)
    assert.equal(price.unit, 280 + 60 + 40 + 30 + 20)
    assert.equal(price.total, price.unit * 3)
    assert.equal(price.extrasTotal, 150)
  })

  it('never charges milk on a drink without milk', () => {
    const recipe = normalizeRecipe({ coffeeId: 'espresso', size: 'double', milk: 'almond' })
    assert.equal(recipe.milk, null)
    assert.equal(priceRecipe(recipe).unit, 160)
  })

  it('clamps quantity to the allowed range', () => {
    const base = signatureRecipe('mocha')
    assert.equal(normalizeRecipe({ ...base, quantity: 0 }).quantity, 1)
    assert.equal(normalizeRecipe({ ...base, quantity: 40 }).quantity, options.quantity.max)
    assert.equal(normalizeRecipe({ ...base, quantity: 'abc' }).quantity, 1)
  })
})

describe('compatibility', () => {
  it('never puts ice or cold foam in a hot drink', () => {
    for (const recipe of everyRecipe()) {
      if (recipe.temperature !== 'hot') continue
      assert.notEqual(recipe.foam, 'cold-foam')
      assert.ok(!getSteps(recipe).includes('ice'))
      assert.equal(computeVolumes(recipe).iceMl, 0)
    }
    const forced = normalizeRecipe({ coffeeId: 'vanilla-latte', temperature: 'hot', foam: 'cold-foam' })
    assert.notEqual(forced.foam, 'cold-foam')
  })

  it('gives espresso only shot sizes and no latte controls', () => {
    const allowed = allowedOptions('espresso', 'iced')
    assert.deepEqual(allowed.temperatures, ['hot'])
    assert.deepEqual(allowed.sizes.map((size) => size.id), ['single', 'double'])
    assert.deepEqual([allowed.milks, allowed.foams, allowed.finishes], [[], ['none'], ['none']])
    assert.deepEqual(getSteps(signatureRecipe('espresso')), ['espresso'])
  })

  it('makes americano from espresso and water only', () => {
    assert.deepEqual(getSteps(signatureRecipe('americano', 'hot')), ['espresso', 'water'])
    assert.deepEqual(getSteps(signatureRecipe('americano', 'iced')), ['ice', 'espresso', 'water'])
    assert.equal(computeVolumes(signatureRecipe('americano')).milkMl, 0)
  })

  it('orders iced and hot lattes correctly', () => {
    assert.deepEqual(getSteps(signatureRecipe('caramel-latte', 'iced')), ['ice', 'milk', 'espresso', 'foam', 'finish'])
    assert.deepEqual(getSteps(signatureRecipe('caramel-latte', 'hot')), ['espresso', 'milk', 'foam', 'finish'])
  })

  it('matches foam to the new temperature when temperature changes', () => {
    const iced = signatureRecipe('caramel-latte', 'iced')
    const hot = recipeReducer(iced, { type: 'set', field: 'temperature', value: 'hot' })
    assert.equal(hot.foam, 'milk-foam')
    assert.equal(recipeReducer(hot, { type: 'set', field: 'temperature', value: 'iced' }).foam, 'cold-foam')
    assert.equal(recipeReducer(signatureRecipe('flat-white'), { type: 'set', field: 'temperature', value: 'iced' }).temperature, 'hot')
  })

  it('treats quantity as separate from the drink itself', () => {
    const recipe = signatureRecipe('mocha')
    assert.equal(recipeKey(recipe), recipeKey({ ...recipe, quantity: 5 }))
    assert.notEqual(recipeKey(recipe), recipeKey({ ...recipe, finish: 'none' }))
  })

  it('shows a clear-cup photo only when it matches the order', () => {
    assert.equal(finalCup(signatureRecipe('caramel-latte', 'iced')).kind, 'clear')
    const noCaramel = { ...signatureRecipe('caramel-latte', 'iced'), finish: 'none' }
    assert.equal(finalCup(noCaramel).kind, 'paper')
    assert.ok(!finalCup(noCaramel).src.includes('caramel'))
    assert.equal(finalCup(signatureRecipe('vanilla-latte', 'hot')).kind, 'paper')
  })

  it('offers the filmed mode only with a source and a fixed recipe', () => {
    assert.equal(videoAvailability({ preparationVideo: { status: 'pending', src: null, fixedRecipe: null } }).available, false)
    assert.equal(videoAvailability({ preparationVideo: { status: 'ready', src: 'x', fixedRecipe: null } }).available, false)
    assert.equal(videoAvailability().available, true)
  })
})

describe('volume accounting', () => {
  it('fills every recipe within the glass, leaving headspace', () => {
    for (const recipe of everyRecipe()) {
      const volumes = computeVolumes(recipe)
      const parts = volumes.espressoMl + volumes.milkMl + volumes.waterMl
      assert.ok(Math.abs(parts - volumes.bodyMl) < 1e-9, recipeKey(recipe))
      const final = frameState(recipe, 1)
      assert.ok(final.topLevel <= 0.95 + 1e-9, `${recipeKey(recipe)} overflows: ${final.topLevel}`)
      if (recipe.coffeeId !== 'espresso') {
        const total = volumes.bodyMl + volumes.iceMl + volumes.foamMl + volumes.headspaceMl
        assert.ok(Math.abs(total - volumes.sizeMl) < 1e-9)
        assert.ok(Math.abs(final.topLevel - 0.95) < 1e-9)
      }
    }
  })

  it('rises monotonically as preparation progresses', () => {
    for (const recipe of everyRecipe()) {
      let previous = 0
      for (let i = 0; i <= 200; i += 1) {
        const frame = frameState(recipe, i / 200)
        assert.ok(frame.topLevel >= previous - 1e-9, `${recipeKey(recipe)} dropped at ${i}`)
        assert.ok(frame.topLevel <= 0.95 + 1e-9)
        previous = frame.topLevel
      }
    }
  })

  it('settles all ice before any liquid is poured', () => {
    for (const recipe of everyRecipe()) {
      if (recipe.temperature !== 'iced') continue
      for (let i = 0; i <= 400; i += 1) {
        const frame = frameState(recipe, i / 400)
        if (frame.liquidMl > 0) assert.equal(frame.ice, 1, recipeKey(recipe))
      }
    }
  })

  it('stops each stream at the end of its stage', () => {
    const recipe = signatureRecipe('caramel-latte', 'iced')
    const milk = buildTimeline(recipe).find((stage) => stage.id === 'milk')
    const atEnd = frameState(recipe, milk.end + 1e-9)
    assert.notEqual(atEnd.stream?.kind, 'milk')
    assert.ok(Math.abs(atEnd.milkMl - computeVolumes(recipe).milkMl) < 1e-6)
  })

  it('uses the stated shot volumes for espresso', () => {
    assert.equal(computeVolumes(signatureRecipe('espresso')).espressoMl, 30)
    assert.equal(computeVolumes({ ...signatureRecipe('espresso'), size: 'double' }).espressoMl, 60)
  })

  it('maps volume fraction to height inside the glass', () => {
    assert.equal(surfaceYForFraction(0), GLASS.floorY)
    assert.ok(Math.abs(surfaceYForFraction(1) - GLASS.rimY) < 0.01)
    let previous = GLASS.floorY
    for (let i = 1; i <= 20; i += 1) {
      const y = surfaceYForFraction(i / 20)
      assert.ok(y < previous)
      previous = y
    }
  })
})

describe('demo bag', () => {
  it('merges identical drinks, caps quantity, removes and totals', () => {
    const recipe = { ...signatureRecipe('flat-white'), quantity: 6 }
    let lines = cartReducer([], { type: 'add', recipe })
    lines = cartReducer(lines, { type: 'add', recipe })
    assert.equal(lines.length, 1)
    assert.equal(cartCount(lines), 9)
    lines = cartReducer(lines, { type: 'setQuantity', id: lines[0].id, quantity: 2 })
    assert.equal(cartTotal(lines), priceRecipe(recipe).unit * 2)
    assert.deepEqual(cartReducer(lines, { type: 'remove', id: lines[0].id }), [])
  })

  it('survives a reload and ignores broken storage', () => {
    const storage = memoryStorage()
    const lines = cartReducer([], { type: 'add', recipe: { ...signatureRecipe('mocha'), quantity: 4 } })
    saveCart(storage, lines)
    assert.deepEqual(loadCart(storage), lines)
    storage.setItem('nukkad.demo-bag.v1', '{not json')
    assert.deepEqual(loadCart(storage), [])
    storage.setItem('nukkad.demo-bag.v1', '[{"coffeeId":"nope"},null]')
    assert.deepEqual(loadCart(storage), [])
  })
})
