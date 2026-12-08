import assert from 'node:assert/strict'
import { closeSync, openSync, readSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createFrameCache } from '../src/lib/frameCache.js'
import {
  copyOpacity,
  focusAt,
  heroFrame,
  heroFrameCount,
  heroIndex,
  heroManifest,
  heroSequences,
  heroSettings,
  heroTransform,
  heroUrl,
  heroWanted,
} from '../src/lib/hero.js'

const publicDir = fileURLToPath(new URL('../public', import.meta.url))
const IDS = ['01-coastline', '02-street', '03-entrance', '04-interior']

/** Width and height of a lossy (VP8) WebP, from its first 30 bytes. */
function webpSize(file) {
  const head = Buffer.alloc(30)
  const handle = openSync(file, 'r')
  readSync(handle, head, 0, 30, 0)
  closeSync(handle)
  assert.equal(head.toString('ascii', 8, 16), 'WEBPVP8 ', file)
  return [head.readUInt16LE(26) & 0x3fff, head.readUInt16LE(28) & 0x3fff]
}

describe('opening frames', () => {
  it('keeps the four sequences in story order', () => {
    assert.deepEqual(heroSequences.map((s) => s.id), IDS)
  })

  it('accounts for all 952 source frames: played or recorded as trimmed', () => {
    assert.equal(heroManifest.untrimmedTotal, 952)
    for (const { frames, trimmed, sourceCount } of heroSequences) {
      const tail = trimmed.tail ? Array.from({ length: trimmed.tail.to - trimmed.tail.from + 1 }, (_, i) => trimmed.tail.from + i) : []
      if (trimmed.tail) assert.ok(trimmed.tail.reason)
      const all = [...new Set([...frames, ...trimmed.exactDuplicates, ...tail])].sort((a, b) => a - b)
      assert.deepEqual(all, Array.from({ length: sourceCount }, (_, i) => i + 1))
      assert.ok(frames.every((f, i) => i === 0 || f > frames[i - 1]), 'frames are in numeric order')
    }
  })

  it('has cumulative offsets that join into one timeline', () => {
    let offset = 0
    for (const sequence of heroSequences) {
      assert.equal(sequence.offset, offset)
      assert.equal(sequence.count, sequence.frames.length)
      offset += sequence.count
    }
    assert.equal(heroFrameCount, offset)
  })

  it('has every played frame on disk at both sizes, and nothing else', () => {
    for (const sequence of heroSequences) {
      for (const [variant, size] of Object.entries(heroManifest.variants)) {
        const folder = `${publicDir}/nukkad/${sequence.path}/${variant}`
        const expected = sequence.frames.map((f) => `ezgif-frame-${String(f).padStart(3, '0')}.webp`)
        assert.deepEqual(readdirSync(folder).sort(), expected)
        for (const file of [expected[0], expected.at(-1)]) assert.deepEqual(webpSize(`${folder}/${file}`), [size.width, size.height])
      }
    }
  })
})

describe('scroll to frame', () => {
  it('maps the ends of the scroll to the first and last frame, and clamps', () => {
    assert.equal(heroIndex(0), 0)
    assert.equal(heroIndex(1), heroFrameCount - 1)
    assert.equal(heroIndex(-3), 0)
    assert.equal(heroIndex(7), heroFrameCount - 1)
    assert.equal(heroIndex(Number.NaN), 0)
  })

  it('crosses each join from the last frame of one folder to the first of the next', () => {
    for (let i = 1; i < heroSequences.length; i += 1) {
      const join = heroSequences[i].offset
      assert.match(heroUrl(join - 1, 'desktop'), new RegExp(`${IDS[i - 1]}/desktop/ezgif-frame-\\d{3}\\.webp$`))
      assert.match(heroUrl(join, 'desktop'), new RegExp(`${IDS[i]}/desktop/ezgif-frame-001\\.webp$`))
    }
    assert.equal(heroFrame(heroFrameCount - 1).frame, heroSequences.at(-1).frames.at(-1))
  })

  it('asks for the current frame first and reaches across the next join both ways', () => {
    const join = heroSequences[1].offset
    const forward = heroWanted(join - 20, 1, 1)
    assert.equal(forward[0], join - 20)
    assert.ok(forward.includes(join + 3))
    const back = heroWanted(join + 20, -1, 1)
    assert.equal(back[0], join + 20)
    assert.ok(back.includes(join - 4))
    for (const speed of [1, 6, 50]) {
      const list = heroWanted(heroFrameCount - 2, 1, speed)
      assert.ok(list.every((i) => i >= 0 && i < heroFrameCount))
      assert.ok(list.length <= heroSettings.cache.mobile.capacity + 8)
    }
    assert.ok(heroWanted(100, 1, 6).includes(100 + 6 * 8), 'looks further ahead when scrolling fast')
  })
})

describe('loading while the page keeps moving', () => {
  const settle = () => new Promise((resolve) => setImmediate(resolve))
  const make = (keepWithin) => {
    const pending = new Map()
    const aborted = []
    const cache = createFrameCache({
      concurrency: 3,
      capacity: 20,
      keepWithin,
      load: (index, signal) =>
        new Promise((resolve) => {
          pending.set(index, resolve)
          signal.addEventListener('abort', () => aborted.push(index))
        }),
    })
    return { cache, pending, aborted }
  }

  it('lets loads just behind a steady scroll finish, then starts the new target', async () => {
    const { cache, pending, aborted } = make(48)
    cache.want([10, 11, 12], 10)
    cache.want([30, 31, 32], 30)
    assert.deepEqual(aborted, [])
    pending.get(11)('eleven')
    await settle()
    assert.equal(cache.get(11), 'eleven')
    assert.ok(pending.has(30), 'the freed slot goes to the current target')
  })

  it('seeks straight to the target after a jump', () => {
    const { cache, pending, aborted } = make(48)
    cache.want([10, 11, 12], 10)
    cache.want([55, 56, 57], 55, true)
    assert.deepEqual(aborted.sort(), [10, 11, 12])
    assert.ok(pending.has(55))
  })

  it('gives up on loads left very far behind', () => {
    const { cache, aborted } = make(48)
    cache.want([10, 11, 12], 10)
    cache.want([300, 301, 302], 300)
    assert.deepEqual(aborted.sort(), [10, 11, 12])
  })

  it('still cancels everything when asked for nothing', () => {
    const { cache, aborted } = make(48)
    cache.want([10, 11, 12], 10)
    cache.want([], 10)
    assert.equal(aborted.length, 3)
  })
})

describe('framing', () => {
  it('covers any screen without stretching or leaving a gap', () => {
    for (const [w, h] of [[1440, 900], [1912, 940], [3440, 1440], [390, 844], [768, 1024], [844, 390]]) {
      for (const index of [0, heroSequences[1].offset, heroSequences[2].offset, heroFrameCount - 1]) {
        const box = heroTransform(w, h, index)
        assert.ok(box.x <= 0.001 && box.y <= 0.001)
        assert.ok(box.x + box.width >= w - 0.001 && box.y + box.height >= h - 0.001)
        assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.001)
      }
    }
  })

  it('never pans wide screens and never jumps at a join', () => {
    assert.equal(heroTransform(1440, 900, 0).x, heroTransform(1440, 900, heroSequences[1].offset).x)
    for (const sequence of heroSequences.slice(1)) {
      assert.ok(Math.abs(focusAt(sequence.offset) - focusAt(sequence.offset - 1)) < 0.01)
    }
  })

  it('shows the headline at the start only', () => {
    assert.equal(copyOpacity(0), 1)
    assert.equal(copyOpacity(heroSettings.copyFade[1]), 0)
    assert.equal(copyOpacity(heroFrameCount - 1), 0)
  })
})
