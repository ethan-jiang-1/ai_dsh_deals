import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { classifyLinkAccessPage, isLoadedLandingPage, parseLinkAccessProbeOptions } from '../../probes/shared/link-access-diagnostics.ts'

test('link-access probe options take a live URL plus optional screenshot, Firefox path and keep flags', () => {
  const options = parseLinkAccessProbeOptions([
    '--', '--url', 'http://127.0.0.1:1234/?token=secret',
    '--screenshot-dir', '/tmp/firefox-shots', '--firefox', '/Applications/Firefox.app/Contents/MacOS/firefox', '--keep',
  ])
  assert.equal(options.url, 'http://127.0.0.1:1234/?token=secret')
  assert.equal(options.screenshotDir, '/tmp/firefox-shots')
  assert.equal(options.firefoxPath, '/Applications/Firefox.app/Contents/MacOS/firefox')
  assert.equal(options.keep, true)
  assert.equal(parseLinkAccessProbeOptions(['--url=http://127.0.0.1:1234/', '--screenshot-dir=/tmp/shots']).screenshotDir, '/tmp/shots')
  assert.throws(() => parseLinkAccessProbeOptions([]), /--url/)
  assert.throws(() => parseLinkAccessProbeOptions(['--url', 'ftp://127.0.0.1/']), /http/)
  assert.throws(() => parseLinkAccessProbeOptions(['--url', 'http://127.0.0.1:1234/', '--screenshot-dir']), /--screenshot-dir/)
})

test('link-access probe tells apart the DSH 403 fence, the landing page, a login page and anything else', () => {
  assert.equal(classifyLinkAccessPage('\nforbidden\n'), 'forbidden')
  assert.equal(classifyLinkAccessPage('生意管家\n眼前生意盘'), 'landing')
  assert.equal(classifyLinkAccessPage('Business butler\nDeals at a glance'), 'landing')
  assert.equal(classifyLinkAccessPage('生意管家\n本周三问'), 'landing')
  assert.equal(classifyLinkAccessPage('Business butler\nThis week\'s three questions'), 'landing')
  assert.equal(classifyLinkAccessPage('Connect to this Host\nUse one of the methods below to sign in.'), 'login')
  assert.equal(classifyLinkAccessPage('404 not found'), 'other')
})

test('a loading shell is not a loaded landing page for the screenshot evidence', () => {
  assert.equal(isLoadedLandingPage('生意管家\n眼前生意盘\n正在读取本地数据...'), false)
  assert.equal(isLoadedLandingPage('生意管家\n眼前生意盘\n在谈待拍板\n已排期应收'), true)
  assert.equal(isLoadedLandingPage('Business butler\nDeals at a glance\nNegotiating\nScheduled to collect'), true)
  assert.equal(isLoadedLandingPage('生意管家\n本周三问\n正在读取本地数据...'), false)
  assert.equal(isLoadedLandingPage('生意管家\n本周三问\n钱够不够'), true)
  assert.equal(isLoadedLandingPage('Business butler\nIs the quarter covered?'), true)
  assert.equal(isLoadedLandingPage('forbidden'), false)
})

test('the Firefox link-access probe is wired into the workspace scripts and probes README', () => {
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8'))
  assert.equal(typeof pkg.scripts['probe:firefox-link'], 'string')
  const readme = readFileSync(fileURLToPath(new URL('../../probes/README.md', import.meta.url)), 'utf8')
  assert.match(readme, /firefox-link-access\.ts/)
  assert.match(readme, /Firefox/)
  assert.match(readme, /userActivation/)
})
