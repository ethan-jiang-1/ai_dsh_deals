import test from 'node:test'
import { expectReproFixed } from '../helpers/hunt2/repro-runner.ts'

test('BUG-129: failed bug:archive leaves the active card and indexes untouched', () => expectReproFixed('gates-docs/repro-archive-not-atomic.ts'))
test('BUG-143: wiring pins reject a removed probe:dsh-contract and fail-open CI', () => expectReproFixed('gates-docs/repro-wiring-pins-gap.ts'))
test('BUG-144: knownBug scan sees expression and const-id bindings without an active card', () => expectReproFixed('gates-docs/repro-knownbug-scan-gap.ts'))
test('BUG-145: module specifier scan catches static template-literal imports', () => expectReproFixed('gates-docs/repro-module-specifier-template-import.ts'))
test('BUG-146: contract map rejects a fabricated pnpm script as evidence', () => expectReproFixed('gates-docs/repro-contract-map-fake-command.ts'))
test('BUG-147: verify rejects dead reference-style Markdown links', () => expectReproFixed('gates-docs/repro-reference-style-link-unchecked.ts'))
