/**
 * Locate a local Chrome/Chromium executable for harness doctor and browser probes.
 * Lives under `tools/harness/` so `tools/` never imports from `probes/`.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export function findChromePath(): string | null {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'google-chrome',
    'chromium',
    'chromium-browser',
  ].filter(Boolean) as string[]
  for (const candidate of candidates) {
    if (candidate.includes('/') && existsSync(candidate)) return candidate
    const found = spawnSync('which', [candidate], { encoding: 'utf8' })
    if (found.status === 0 && found.stdout.trim() !== '') return found.stdout.trim()
  }
  return null
}
