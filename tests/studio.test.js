import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cartReducer } from '../src/lib/cart.js'
import { createFrameCache } from '../src/lib/frameCache.js'
import { prepWanted } from '../src/lib/preparation.js'
import { priceRecipe } from '../src/lib/pricing.js'
import { activeRecipe, cinematicRecipe, initialStudio, studioReducer } from '../src/state/studio.js'

describe('frame cache', () => {
  const tick = () => new Promise((resolve) => setImmediate(resolve))
  const manual = () => {
    const waiting = new Map()
    const disposed = []
    const load = (index, signal) =>
      new Promise((resolve, reject) => waiting.set(index, { resolve: () => resolve(index), reject: () => reject(new Error('no')), signal }))
    return { waiting, disposed, load, dispose: (frame) => disposed.push(frame) }
  }

  it('limits requests in flight and decoded frames held', async () => {
    const io = manual()
    const cache = createFrameCache({ load: io.load, dispose: io.dispose, concurrency: 3, capacity: 5 })
    for (let at = 0; at < 40; at += 4) {
      cache.want(prepWanted(at, 1), at)
      assert.ok(cache.stats().pending <= 3)
      for (const request of [...io.waiting.values()]) request.resolve()
      await tick()
      assert.ok(cache.stats().cached <= 5)
    }
    assert.ok(io.disposed.length > 0)
  })

  it('cancels stale loads and discards them if they still arrive', async () => {
    const io = manual()
    const cache = createFrameCache({ load: io.load, dispose: io.dispose, concurrency: 2, capacity: 6 })
    cache.want([10, 11], 10)
    const old = io.waiting.get(10)
    cache.want([500, 501], 500)
    assert.ok(old.signal.aborted)
    old.resolve()
    await tick()
    assert.equal(cache.get(10), undefined)
    assert.deepEqual(io.disposed, [10])
    assert.ok(io.waiting.has(500))
  })

  it('never evicts the frame on screen, and can retry a failure', async () => {
    const io = manual()
    const cache = createFrameCache({ load: io.load, dispose: io.dispose, concurrency: 1, capacity: 2 })
    cache.want([1], 1)
    io.waiting.get(1).resolve()
    await tick()
    cache.hold(1)
    for (const at of [50, 60, 70]) {
      cache.want([at], at)
      io.waiting.get(at).resolve()
      await tick()
    }
    assert.equal(cache.get(1), 1)
    cache.want([80], 80)
    io.waiting.get(80).reject()
    await tick()
    io.waiting.get(80).reject()
    await tick()
    assert.ok(cache.failed(80))
    cache.retry()
    assert.ok(!cache.failed(80))
    io.waiting.get(80).resolve()
    await tick()
    assert.equal(cache.get(80), 80)
    cache.destroy()
    assert.equal(cache.stats().cached, 0)
  })
})

describe('cinematic recipe', () => {
  const custom = () => {
    let state = studioReducer(initialStudio(), { type: 'selectCoffee', coffeeId: 'mocha' })
    state = studioReducer(state, { type: 'set', field: 'milk', value: 'almond' })
    return studioReducer(state, { type: 'mode', mode: 'image' })
  }

  it('is the iced oat latte with cold foam that was filmed, priced by the shared logic', () => {
    const recipe = cinematicRecipe()
    assert.deepEqual(
      [recipe.coffeeId, recipe.temperature, recipe.size, recipe.milk, recipe.foam, recipe.finish],
      ['caramel-latte', 'iced', 'medium', 'oat', 'cold-foam', 'none'],
    )
    // No drizzle was filmed, so none is sold with it, and the price is whatever the menu says.
    const price = priceRecipe(recipe)
    assert.ok(!price.extras.some((extra) => extra.id === 'finish'))
    assert.equal(price.unit, price.base + price.extrasTotal)
  })

  it('never writes over the custom mix, and gives it back', () => {
    const before = custom()
    let state = studioReducer(before, { type: 'mode', mode: 'cinematic' })
    assert.equal(state.recipe, before.recipe)
    assert.equal(activeRecipe(state).milk, 'oat')
    state = studioReducer(state, { type: 'set', field: 'quantity', value: 3 })
    assert.equal(activeRecipe(state).quantity, 3)
    assert.equal(state.recipe, before.recipe)
    state = studioReducer(state, { type: 'customize' })
    assert.equal(state.mode, 'image')
    assert.equal(activeRecipe(state), before.recipe)
  })

  it('routes any size or option change back to the custom views', () => {
    const state = studioReducer(studioReducer(custom(), { type: 'mode', mode: 'cinematic' }), { type: 'set', field: 'size', value: 'large' })
    assert.equal(state.mode, 'image')
    assert.equal(state.recipe.size, 'large')
    assert.equal(state.recipe.milk, 'almond')
    assert.equal(state.prepared, false)
    assert.equal(cinematicRecipe().size, 'medium')
  })

  it('goes into the bag as an ordinary line', () => {
    const lines = cartReducer([], { type: 'add', recipe: { ...cinematicRecipe(), quantity: 2 } })
    assert.deepEqual(lines[0].recipe, { ...cinematicRecipe(), quantity: 2 })
  })
})
