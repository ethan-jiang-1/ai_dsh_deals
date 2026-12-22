/**
 * Round-2 candidate: autoDraftColumnMapping does partial-substring matching
 * with no "column already consumed" rule. A sheet with an ID column but no
 * name column gets name mapped to the SAME column as id (e.g. 项目编号) and is
 * reported status "mapped"; a sheet with 客户名称 but no name column maps BOTH
 * name and customer to 客户名称. Accepting the "draft" silently makes every
 * 商机名称 equal to its ID/customer (not a missing-value degradation).
 *
 * Baseline: 5fef2c2. Repro: node runtime/hunt2/engine-parsing/repro-autodraft-duplicate-column.ts (exit 1)
 */
import assert from 'node:assert/strict'
import { autoDraftColumnMapping } from '../../../../packages/dsh-deals-butler/src/engine/connector-mapping.ts'

const draft = autoDraftColumnMapping(['项目编号', '客户名称', '金额（元）', '阶段'], { sourceId: 'crm', sourceLabel: 'CRM 导出' })
assert.equal(draft.fields.id.sourceColumn, '项目编号')
// There is no 商机名称 column in the header at all: name must stay unmapped
// (degrade-to-unknown) rather than be silently aliased to the ID column.
assert.notEqual(draft.fields.name.sourceColumn, draft.fields.id.sourceColumn,
  `name was auto-mapped to the same column as id: ${JSON.stringify(draft.fields.name.sourceColumn)}`)
assert.equal(draft.fields.name.status, 'unmapped', 'no name column exists in this header set')
