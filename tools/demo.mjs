#!/usr/bin/env node
/**
 * Print the three-question demo from the fixture workspace.
 *
 *   node tools/demo.mjs
 *   node tools/demo.mjs --asOf 2026-12-17
 *   node tools/demo.mjs --json
 */
import { fileURLToPath } from 'node:url'
import { buildHomeSnapshot } from '../packages/dsh-deals-butler/src/engine/home.js'
import { renderHealth, renderOverview, renderQuotes } from '../packages/dsh-deals-butler/src/tools/render.js'
import { todayIso } from '../packages/dsh-deals-butler/src/engine/dates.js'

const args = process.argv.slice(2)
const json = args.includes('--json')
const asOfIndex = args.indexOf('--asOf')
const asOf = asOfIndex === -1 ? todayIso() : args[asOfIndex + 1]
if (asOf === undefined) {
  console.error('用法：node tools/demo.mjs [--asOf YYYY-MM-DD] [--json]')
  process.exitCode = 2
} else {
  const root = fileURLToPath(new URL('../deals-workspace/生意管家/', import.meta.url))
  const snapshot = await buildHomeSnapshot(root, { asOf })
  if (json) {
    console.log(JSON.stringify(snapshot, null, 2))
  } else {
    console.log(renderOverview(snapshot.overview))
    console.log('\n' + renderHealth(snapshot.health))
    console.log('\n' + renderQuotes(snapshot.quotes))
  }
}
