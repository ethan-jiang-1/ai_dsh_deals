import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { diagnoseAccessFailure, isClientAbortedRequest, parsePageProbeOptions, redactToken } from '../../probes/shared/page-diagnostics.ts'

test('page probe options let the caller verify an already-running harness URL', () => {
  const options = parsePageProbeOptions(['--url', 'http://127.0.0.1:1234/?token=secret', '--keep'])
  assert.equal(options.url, 'http://127.0.0.1:1234/?token=secret')
  assert.equal(options.keep, true)
  assert.equal(parsePageProbeOptions(['--url=http://127.0.0.1:1234/']).url, 'http://127.0.0.1:1234/')
  assert.equal(parsePageProbeOptions([]).url, undefined)
  assert.throws(() => parsePageProbeOptions(['--url']), /--url/)
  assert.throws(() => parsePageProbeOptions(['--url', '']), /--url/)
})

test('a bare -- from pnpm does not hide the flags that follow it', () => {
  const options = parsePageProbeOptions(['--', '--url', 'http://127.0.0.1:1234/?token=x'])
  assert.equal(options.url, 'http://127.0.0.1:1234/?token=x')
})

test('page probe screenshot flags cover both the space and equals forms for a live URL', () => {
  const spaced = parsePageProbeOptions(['--url', 'http://127.0.0.1:1234/?token=secret', '--screenshot-dir', '/tmp/deals-shots'])
  assert.equal(spaced.screenshotDir, '/tmp/deals-shots')
  const equals = parsePageProbeOptions(['--url=http://127.0.0.1:1234/', '--screenshot-dir=/tmp/deals-shots'])
  assert.equal(equals.screenshotDir, '/tmp/deals-shots')
  assert.equal(parsePageProbeOptions([]).screenshotDir, undefined)
  assert.throws(() => parsePageProbeOptions(['--screenshot-dir']), /--screenshot-dir/)
  assert.throws(() => parsePageProbeOptions(['--screenshot-dir', '  ']), /--screenshot-dir/)
})

test('page probe logs never reveal the harness token', () => {
  const redacted = redactToken('open http://127.0.0.1:62579/?token=abc_def-123&x=1 failed; token=second')
  assert.equal(redacted.includes('abc_def-123'), false)
  assert.equal(redacted.includes('second'), false)
  assert.match(redacted, /token=<redacted>/)
})

test('page probe ignores its own unmount-aborted snapshot request but still reports real network failures', () => {
  assert.equal(isClientAbortedRequest('net::ERR_ABORTED', true), true)
  assert.equal(isClientAbortedRequest('net::ERR_ABORTED', false), true)
  assert.equal(isClientAbortedRequest('net::ERR_FAILED', false), false)
  assert.equal(isClientAbortedRequest('net::ERR_CONNECTION_REFUSED', undefined), false)
})

test('a bare forbidden page is the DSH host/origin fence, not a broken plugin page', () => {
  const message = diagnoseAccessFailure('\nforbidden\n')
  assert.ok(message)
  assert.match(message, /forbidden/)
  assert.match(message, /Host\/Origin/)
  assert.match(message, /same-origin bootstrap/)
  assert.match(message, /回归/)
  assert.match(message, /不是.*插件|不是.*业务插件/)
  assert.equal(diagnoseAccessFailure('0 deals are forbidden from being accepted.'), undefined)
})

test('an unauthenticated host page points back to a freshly printed start URL', () => {
  for (const pageText of [
    'Connect to this Host\nUse one of the methods below to sign in.',
    '连接到此 Host\n请用以下任意方式验证登录',
    'dsh web authentication required; reopen the URL printed by dsh web.',
  ]) {
    const message = diagnoseAccessFailure(pageText)
    assert.ok(message)
    assert.match(message, /401|登录/)
    assert.match(message, /pnpm start/)
  }
  assert.equal(diagnoseAccessFailure('This week\'s three questions'), undefined)
})

test('the deals-run skill requires verifying the printed URL before reporting it', () => {
  const skill = readFileSync(fileURLToPath(new URL('../../.agents/skills/deals-run/SKILL.md', import.meta.url)), 'utf8')
  assert.match(skill, /probe:page --url/)
  assert.match(skill, /forbidden/)
  assert.match(skill, /地址栏/)
  assert.match(skill, /再报告|才报告|验证/)
})

test('the deals-run playbook only hands out the URL and never opens the browser for the user', () => {
  const skill = readFileSync(fileURLToPath(new URL('../../.agents/skills/deals-run/SKILL.md', import.meta.url)), 'utf8')
  assert.match(skill, /只出 URL/)
  assert.match(skill, /不替用户开浏览器/)
  assert.match(skill, /不加 `--open`/)
  assert.match(skill, /由用户自己/)
  assert.match(skill, /headless/)
  assert.match(skill, /same-origin bootstrap/)
  assert.match(skill, /Firefox/)
  assert.match(skill, /403/)
  assert.doesNotMatch(skill, /必须直达浏览器/)
  assert.doesNotMatch(skill, /pnpm start --open/)
})

test('the operations runbook explains the forbidden fence, the bootstrap fix and the URL-only handoff', () => {
  const operations = readFileSync(fileURLToPath(new URL('../../docs/operations/OPERATIONS.md', import.meta.url)), 'utf8')
  assert.match(operations, /forbidden/)
  assert.match(operations, /Host\/Origin/)
  assert.match(operations, /probe:page --url/)
  assert.match(operations, /Firefox/)
  assert.match(operations, /same-origin bootstrap/)
  assert.match(operations, /不要替用户弹出浏览器/)
  assert.match(operations, /由用户自己选择/)
  assert.match(operations, /pnpm probe:firefox-link/)
})
