import assert from 'node:assert/strict'
import { closeSync, openSync, readSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  glassAt,
  glassPose,
  handoffState,
  prepBox,
  prepFrame,
  prepFrameCount,
  prepFrameUrl,
  prepIndex,
  prepManifest,
  prepSettings,
  prepStages,
  prepWanted,
  sourceGlass,
  wipeTop,
} from '../src/lib/preparation.js'

const publicDir = fileURLToPath(new URL('../public/nukkad-preparation', import.meta.url))
const ORDER = ['ice', 'milk', 'espresso', 'serve', 'foam']
const { sequences } = prepManifest

/** Width and height of a lossy (VP8) WebP, from its first 30 bytes. */
function webpSize(file) {
  const head = Buffer.alloc(30)
  const handle = openSync(file, 'r')
  readSync(handle, head, 0, 30, 0)
  closeSync(handle)
  assert.equal(head.toString('ascii', 8, 16), 'WEBPVP8 ', file)
  return [head.readUInt16LE(26) & 0x3fff, head.readUInt16LE(28) & 0x3fff]
}

describe('preparation frames', () => {
  it('plays ice, milk, espresso, serving, foam, and the last three belong to the finish', () => {
    assert.deepEqual(sequences.map((s) => s.id), ORDER)
    assert.deepEqual(sequences.map((s) => s.stage), ['ice', 'milk', 'espresso', 'finish', 'finish'])
    assert.deepEqual(prepStages.map((s) => s.title.toUpperCase()), ['ICE', 'MILK', 'ESPRESSO', 'FINISH'])
    assert.equal(prepStages.reduce((sum, s) => sum + s.count, 0), prepFrameCount)
  })

  it('accounts for all 1190 supplied frames: played or recorded as exact repeats', () => {
    assert.equal(prepManifest.untrimmedTotal, 1190)
    for (const { frames, repeats, sourceCount } of sequences) {
      assert.equal(sourceCount, 238)
      assert.deepEqual([...new Set([...frames, ...repeats])].sort((a, b) => a - b), Array.from({ length: sourceCount }, (_, i) => i + 1))
      assert.ok(frames.every((f, i) => i === 0 || f > frames[i - 1]))
    }
  })

  it('has cumulative offsets that join into one timeline', () => {
    let offset = 0
    for (const sequence of sequences) {
      assert.equal(sequence.offset, offset)
      assert.equal(sequence.count, sequence.frames.length)
      offset += sequence.count
    }
    assert.equal(prepFrameCount, offset)
  })

  it('has exactly the frames that play on disk, 1440 x 810, and the glass assets', () => {
    for (const sequence of sequences) {
      const folder = `${publicDir}/sequences/${sequence.folder}`
      const names = readdirSync(folder).sort()
      // The repeated frames are skipped by the manifest and are no longer kept on disk.
      assert.deepEqual(names, sequence.frames.map((frame) => `${String(frame).padStart(4, '0')}.webp`))
      assert.deepEqual(webpSize(`${folder}/${names[0]}`), [1440, 810])
      assert.deepEqual(webpSize(`${folder}/${names.at(-1)}`), [1440, 810])
    }
    for (const name of ['glass.webp', 'cream-ripple.webp', 'cream-wipe.svg', 'contact-shadow.svg']) {
      assert.ok(readdirSync(publicDir).includes(name), name)
    }
  })
})

describe('scroll to frame', () => {
  it('maps the ends of the scroll to the first and last frame, and clamps', () => {
    assert.equal(prepIndex(0), 0)
    assert.equal(prepIndex(1), prepFrameCount - 1)
    assert.equal(prepIndex(-3), 0)
    assert.equal(prepIndex(9), prepFrameCount - 1)
    assert.equal(prepIndex(Number.NaN), 0)
  })

  it('never steps backwards and reaches every frame', () => {
    const seen = new Set()
    let last = -1
    for (let i = 0; i <= 20000; i += 1) {
      const index = prepIndex(i / 20000)
      assert.ok(index >= last)
      last = index
      seen.add(index)
    }
    assert.equal(seen.size, prepFrameCount)
  })

  it('crosses each of the four joins from the last frame of one folder to the first of the next', () => {
    for (let i = 1; i < sequences.length; i += 1) {
      const join = sequences[i].offset
      assert.match(prepFrameUrl(join - 1), new RegExp(`${sequences[i - 1].folder}/\\d{4}\\.webp$`))
      assert.match(prepFrameUrl(join), new RegExp(`${sequences[i].folder}/0001\\.webp$`))
    }
    // Frame 238 repeats 237 byte for byte, so the last picture played is the supplied last frame.
    assert.equal(prepFrame(prepFrameCount - 1).frame, 237)
    assert.ok(sequences.at(-1).repeats.includes(238))
    assert.equal(prepFrame(prepFrameCount - 1).id, 'foam')
  })

  it('asks for the current frame first and reaches across the next join both ways', () => {
    const join = sequences[2].offset
    const forward = prepWanted(join - 15, 1, 1)
    assert.equal(forward[0], join - 15)
    assert.ok(forward.includes(join + 1))
    const back = prepWanted(join + 15, -1, 1)
    assert.equal(back[0], join + 15)
    assert.ok(back.includes(join - 2))
    for (const speed of [1, 6, 50]) {
      const list = prepWanted(prepFrameCount - 2, 1, speed)
      assert.ok(list.every((i) => i >= 0 && i < prepFrameCount))
      assert.ok(list.length <= 32)
    }
  })
})

describe('framing', () => {
  it('covers any screen without stretching or leaving a gap', () => {
    for (const [w, h] of [[1440, 900], [1912, 940], [3440, 1440], [390, 780], [768, 960], [844, 320]]) {
      for (const index of [0, sequences[3].offset + 60, sequences[3].offset + 100, prepFrameCount - 1]) {
        const box = prepBox(w, h, index)
        assert.ok(box.x <= 0.001 && box.y <= 0.001)
        assert.ok(box.x + box.width >= w - 0.001 && box.y + box.height >= h - 0.001)
        assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.001)
      }
    }
  })

  it('keeps the glass on screen at every position, including the narrow ones', () => {
    for (const [w, h] of [[1440, 900], [3440, 1440], [390, 780], [768, 960]]) {
      for (let index = 0; index < prepFrameCount; index += 24) {
        const box = prepBox(w, h, index)
        const x = box.x + glassAt(index) * box.width
        assert.ok(x > 0 && x < w, `${w}x${h} glass off to the side at ${index}`)
      }
      const glass = sourceGlass(prepBox(w, h, prepFrameCount - 1))
      assert.ok(glass.left >= 0 && glass.left + glass.width <= w + 0.5 && glass.top >= 0 && glass.top + glass.height <= h + 0.5, `${w}x${h} last frame glass cut`)
    }
  })

  it('measures the source glass through the same cover scale as the picture', () => {
    const box = prepBox(1440, 810, prepFrameCount - 1)
    const glass = sourceGlass(box)
    assert.ok(Math.abs(glass.left - 598) < 1 && Math.abs(glass.top - 356) < 1 && Math.abs(glass.width - 240) < 1 && Math.abs(glass.height - 424) < 1)
    const wider = sourceGlass(prepBox(1920, 810, prepFrameCount - 1))
    assert.ok(Math.abs(wider.width / wider.height - glass.width / glass.height) < 1e-9)
  })
})

describe('the glass moves into the next section', () => {
  const from = { left: 598, top: 356, width: 240, height: 424 }
  const to = { left: 700, top: 150, width: 300, height: 540 }
  const style = { tilt: prepSettings.scroll.wide.tilt, bow: 40 }

  it('holds the film while the words go, keeps the glass in place until the cream covers the filmed one, then moves it', () => {
    assert.equal(handoffState(0).rise, 0)
    assert.equal(handoffState(0.12).words, 0)
    assert.equal(handoffState(0.5).words, 0)
    for (let i = 0; i <= 1000; i += 1) {
      const state = handoffState(i / 1000)
      if (state.rise < 1) assert.equal(state.travel, 0, 'glass lifted before the cream covers the filmed one')
      if (state.rise > 0) assert.equal(state.reveal, 1, 'carried glass not fully in place before the cream rises')
    }
    assert.equal(handoffState(0.32).rise, 1)
  })

  it('only ever advances, and ends with everything revealed', () => {
    let previous = handoffState(0)
    for (let i = 1; i <= 1000; i += 1) {
      const state = handoffState(i / 1000)
      for (const key of ['rise', 'reveal', 'travel', 'ripple', 'shadow', 'copy']) assert.ok(state[key] >= previous[key] - 1e-12, key)
      assert.ok(state.words <= previous.words + 1e-12)
      previous = state
    }
    assert.deepEqual([previous.travel, previous.ripple, previous.shadow, previous.copy], [1, 1, 1, 1])
  })

  it('starts exactly on the filmed glass and ends exactly at its place, upright', () => {
    const start = glassPose(from, to, 0, style)
    assert.deepEqual([start.centre, start.base, start.width, start.height, start.tilt], [from.left + from.width / 2, from.top + from.height, from.width, from.height, 0])
    const end = glassPose(from, to, 1, style)
    assert.ok(Math.abs(end.centre - (to.left + to.width / 2)) < 1e-9 && Math.abs(end.base - (to.top + to.height)) < 1e-9)
    assert.ok(Math.abs(end.tilt) < 1e-9 && end.width === to.width && end.height === to.height)
  })

  it('tilts at most 3 degrees, never spins, and makes no sudden jump', () => {
    let previous = glassPose(from, to, 0, style)
    for (let i = 1; i <= 500; i += 1) {
      const pose = glassPose(from, to, i / 500, style)
      assert.ok(Math.abs(pose.tilt) <= 3)
      assert.ok(Math.abs(pose.centre - previous.centre) < 3 && Math.abs(pose.base - previous.base) < 3 && Math.abs(pose.width - previous.width) < 1)
      previous = pose
    }
    for (const mobile of [prepSettings.scroll.wide, prepSettings.scroll.narrow]) assert.ok(mobile.tilt <= 3)
  })

  it('has the cream edge above the filmed glass once it has risen, and below the screen before', () => {
    const rest = { rise: 0, drift: 0 }
    assert.equal(wipeTop(rest, 900, 1200, 400), 900)
    const covering = wipeTop({ rise: 1, drift: 0 }, 900, 1200, 400)
    assert.ok(covering < 400 - prepSettings.wipeDip * 1200, 'edge reaches the top of the glass')
    assert.ok(covering + 1200 > 900, 'cream reaches the bottom of the screen')
  })
})
