import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  dismissWelcomeNotice,
  WELCOME_NOTICE_PROBE_EXPRESSION,
  welcomeNoticeAcknowledged,
} from '../../probes/shared/page-welcome.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const PROBES = ['probes/browser/page-smoke.ts', 'probes/browser/page-inspect.ts', 'probes/browser/v2-page-e2e.ts', 'probes/browser/ledger-quick-refresh.ts']
const noPause = async () => {}

test('welcomeNoticeAcknowledged reads the durable welcomeNoticeVersion from the profile patch', () => {
  const home = mkdtempSync(join(tmpdir(), 'deals-welcome-'))
  try {
    assert.equal(welcomeNoticeAcknowledged(home, 'p'), false)
    mkdirSync(join(home, 'profiles', 'p'), { recursive: true })
    writeFileSync(join(home, 'profiles', 'p', 'cordis.patch.yml'), '- id: x\n  config:\n    welcomeNoticeVersion: 2026-09-28.1\n', 'utf8')
    assert.equal(welcomeNoticeAcknowledged(home, 'p'), true)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('dismissWelcomeNotice waits through a delayed notice and only returns after the acknowledgement lands', async () => {
  let ack = false
  const states = [
    { present: false, clicked: false },
    { present: true, clicked: true },
    { present: false, clicked: false },
    { present: false, clicked: false },
  ]
  let calls = 0
  await dismissWelcomeNotice(async () => {
    const state = states[Math.min(calls, states.length - 1)]
    calls += 1
    if (calls === 4) ack = true
    return state
  }, { acknowledged: () => ack, timeoutMs: 500, pause: noPause })
  assert.equal(calls, 4, 'the helper must keep polling until the acknowledgement is durable')
})

test('dismissWelcomeNotice fails loud when a fresh profile never shows or acknowledges the notice', async () => {
  let calls = 0
  await assert.rejects(
    () => dismissWelcomeNotice(async () => { calls += 1; return { present: false, clicked: false } }, {
      acknowledged: () => false,
      timeoutMs: 20,
      pause: noPause,
    }),
    /Welcome notice did not settle/,
  )
  assert.ok(calls > 1, 'the old early return on first absence must be gone')
})

test('dismissWelcomeNotice accepts prolonged absence for a live URL without a profile ack, but still clicks a notice that appears', async () => {
  let calls = 0
  await dismissWelcomeNotice(async () => {
    calls += 1
    return { present: false, clicked: false }
  }, { liveAbsentGraceMs: 0, timeoutMs: 500, pause: noPause })
  assert.equal(calls, 1)

  const sequence = [{ present: true, clicked: true }, { present: false, clicked: false }]
  let index = 0
  await dismissWelcomeNotice(async () => sequence[Math.min(index++, sequence.length - 1)], {
    liveAbsentGraceMs: 5000,
    timeoutMs: 500,
    pause: noPause,
  })
  assert.equal(index, 2)
})

test('the in-page expression recognizes both locale titles and all four probes call the shared helper', () => {
  assert.match(WELCOME_NOTICE_PROBE_EXPRESSION, /Preview Notice/)
  assert.match(WELCOME_NOTICE_PROBE_EXPRESSION, /预览版说明/)
  for (const probe of PROBES) {
    const source = readFileSync(join(ROOT, probe), 'utf8')
    assert.match(source, /dismissWelcomeNotice/, `${probe} must use the shared welcome-notice helper`)
    assert.doesNotMatch(source, /\.includes\('Preview Notice'\)/, `${probe} still has the old English-only check`)
  }
})
