import manifest from '../data/hero-frames.json' with { type: 'json' }
import settings from '../data/hero.json' with { type: 'json' }
import { asset } from './catalog.js'
import { clamp01, smooth } from './stages.js'

// Pure maths for the filmed opening: scroll progress to frame, loading order and framing.

export { manifest as heroManifest, settings as heroSettings }

const { sequences } = manifest
export const heroSequences = sequences
export const heroFrameCount = manifest.total

const inRange = (index) => index >= 0 && index < heroFrameCount

/** Direct mapping: the same scroll position always shows the same frame. */
export const heroIndex = (progress) => Math.round(clamp01(Number(progress) || 0) * (heroFrameCount - 1))

/** Which sequence a position in the joined film belongs to, and its source frame number. */
export function heroFrame(index) {
  const at = Math.min(heroFrameCount - 1, Math.max(0, index))
  const sequence = sequences.findLast((entry) => at >= entry.offset)
  return { id: sequence.id, name: sequence.name, local: at - sequence.offset, frame: sequence.frames[at - sequence.offset] }
}

export function heroUrl(index, variant) {
  const { id, frame } = heroFrame(index)
  return asset(`hero/${id}/${variant}/ezgif-frame-${String(frame).padStart(3, '0')}.webp`)
}

/**
 * What to have decoded, most urgent first. `speed` is how many frames the visitor moves per
 * screen refresh: when it is high, look further ahead and skip the frames they will skip.
 */
export function heroWanted(index, direction = 1, speed = 1) {
  const step = direction < 0 ? -1 : 1
  const stride = Math.min(16, Math.max(1, Math.round(speed)))
  const list = [index]
  for (let i = 1; i <= 12; i += 1) list.push(index + step * i * stride)
  // Filling in the gaps and keeping a few behind is only worth decoding at a gentle pace.
  if (stride <= 2) {
    for (let i = 1; i <= 3; i += 1) list.push(index - step * i)
    for (let i = 1; i <= 12; i += 1) list.push(index + step * i)
  }
  // The first frames past the next join, which live in another folder.
  const join =
    step > 0
      ? sequences.find((entry) => entry.offset > index)?.offset
      : sequences.find((entry) => index >= entry.offset && index < entry.offset + entry.count)?.offset - 1
  if (join !== undefined && Math.abs(join - index) <= 40) {
    for (let i = 0; i < 6; i += 1) list.push(join + step * i)
  }
  return [...new Set(list)].filter(inRange)
}

const keys = settings.focus.map((key) => {
  const sequence = sequences.find((entry) => entry.id === key.id)
  // The key may name a frame that was trimmed; take the next one that plays.
  const local = sequence.frames.findIndex((frame) => frame >= key.frame)
  return { at: sequence.offset + (local < 0 ? sequence.count - 1 : local), x: key.x }
})

/** Where, across the picture, a tall screen should look. Glides between the keys. */
export function focusAt(index) {
  const next = keys.findIndex((key) => key.at >= index)
  if (next === 0) return keys[0].x
  if (next < 0) return keys[keys.length - 1].x
  const a = keys[next - 1]
  const b = keys[next]
  return a.x + (b.x - a.x) * smooth((index - a.at) / (b.at - a.at))
}

export const copyOpacity = (index) => 1 - smooth((index - settings.copyFade[0]) / (settings.copyFade[1] - settings.copyFade[0]))

/**
 * Cover the view without stretching, one rule for all four sequences. Wide screens stay
 * centred, so the picture is never panned; only tall screens follow the café across it.
 */
export function heroTransform(viewWidth, viewHeight, index) {
  const { width, height } = manifest.variants.desktop
  const scale = Math.max(viewWidth / width, viewHeight / height)
  const w = width * scale
  const h = height * scale
  const focus = viewWidth / viewHeight < 1.2 ? focusAt(index) : 0.5
  return {
    x: Math.min(0, Math.max(viewWidth - w, viewWidth / 2 - focus * w)),
    // Crop mostly from the ground, so the shop sign stays in frame on very wide screens.
    y: (viewHeight - h) * settings.cropTop,
    width: w,
    height: h,
  }
}
