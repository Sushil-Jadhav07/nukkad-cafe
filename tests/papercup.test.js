import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cartReducer, roomFor } from '../src/lib/cart.js'
import { menu } from '../src/lib/catalog.js'
import { priceRecipe } from '../src/lib/pricing.js'
import { CUP_FILES, CUP_HEIGHT, cupBox, defaultRecipe, slides } from '../src/lib/paperCup.js'
import { sizeMl } from '../src/lib/recipe.js'
import { existsSync } from 'node:fs'

describe('paper cup slides', () => {
  it('has one slide per menu coffee, in menu order, with real ids', () => {
    assert.deepEqual(slides.map((s) => s.id), menu.map((c) => c.id))
    assert.equal(slides.length, 6)
  })

  it('adds the default temperature and never converts hot to iced', () => {
    for (const slide of slides) {
      const coffee = menu.find((c) => c.id === slide.id)
      assert.equal(slide.recipe.temperature, coffee.defaultTemperature)
      assert.equal(slide.recipe.quantity, 1)
    }
    assert.equal(defaultRecipe('espresso').temperature, 'hot')
    assert.equal(defaultRecipe('americano').temperature, 'iced')
  })

  it('prices from the real recipe, and espresso uses its own volume', () => {
    for (const slide of slides) assert.equal(slide.unit, priceRecipe(slide.recipe).unit)
    const espresso = slides.find((s) => s.id === 'espresso')
    assert.ok(sizeMl(espresso.recipe) < 100)
    assert.ok(!espresso.served.includes('250'))
  })

  it('one add makes exactly one line of one drink, and a second add merges', () => {
    const slide = slides[0]
    const once = cartReducer([], { type: 'add', recipe: slide.recipe })
    assert.equal(once.length, 1)
    assert.equal(once[0].id, slide.lineId)
    assert.equal(once[0].recipe.quantity, 1)
    const twice = cartReducer(once, { type: 'add', recipe: slide.recipe })
    assert.equal(twice.length, 1)
    assert.equal(twice[0].recipe.quantity, 2)
    assert.equal(roomFor(twice, slide.recipe), 7)
  })
})

describe('six distinct cups', () => {
  it('maps every coffee to its own cup picture, none repeated', () => {
    const sources = slides.map((s) => s.cup.src)
    assert.equal(new Set(sources).size, 6)
    assert.deepEqual(
      slides.map((s) => s.cup.id),
      ['espresso', 'americano', 'flat-white', 'iced-vanilla', 'iced-caramel', 'mocha'],
    )
    for (const key of Object.values(CUP_FILES)) assert.ok(existsSync(`public/nukkad/assets/nukkad-moods/cups/${key}.webp`), key)
  })

  it('keeps the espresso the smallest and every ratio within the stage', () => {
    const smallest = Math.min(...Object.values(CUP_HEIGHT))
    assert.equal(CUP_HEIGHT.espresso, smallest)
    for (const value of Object.values(CUP_HEIGHT)) assert.ok(value > 0 && value <= 1)
  })

  it('keeps the older wash relative cup heights', () => {
    const original = { espresso: 0.58, americano: 0.97, 'flat-white': 0.95, 'vanilla-latte': 0.93, 'caramel-latte': 0.93, mocha: 0.97 }
    for (const id of Object.keys(original)) {
      assert.ok(Math.abs(CUP_HEIGHT[id] / CUP_HEIGHT.mocha - original[id] / original.mocha) < 1e-9, id)
    }
  })

  it('places the visible shape in its own box without stretching', () => {
    const box = cupBox({ width: 1000, height: 1400, left: 100, top: 200, right: 900, bottom: 1300 })
    assert.equal(box.aspect, 800 / 1100)
    assert.equal(box.imgWidth, (1000 / 800) * 100)
    assert.equal(box.imgHeight, (1400 / 1100) * 100)
    // Picture scale is the same on both axes, so the aspect ratio is kept.
    assert.ok(Math.abs((box.imgWidth / box.imgHeight) * box.aspect - 1000 / 1400) < 1e-9)
    assert.equal(box.imgLeft, -12.5)
    assert.equal(box.imgTop, (-200 / 1100) * 100)
  })
})

describe('layers', () => {
  it('gives every coffee its own PNG background and circle and its own ingredients, all present on disk', () => {
    for (const kind of ['background', 'circle', 'ingredients']) {
      assert.equal(new Set(slides.map((s) => s.layers[kind])).size, 6, kind)
    }
    for (const slide of slides) {
      for (const kind of ['background', 'circle', 'ingredients']) {
        const file = slide.layers[kind].replace(/^\/nukkad\//, 'public/nukkad/')
        assert.ok(existsSync(file), file)
      }
      assert.ok(slide.layers.ratio > 1.7 && slide.layers.ratio < 1.8)
      assert.ok(slide.layers.background.endsWith('background.png') && slide.layers.circle.endsWith('circle.png'))
      assert.ok(slide.cup.src.endsWith(`${CUP_FILES[slide.id]}.webp`))
    }
  })
})
