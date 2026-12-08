// Copies the paper-cup moods artwork (kit "NUKKAD Moods PNG Ready") into the site and
// measures what the layout needs to know about it.
// Run: npm run cup:assets   (needs FFmpeg; CUP_KIT_DIR overrides where the kit is)
//
// Per coffee the kit has separate layers: background.png (2560x1440), circle.png (1200x1200,
// transparent corners), a transparent ingredients.webp, and one of six cups. They stay separate
// files so each can move on its own. Only the files the manifest names are copied (the kit's SVG
// backups and PNG originals are not shipped), at the same path with the leading assets/ removed.
// Measured here and written to src/data/paper-cup-bounds.json:
//  - each cup's visible box (alpha 40+), so the visible cup, not its transparent padding, stands
//    on the floor;
//  - which canvas edges each ingredients picture touches, so the page can soften an end that the
//    artwork itself cut off.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg } from './ffmpeg.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const kit = process.env.CUP_KIT_DIR ?? join(root, '..', 'NUKKAD-Moods-PNG-Ready-x', 'NUKKAD-Moods-PNG-Ready')
const outDir = join(root, 'public', 'nukkad', 'assets', 'nukkad-moods')
const ALPHA = 40 // out of 255: a pixel this solid belongs to the picture
const EDGE = 3 // pixels from the canvas edge that count as touching it

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
if (!existsSync(join(kit, 'manifest.json'))) fail(`Kit not found at ${kit}`)

const manifest = JSON.parse(readFileSync(join(kit, 'manifest.json'), 'utf8'))
const ffmpeg = findFfmpeg()

function pixels(file) {
  const probe = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 29 })
  if (probe.status !== 0) fail(`FFmpeg could not read ${file}\n${probe.stderr}`)
  return probe.stdout
}
function size(file) {
  const info = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' })
  const found = info.stderr.match(/, (\d{2,5})x(\d{2,5})/)
  if (!found) fail(`Cannot read the size of ${file}`)
  return [Number(found[1]), Number(found[2])]
}

function visibleBox(file) {
  const [width, height] = size(file)
  const data = pixels(file)
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] < ALPHA) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  return { width, height, left, top, right: right + 1, bottom: bottom + 1 }
}

rmSync(outDir, { recursive: true, force: true })
// The old layered-moods folder (earlier kit) is replaced by this one.
rmSync(join(root, 'public', 'nukkad', 'assets', 'nukkad-layered-moods'), { recursive: true, force: true })

const bounds = { cups: {}, ingredients: {}, discs: {} }
const place = (relative) => {
  const target = join(outDir, relative.replace(/^assets\//, ''))
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(join(kit, relative), target)
}
for (const [id, entry] of Object.entries(manifest)) {
  const cupKey = basename(entry.cup, '.webp')
  for (const key of ['cup', 'background', 'circle', 'ingredients']) place(entry[key])
  if (!bounds.cups[cupKey]) {
    bounds.cups[cupKey] = visibleBox(join(kit, entry.cup))
    const b = bounds.cups[cupKey]
    console.log(`cup ${cupKey.padEnd(13)} ${b.width}x${b.height}  visible ${b.right - b.left}x${b.bottom - b.top}`)
  }
  const box = visibleBox(join(kit, entry.ingredients))
  bounds.ingredients[id] = {
    width: box.width,
    height: box.height,
    touches: {
      left: box.left < EDGE,
      right: box.width - box.right < EDGE,
      top: box.top < EDGE,
      bottom: box.height - box.bottom < EDGE,
    },
  }
  // The luminous circle is drawn in CSS; its colour is the flat colour the kit's circle.png is made of
  // (read below the highlight, at the lower middle of the disc).
  const disc = pixels(join(kit, entry.circle))
  const [dw] = size(join(kit, entry.circle))
  const at = (Math.round(dw * 0.75) * dw + Math.round(dw / 2)) * 4
  bounds.discs[id] = `#${[0, 1, 2].map((i) => disc[at + i].toString(16).padStart(2, '0')).join('')}`
  console.log(`layers ${id.padEnd(14)} touches ${Object.entries(bounds.ingredients[id].touches).filter(([, v]) => v).map(([k]) => k).join(', ') || 'no edge'}`)
}

copyFileSync(join(kit, 'manifest.json'), join(root, 'src', 'data', 'paper-cup-layers.json'))
writeFileSync(join(root, 'src', 'data', 'paper-cup-bounds.json'), `${JSON.stringify(bounds, null, 2)}\n`)
console.log(`Wrote ${outDir}, src/data/paper-cup-layers.json and src/data/paper-cup-bounds.json`)
