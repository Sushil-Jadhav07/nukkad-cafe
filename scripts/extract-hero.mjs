// Builds the opening film from the four frame archives and writes its manifest.
// Run: npm run hero:frames   (needs FFmpeg; HERO_ZIP_DIR and FFMPEG_DIR override where to look)
//
// 1. Extracts each archive into its own folder under source-media/hero/ (never edited after).
// 2. Checks that every folder has frames 001 to 238, all 1920 x 1080.
// 3. Leaves out exact duplicate frames and the tail trims listed below.
// 4. Writes WebP frames in two sizes to public/nukkad/hero/ and src/data/hero-frames.json.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'
import { findFfmpeg } from './ffmpeg.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const zipDir = process.env.HERO_ZIP_DIR ?? join(root, '..')
const sourceDir = join(root, 'source-media', 'hero')
const outDir = join(root, 'public', 'nukkad', 'hero')
const manifestFile = join(root, 'src', 'data', 'hero-frames.json')

const SOURCE = { width: 1920, height: 1080, frames: 238 }
const VARIANTS = { desktop: { width: 1440, height: 810 }, mobile: { width: 960, height: 540 } }
const QUALITY = 82

// Playback order. `last` is the last source frame played; `why` records the reason for a trim.
const POP = 'frame 237 jumps away from the shot, and 236 meets the next clip better'
const SEQUENCES = [
  { id: '01-coastline', name: 'The coast', prefix: 'Camera_move_over_Mumbai_coastline', last: 236, why: POP },
  { id: '02-street', name: 'The street', prefix: 'Camera_descending_street_view', last: 236, why: POP },
  {
    id: '03-entrance',
    name: 'The door',
    prefix: 'Camera_approaching_caf',
    last: 197,
    why: 'frames 198 to 236 hold almost still at the open door before 237 jumps; 197 meets the interior best',
  },
  { id: '04-interior', name: 'Inside', prefix: 'Generating_caf', last: 238, why: '' },
]

const fail = (message) => {
  console.error(message)
  process.exit(1)
}
const frameName = (frame, extension) => `ezgif-frame-${String(frame).padStart(3, '0')}.${extension}`

function findArchive({ prefix }) {
  const matches = readdirSync(zipDir).filter((name) => name.startsWith(prefix) && /ezgif-split.*\.zip$/i.test(name))
  if (matches.length !== 1) fail(`Expected one archive starting "${prefix}" in ${zipDir}, found: ${matches.join(', ') || 'none'}`)
  return matches[0]
}

/** The files inside a zip, read from its central directory. */
function zipEntries(file) {
  const zip = readFileSync(file)
  let end = zip.length - 22
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1
  if (end < 0) fail(`${file} is not a zip file`)
  let at = zip.readUInt32LE(end + 16)
  return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
    const method = zip.readUInt16LE(at + 10)
    const size = zip.readUInt32LE(at + 20)
    const nameLength = zip.readUInt16LE(at + 28)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32)
    const read = () => {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const data = zip.subarray(start, start + size)
      if (method === 0) return data
      if (method === 8) return inflateRawSync(data)
      return fail(`${name}: unsupported zip compression ${method}`)
    }
    return { name, read }
  })
}

function jpegSize(data) {
  for (let at = 2; at < data.length && data[at] === 0xff; at += 2 + data.readUInt16BE(at + 2)) {
    const marker = data[at + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)]
    }
  }
  return [0, 0]
}

/** Extracts one archive and returns the frame numbers that repeat the frame before them. */
function extract(sequence, archive) {
  const folder = join(sourceDir, sequence.id)
  mkdirSync(folder, { recursive: true })
  // Anything that is not a numbered frame (archive metadata and so on) is ignored.
  const entries = zipEntries(join(zipDir, archive)).filter(
    (entry) => !entry.name.startsWith('__MACOSX') && /^ezgif-frame-\d{3}\.jpg$/.test(basename(entry.name)),
  )
  const numbers = entries.map((entry) => Number(basename(entry.name).match(/\d{3}/)[0])).sort((a, b) => a - b)
  if (numbers.length !== SOURCE.frames || numbers.some((n, i) => n !== i + 1)) {
    fail(`${archive}: expected frames 001 to ${SOURCE.frames}, found ${numbers.length}`)
  }
  const byName = new Map(entries.map((entry) => [basename(entry.name), entry]))
  const duplicates = []
  let previous = ''
  for (let frame = 1; frame <= SOURCE.frames; frame += 1) {
    const data = byName.get(frameName(frame, 'jpg')).read()
    const [width, height] = jpegSize(data)
    if (width !== SOURCE.width || height !== SOURCE.height) fail(`${archive} frame ${frame} is ${width} x ${height}`)
    const target = join(folder, frameName(frame, 'jpg'))
    if (!existsSync(target)) writeFileSync(target, data)
    else if (!readFileSync(target).equals(data)) fail(`${target} differs from the archive; move it away first`)
    const hash = createHash('sha1').update(data).digest('hex')
    if (hash === previous) duplicates.push(frame)
    previous = hash
  }
  return duplicates
}

const ffmpeg = findFfmpeg()
// Find all four archives before writing anything.
const archives = SEQUENCES.map(findArchive)
const prepared = SEQUENCES.map((sequence, i) => ({ ...sequence, archive: archives[i], duplicates: extract(sequence, archives[i]) }))

// Everything in this folder is generated by this script.
rmSync(outDir, { recursive: true, force: true })

let offset = 0
const sequences = prepared.map(({ id, name, archive, last, why, duplicates }) => {
  const skipped = new Set(duplicates)
  const frames = Array.from({ length: last }, (_, i) => i + 1).filter((frame) => !skipped.has(frame))
  const keep = new Set(frames)
  const bytes = {}
  for (const [variant, size] of Object.entries(VARIANTS)) {
    const folder = join(outDir, id, variant)
    mkdirSync(folder, { recursive: true })
    const result = spawnSync(
      ffmpeg,
      [
        '-v', 'error', '-start_number', '1', '-i', join(sourceDir, id, 'ezgif-frame-%03d.jpg'),
        '-frames:v', String(last), '-fps_mode', 'passthrough',
        '-vf', `scale=${size.width}:${size.height}:flags=lanczos`,
        '-c:v', 'libwebp', '-quality', String(QUALITY), '-compression_level', '5',
        '-f', 'image2', '-start_number', '1', join(folder, 'ezgif-frame-%03d.webp'),
      ],
      { encoding: 'utf8' },
    )
    if (result.status !== 0) fail(`FFmpeg failed on ${id}\n${result.stderr}`)
    for (let frame = 1; frame <= last; frame += 1) {
      if (!keep.has(frame)) rmSync(join(folder, frameName(frame, 'webp')))
    }
    const written = readdirSync(folder)
    if (written.length !== frames.length) fail(`${id}/${variant}: ${written.length} files, expected ${frames.length}`)
    bytes[variant] = written.reduce((sum, file) => sum + statSync(join(folder, file)).size, 0)
    console.log(`${id}/${variant}: ${written.length} frames, ${(bytes[variant] / 1e6).toFixed(1)} MB`)
  }
  const sequence = {
    id,
    name,
    archive,
    path: `hero/${id}`,
    width: SOURCE.width,
    height: SOURCE.height,
    sourceCount: SOURCE.frames,
    offset,
    count: frames.length,
    trimmed: {
      exactDuplicates: duplicates,
      tail: last < SOURCE.frames ? { from: last + 1, to: SOURCE.frames, reason: why } : null,
    },
    frames,
    bytes,
  }
  offset += frames.length
  return sequence
})

const manifest = {
  note: 'Written by scripts/extract-hero.mjs. Do not edit.',
  file: 'ezgif-frame-NNN.webp',
  quality: QUALITY,
  variants: VARIANTS,
  untrimmedTotal: SOURCE.frames * SEQUENCES.length,
  total: offset,
  sequences,
}
// Keep the long number lists on one line each.
const text = JSON.stringify(manifest, null, 2).replace(/\[[\d,\s]+\]/g, (list) => list.replace(/\s+/g, ''))
writeFileSync(manifestFile, `${text}\n`)
console.log(`${offset} of ${manifest.untrimmedTotal} frames play. Wrote ${manifestFile}`)
