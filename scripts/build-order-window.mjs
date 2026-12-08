// Copies the Order Window kit ("NUKKAD Order Window") into the site and measures the cups.
// Run: npm run window:assets   (needs FFmpeg; WINDOW_KIT_DIR overrides where the kit is)
//
// Only the WebP files the manifest names are shipped (the kit's PNG originals and its preview page are not).
// Each cup picture has transparent padding, so the visible box (alpha 40+) of every cup is measured and written
// to src/data/order-window.json; the page uses it to stand the visible base on the sill and to size the visible
// cup, not its padding.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFfmpeg } from './ffmpeg.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const kit = process.env.WINDOW_KIT_DIR ?? join(root, '..', 'NUKKAD-Order-Window-Complete-x', 'NUKKAD-Order-Window-Kit')
const outDir = join(root, 'public', 'nukkad', 'assets', 'nukkad-order-window')
const ALPHA = 40 // out of 255: a pixel this solid belongs to the picture

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
if (!existsSync(join(kit, 'manifest.json'))) fail(`Kit not found at ${kit}`)
const manifest = JSON.parse(readFileSync(join(kit, 'manifest.json'), 'utf8'))
const ffmpeg = findFfmpeg()

function read(file) {
  const info = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' })
  const found = info.stderr.match(/, (\d{2,5})x(\d{2,5})/)
  if (!found) fail(`Cannot read the size of ${file}`)
  const [width, height] = [Number(found[1]), Number(found[2])]
  const probe = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 29 })
  if (probe.status !== 0) fail(`FFmpeg could not read ${file}\n${probe.stderr}`)
  return { width, height, data: probe.stdout }
}

function visibleBox(file) {
  const { width, height, data } = read(file)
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
const place = (relative) => {
  const target = join(outDir, relative.replace(/^assets\//, ''))
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(join(kit, relative), target)
}

const cups = {}
for (const product of manifest.products) {
  place(product.cup)
  const box = visibleBox(join(kit, product.cup))
  cups[product.id] = { file: product.cup.replace(/^assets\//, ''), ratio: product.height, ...box }
  console.log(`cup ${product.id.padEnd(14)} ${box.width}x${box.height}  visible ${box.right - box.left}x${box.bottom - box.top}`)
}
place(manifest.master)
place(manifest.shutter)
const master = read(join(kit, manifest.master))
const shutter = visibleBox(join(kit, manifest.shutter))

const data = {
  master: { file: manifest.master.replace(/^assets\//, ''), width: master.width, height: master.height },
  shutter: { file: manifest.shutter.replace(/^assets\//, ''), ...shutter },
  aperture: manifest.aperture,
  cups,
}
writeFileSync(join(root, 'src', 'data', 'order-window.json'), `${JSON.stringify(data, null, 2)}\n`)
console.log(`Wrote ${outDir} and src/data/order-window.json`)
