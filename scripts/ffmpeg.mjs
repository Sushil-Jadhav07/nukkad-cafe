// Finds FFmpeg for the media scripts.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

// A winget install may not be on PATH until the next sign-in, so its folder is searched too.
export function findFfmpeg() {
  const file = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  const packages = join(homedir(), 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages')
  const winget = existsSync(packages)
    ? readdirSync(packages)
        .filter((name) => name.startsWith('Gyan.FFmpeg'))
        .flatMap((name) => readdirSync(join(packages, name)).map((build) => join(packages, name, build, 'bin')))
    : []
  const folders = [process.env.FFMPEG_DIR, ...winget].filter(Boolean)
  for (const candidate of [...folders.map((folder) => join(folder, file)), 'ffmpeg']) {
    if (spawnSync(candidate, ['-version']).status === 0) return candidate
  }
  console.error('FFmpeg was not found. Install it (Windows: winget install Gyan.FFmpeg) or set FFMPEG_DIR.')
  return process.exit(1)
}
