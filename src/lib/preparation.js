import manifest from '../data/preparation-frames.json' with { type: 'json' }
import settings from '../data/preparation.json' with { type: 'json' }
import { clamp01, smooth } from './stages.js'

// Pure maths for the filmed preparation and the glass's move into the Cream Ripple section.

export { manifest as prepManifest, settings as prepSettings }

const { sequences } = manifest
export const prepFrameCount = manifest.total

export const prepAsset = (path) => `/nukkad-preparation/${path}`

const lerp = (a, b, k) => a + (b - a) * k
/** 0 before `from`, 1 after `to`, eased between. */
const ramp = (value, from, to) => smooth((value - from) / (to - from))

/* ---------- Scroll to frame ---------- */

export const prepIndex = (progress) => Math.round(clamp01(Number(progress) || 0) * (prepFrameCount - 1))

export function prepFrame(index) {
  const at = Math.min(prepFrameCount - 1, Math.max(0, index))
  const sequence = sequences.findLast((entry) => at >= entry.offset)
  return { id: sequence.id, folder: sequence.folder, stage: sequence.stage, frame: sequence.frames[at - sequence.offset] }
}

export function prepFrameUrl(index) {
  const { folder, frame } = prepFrame(index)
  return prepAsset(`sequences/${folder}/${String(frame).padStart(4, '0')}.webp`)
}

const TITLES = { ice: 'Ice', milk: 'Milk', espresso: 'Espresso', finish: 'Finish' }

/** The four steps on the timeline, with the positions each covers in the joined film. */
export const prepStages = Object.entries(TITLES).map(([id, title]) => {
  const own = sequences.filter((entry) => entry.stage === id)
  const last = own[own.length - 1]
  return { id, title, from: own[0].offset, count: last.offset + last.count - own[0].offset }
})

/**
 * What to have decoded, most urgent first. `speed` is how many frames the visitor moves per
 * screen refresh: when it is high, look further ahead and skip the frames they will skip.
 */
export function prepWanted(index, direction = 1, speed = 1) {
  const step = direction < 0 ? -1 : 1
  const stride = Math.min(16, Math.max(1, Math.round(speed)))
  const list = [index]
  for (let i = 1; i <= 10; i += 1) list.push(index + step * i * stride)
  if (stride <= 2) {
    for (let i = 1; i <= 3; i += 1) list.push(index - step * i)
    for (let i = 1; i <= 10; i += 1) list.push(index + step * i)
  }
  // The first frames past the next join, which live in another folder.
  const here = sequences.findLast((entry) => index >= entry.offset)
  const join = step > 0 ? here.offset + here.count : here.offset - 1
  if (Math.abs(join - index) <= 40) {
    for (let i = 0; i < 4; i += 1) list.push(join + step * i)
  }
  return [...new Set(list)].filter((i) => i >= 0 && i < prepFrameCount)
}

/* ---------- Framing ---------- */

const keys = settings.glassX.map((key) => {
  const sequence = sequences.find((entry) => entry.id === key.id)
  const local = sequence.frames.findIndex((frame) => frame >= key.frame)
  return { at: sequence.offset + (local < 0 ? sequence.count - 1 : local), x: key.x }
})

/** Where across the picture the glass stands; it is carried from the machine while serving. */
export function glassAt(index) {
  const next = keys.findIndex((key) => key.at >= index)
  if (next === 0) return keys[0].x
  if (next < 0) return keys[keys.length - 1].x
  const a = keys[next - 1]
  const b = keys[next]
  return lerp(a.x, b.x, ramp(index, a.at, b.at))
}

/**
 * Cover the view without stretching. Wide views stay centred; narrow ones follow the glass.
 * Height is cut from the top, so the glass on the counter is never cropped.
 */
export function prepBox(viewWidth, viewHeight, index) {
  const { width, height } = manifest
  const scale = Math.max(viewWidth / width, viewHeight / height)
  const w = width * scale
  const h = height * scale
  const focus = viewWidth / w >= 0.9 ? 0.5 : glassAt(index)
  const spare = h - viewHeight
  return {
    x: Math.min(0, Math.max(viewWidth - w, viewWidth / 2 - focus * w)),
    y: -Math.max(0, spare - h * settings.bottomTrim),
    width: w,
    height: h,
  }
}

/** The finished glass of the last frame, in the same coordinates as `prepBox`. */
export function sourceGlass(box) {
  const { x, y, width, height } = settings.sourceGlass
  return { left: box.x + x * box.width, top: box.y + y * box.height, width: width * box.width, height: height * box.height }
}

/* ---------- The move into the next section ---------- */

/** The first moments of the handoff, from its local progress 0..1: the words go and the carried glass takes over. */
export function handoffState(t) {
  return { words: 1 - ramp(t, 0, 0.12), reveal: ramp(t, 0, 0.12) }
}

/**
 * The next section slides up over the pinned film like a sheet. `top` is where its top edge is on the screen,
 * `glassTop` where the filmed glass starts, `height` the screen height. The glass leaves the film only once the sheet
 * has risen to the top of it (so the filmed glass is covered and there is never a second one), and is at rest when the
 * sheet is.
 */
export function sheetState(top, glassTop, height) {
  const enter = clamp01(1 - top / Math.max(1, height))
  const travel = glassTop > 0 ? clamp01(1 - top / glassTop) : 1
  return {
    enter,
    travel,
    ripple: ramp(enter, 0, 0.2),
    copy: ramp(enter, 0.3, 0.8),
    shadow: ramp(travel, 0.7, 1),
  }
}

/** The glass between the filmed one (`from`) and its place in the next section (`to`). */
export function glassPose(from, to, travel, { tilt, bow, lift = 0, rest = 0 }) {
  const arc = Math.sin(Math.PI * travel)
  const width = lerp(from.width, to.width, travel)
  const height = lerp(from.height, to.height, travel)
  const centre = lerp(from.left + from.width / 2, to.left + to.width / 2, travel) + arc * bow
  // Picked up on the way: it rises a little at the middle of the carry and is set down at the end.
  const base = lerp(from.top + from.height, to.top + to.height, travel) - arc * lift
  // It swings a little on the way and is set down leaning `rest` degrees.
  return { centre, base, width, height, tilt: arc * tilt + rest * travel }
}
