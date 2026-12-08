import assert from 'node:assert/strict'
import test from 'node:test'
import { createShutter, cupPlacement, recipeRows, WINDOW } from '../src/lib/orderWindow.js'
import { normalizeRecipe, signatureRecipe } from '../src/lib/recipe.js'
import menu from '../src/data/menu.json' with { type: 'json' }

const tick = () => new Promise((resolve) => setImmediate(resolve))

/** Fake effects. `gate` entries can hold a step open until the test lets it go. */
function harness({ reduced = false, failing = [] } = {}) {
  const log = []
  const loaded = new Set()
  const gates = { preload: new Map(), move: [] }
  const snapshots = []
  let cancelMove = null
  let cancelWait = null
  const effects = {
    displayed: 'a',
    preload: (id) => {
      log.push(`preload ${id}`)
      return new Promise((resolve, reject) => {
        const finish = () => (failing.includes(id) ? reject(new Error('x')) : (loaded.add(id), resolve()))
        if (gates.preload.has(id)) gates.preload.set(id, finish)
        else finish()
      })
    },
    isLoaded: (id) => loaded.has(id),
    move: (from, to) => {
      log.push(`move ${from}>${to}`)
      return new Promise((resolve, reject) => {
        cancelMove = () => reject(new Error('cancelled'))
        if (gates.move.length) gates.move.shift()(resolve)
        else resolve()
      })
    },
    cancelMove: () => cancelMove?.(),
    wait: () => new Promise((resolve, reject) => {
      cancelWait = () => reject(new Error('cancelled'))
      resolve()
    }),
    cancelWait: () => cancelWait?.(),
    commit: (id) => log.push(`commit ${id}`),
    reduced: () => reduced,
    onChange: (snapshot) => snapshots.push(snapshot.phase),
  }
  return { effects, log, gates, loaded, snapshots }
}

test('choosing the coffee already shown does nothing', async () => {
  const h = harness()
  const shutter = createShutter(h.effects)
  shutter.request('a')
  await tick()
  assert.deepEqual(h.log, [])
  assert.equal(shutter.state.phase, 'open')
})

test('a different coffee: load, close, swap while shut, open', async () => {
  const h = harness()
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  assert.deepEqual(h.log, ['preload b', 'move -102>0', 'commit b', 'move 0>-102'])
  assert.deepEqual(h.snapshots, ['open', 'loading', 'closing', 'closed', 'closed', 'opening', 'open'])
  assert.deepEqual(shutter.state, { phase: 'open', requested: 'b', displayed: 'b', failed: null })
})

test('rapid clicks: one cycle, the latest choice wins, nothing stacks', async () => {
  const h = harness()
  h.gates.preload.set('b', null)
  const shutter = createShutter(h.effects)
  shutter.request('b')
  shutter.request('c')
  shutter.request('d')
  await tick()
  h.gates.preload.get('b')() // b finishes loading; d is the latest, so d is loaded next
  await tick()
  assert.equal(h.log.filter((entry) => entry.startsWith('move')).length, 2, 'one close and one open')
  assert.deepEqual(h.log.filter((entry) => entry.startsWith('commit')), ['commit d'])
  assert.equal(shutter.state.displayed, 'd')
  assert.equal(shutter.state.phase, 'open')
})

test('a click while the shutter is closing is used at the swap, and waits for its picture', async () => {
  const h = harness()
  let finishClose
  h.gates.move.push((resolve) => (finishClose = resolve))
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  assert.equal(shutter.state.phase, 'closing')
  h.gates.preload.set('c', null)
  shutter.request('c')
  finishClose()
  await tick()
  assert.equal(shutter.state.phase, 'closed', 'stays shut while the newest picture loads')
  assert.deepEqual(h.log.filter((entry) => entry.startsWith('commit')), [])
  h.gates.preload.get('c')()
  await tick()
  assert.deepEqual(h.log.filter((entry) => entry.startsWith('commit')), ['commit c'])
  assert.equal(shutter.state.displayed, 'c')
  assert.equal(shutter.state.phase, 'open')
})

test('changing your mind back to the shown coffee cancels the swap', async () => {
  const h = harness()
  h.gates.preload.set('b', null)
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  shutter.request('a')
  h.gates.preload.get('b')()
  await tick()
  assert.deepEqual(h.log.filter((entry) => entry.startsWith('move') || entry.startsWith('commit')), [])
  assert.deepEqual(shutter.state, { phase: 'open', requested: 'a', displayed: 'a', failed: null })
})

test('a picture that cannot load keeps the old cup and says so', async () => {
  const h = harness({ failing: ['b'] })
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  assert.deepEqual(h.log, ['preload b'])
  assert.deepEqual(shutter.state, { phase: 'open', requested: 'a', displayed: 'a', failed: 'b' })
  shutter.request('c')
  await tick()
  assert.equal(shutter.state.displayed, 'c')
  assert.equal(shutter.state.failed, null)
})

test('reduced motion swaps at once, with no shutter', async () => {
  const h = harness({ reduced: true })
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  assert.deepEqual(h.log, ['preload b', 'commit b'])
  assert.equal(shutter.state.phase, 'open')
})

test('settle during a close shows the latest loaded choice and leaves the shutter open', async () => {
  const h = harness()
  h.gates.move.push(() => {})
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  assert.equal(shutter.state.phase, 'closing')
  shutter.settle()
  await tick()
  assert.deepEqual(shutter.state, { phase: 'open', requested: 'b', displayed: 'b', failed: null })
  assert.equal(h.log.filter((entry) => entry === 'commit b').length, 1)
})

test('destroy stops everything: no commit, no state change afterwards', async () => {
  const h = harness()
  h.gates.move.push(() => {})
  const shutter = createShutter(h.effects)
  shutter.request('b')
  await tick()
  const before = h.snapshots.length
  shutter.destroy()
  await tick()
  assert.equal(h.snapshots.length, before)
  assert.deepEqual(h.log.filter((entry) => entry.startsWith('commit')), [])
})

test('a change from outside is adopted without a shutter', async () => {
  const h = harness()
  const shutter = createShutter(h.effects)
  shutter.adopt('e')
  assert.deepEqual(shutter.state, { phase: 'open', requested: 'e', displayed: 'e', failed: null })
  assert.deepEqual(h.log, [])
})

test('every coffee on the menu has a cup that stands centred on the sill, inside the aperture', () => {
  for (const coffee of menu) {
    const cup = WINDOW.cups[coffee.id]
    assert.ok(cup, `${coffee.id} has a cup`)
    const place = cupPlacement(coffee.id)
    const number = (value) => Number.parseFloat(value) / 100
    const { left, bottom, width, height } = Object.fromEntries(Object.entries(place.style).map(([k, v]) => [k, number(v)]))
    // visible base height above the aperture floor and visible centre
    const visibleBase = bottom + ((cup.height - cup.bottom) / cup.height) * height
    const visibleCentre = left + ((cup.left + cup.right) / 2 / cup.width) * width
    assert.ok(Math.abs(visibleBase - 0.035) < 0.001, `${coffee.id} base`)
    assert.ok(Math.abs(visibleCentre - 0.5) < 0.001, `${coffee.id} centre`)
    const visibleTop = visibleBase + ((cup.bottom - cup.top) / cup.height) * height
    assert.ok(visibleTop < 1, `${coffee.id} stays under the aperture top`)
    // the picture keeps its own proportions inside the aperture box
    const apertureAspect = WINDOW.aperture.height / WINDOW.aperture.width
    assert.ok(Math.abs((width / height) / (cup.width / cup.height) - apertureAspect) < 0.002, `${coffee.id} not stretched`)
  }
})

test('the receipt rows follow the coffee: espresso is a hot shot only, a latte has foam and topping', () => {
  const espresso = recipeRows(signatureRecipe('espresso'))
  assert.deepEqual(espresso.map((row) => row.id), ['temperature', 'size', 'sweetness'])
  assert.equal(espresso[1].label, 'Shot')
  assert.equal(espresso[0].value, 'Hot')
  const latte = recipeRows(normalizeRecipe({ coffeeId: 'caramel-latte', temperature: 'iced', milk: 'oat' }))
  assert.deepEqual(latte.map((row) => row.id), ['temperature', 'size', 'milk', 'sweetness', 'foam', 'finish'])
  assert.equal(latte.find((row) => row.id === 'milk').value, 'Oat')
  const americano = recipeRows(signatureRecipe('americano', 'hot'))
  assert.deepEqual(americano.map((row) => row.id), ['temperature', 'size', 'sweetness'])
})
