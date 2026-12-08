// Screen placement over photographic plates. All anchors are normalized image coordinates.

export const PLATE = { width: 1672, height: 941 }

/** The same maths as `object-fit: cover`, with a focal point the crop tries to centre. */
export function coverBox(width, height, focusX = 0.5, focusY = 0.5, image = PLATE) {
  const scale = Math.max(width / image.width, height / image.height)
  const w = image.width * scale
  const h = image.height * scale
  const place = (view, size, focus) => Math.min(0, Math.max(view - size, view / 2 - focus * size))
  return { x: place(width, w, focusX), y: place(height, h, focusY), width: w, height: h, scale }
}

export const pointOnPlate = (box, nx, ny) => ({ x: box.x + nx * box.width, y: box.y + ny * box.height })

/** Where the preparation glass stands, for every recipe and both live renderers. */
export function counterLayout(width, height) {
  const stacked = width < 900
  // The bar mat sits at x 0.715 of the plate.
  const box = coverBox(width, height, stacked ? 0.715 : 0.5, 0.5)
  const mat = pointOnPlate(box, stacked ? 0.715 : 0.73, 0.82)
  const glassHeight = stacked
    ? Math.min(height * 0.56, width * 0.92)
    : Math.min(box.height * 0.47, height * 0.5)
  const baseY = stacked ? Math.min(mat.y, height * 0.86) : Math.min(mat.y, height - 150)
  return { box, baseX: mat.x, baseY, glassHeight }
}

/** The podium on the handoff plate, and the space the receipt may use. */
export function handoffLayout(width, height) {
  const stacked = width < 900
  const box = coverBox(width, height, stacked ? 0.233 : width / height < 1.55 ? 0.48 : 0.5, 0.75)
  const podium = pointOnPlate(box, 0.233, 0.838)
  const cupHeight = Math.min(box.height * 0.5, height * 0.56)
  return { box, baseX: podium.x, baseY: podium.y, cupHeight, stacked }
}
