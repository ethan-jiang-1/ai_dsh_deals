import test from 'node:test'
import { expectReproFixed } from '../helpers/hunt2/repro-runner.ts'

test('BUG-139: symlinked configured dataDir keeps session evidence resolvable through the host evidence route', () =>
  expectReproFixed('tools-host/repro-001-symlink-session-evidence.ts'))

test('BUG-157: a symlink alias of the default dataDir stays evidenceRouteCompatible', () =>
  expectReproFixed('tools-host/repro-002-symlink-alias-compat.ts'))

test('BUG-158: the OPERATIONS tool table lists deals_analyze_deal alongside the other five tools', () =>
  expectReproFixed('tools-host/repro-003-operations-missing-analyze.ts'))

test('BUG-159: lifecycle write verbs (mark/complete/enable/disable/accept/renew/confirm/claim) are blocked even when allowlisted', () =>
  expectReproFixed('tools-host/repro-004-write-verb-gaps.ts'))

test('BUG-160: deals_analyze_deal verifies and returns every supplied evidence item past the twelfth', () =>
  expectReproFixed('tools-host/repro-005-evidence-slice-12.ts'))

test('BUG-175: deals_analyze_deal returns contract evidenceChecks plus source bytes and sha256', () =>
  expectReproFixed('tools-followup/repro-001-analyze-evidence-checks.ts'))

test('BUG-176: session evidence stays resolvable after more than 512 later analyze calls', () =>
  expectReproFixed('tools-followup/repro-002-session-evidence-ring-eviction.ts'))
