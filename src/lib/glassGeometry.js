// Glass-local coordinates = pixels of assets/preparation/empty-glass.webp (1024 x 1536),
// calibrated against its alpha channel.

export const GLASS = {
  imageWidth: 1024,
  imageHeight: 1536,
  centerX: 511,
  rimY: 146, // centre of the inner rim ellipse
  floorY: 1260, // centre of the inner floor ellipse
  topY: 70, // outer silhouette
  baseY: 1472, // where the glass meets the counter
}

// Inner half-width of the glass at given heights.
const PROFILE = [
  [146, 323],
  [400, 311],
  [700, 294],
  [1000, 283],
  [1150, 277],
  [1205, 268],
  [1240, 252],
  [1260, 232],
]

export function halfWidthAt(y) {
  if (y <= PROFILE[0][0]) return PROFILE[0][1]
  for (let i = 1; i < PROFILE.length; i += 1) {
    const [y1, w1] = PROFILE[i]
    if (y <= y1) {
      const [y0, w0] = PROFILE[i - 1]
      return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0)
    }
  }
  return PROFILE[PROFILE.length - 1][1]
}

/** Vertical radius of the cross-section ellipse: the camera looks slightly down. */
export function ellipseRyAt(y) {
  const t = (y - GLASS.rimY) / (GLASS.floorY - GLASS.rimY)
  return halfWidthAt(y) * (0.17 + 0.08 * Math.min(1, Math.max(0, t)))
}

// Cumulative volume from the floor upwards, so a volume fraction maps to a true height.
const SAMPLES = 120
const TABLE = (() => {
  const table = [{ y: GLASS.floorY, volume: 0 }]
  const step = (GLASS.floorY - GLASS.rimY) / SAMPLES
  let volume = 0
  for (let i = 1; i <= SAMPLES; i += 1) {
    const y = GLASS.floorY - i * step
    volume += halfWidthAt(y + step / 2) ** 2 * step
    table.push({ y, volume })
  }
  return table.map((row) => ({ y: row.y, fraction: row.volume / volume }))
})()

export function surfaceYForFraction(fraction) {
  const f = Math.min(1, Math.max(0, fraction))
  for (let i = 1; i < TABLE.length; i += 1) {
    const high = TABLE[i]
    if (f <= high.fraction) {
      const low = TABLE[i - 1]
      const t = (f - low.fraction) / (high.fraction - low.fraction || 1)
      return low.y + (high.y - low.y) * t
    }
  }
  return GLASS.rimY
}

/** SVG path of a body of liquid (or foam) between two heights inside the glass. */
export function liquidPath(surfaceY, bottomY = GLASS.floorY) {
  const cx = GLASS.centerX
  const bottom = Math.min(bottomY, GLASS.floorY)
  const top = Math.min(surfaceY, bottom)
  const steps = 14
  const point = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1)
  const left = []
  const right = []
  for (let i = 0; i <= steps; i += 1) {
    const y = top + ((bottom - top) * i) / steps
    left.push(point(cx - halfWidthAt(y), y))
    right.unshift(point(cx + halfWidthAt(y), y))
  }
  const arc = (y, endX) =>
    'A ' + halfWidthAt(y).toFixed(1) + ' ' + ellipseRyAt(y).toFixed(1) + ' 0 0 0 ' + point(endX, y)
  return [
    'M ' + left[0],
    ...left.slice(1).map((entry) => 'L ' + entry),
    arc(bottom, cx + halfWidthAt(bottom)),
    ...right.slice(1).map((entry) => 'L ' + entry),
    arc(top, cx - halfWidthAt(top)),
    'Z',
  ].join(' ')
}
