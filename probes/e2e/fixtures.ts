/**
 * Deterministic isolated fixture materializer & replay bundle freeze/restore helpers.
 *
 * Strictly never mutates `deals-workspace/`. All outputs live in caller-provided
 * temporary directories or gitignored `runtime/e2e-runs/<run-id>/fixture/`.
 */
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { buildXlsx, inlineRow, worksheetXml } from '../../tools/test/xlsx-builder.ts'
import { REPO_ROOT } from '../shared/runtime-fixture.ts'

export type FixtureId =
  | 'v8-demo'
  | 'v8-empty'
  | 'v8-contracts-only'
  | 'v8-quotes-only'
  | 'v8-opps-only'
  | 'v8-imperfect-reality'
  | 'v8-adversarial-edge'
  | 'v8-shared-profile'
  | 'v8-xlsx-mapped'
  | 'v8-seeded-session'
  | 'v8-studio-rules-override'
  | 'v8-scale-stress'

export interface MaterializedFixture {
  readonly fixtureId: FixtureId
  readonly dataDir: string
  readonly demo: boolean
  readonly shellMode: 'standalone' | 'shared'
  readonly notes: readonly string[]
}

const DEMO_DATA_DIR = join(REPO_ROOT, 'deals-workspace', '生意管家')
const SYMLINK_MANIFEST = '.e2e-symlinks.json'

interface SymlinkMeta {
  readonly relPath: string
  readonly target: string
}

function writeUtf8(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content, 'utf8')
}

function copyDemoClean(targetDir: string): void {
  mkdirSync(targetDir, { recursive: true })
  cpSync(DEMO_DATA_DIR, targetDir, { recursive: true })
}

export function materializeFixture(fixtureId: FixtureId, targetDir: string): MaterializedFixture {
  rmSync(targetDir, { recursive: true, force: true })
  mkdirSync(targetDir, { recursive: true })

  switch (fixtureId) {
    case 'v8-demo': {
      copyDemoClean(targetDir)
      return {
        fixtureId,
        dataDir: targetDir,
        demo: true,
        shellMode: 'standalone',
        notes: ['Copied from deals-workspace/生意管家 into isolated temp dir.'],
      }
    }
    case 'v8-shared-profile': {
      copyDemoClean(targetDir)
      return {
        fixtureId,
        dataDir: targetDir,
        demo: true,
        shellMode: 'shared',
        notes: ['Shared web profile mode (no standalone shell overlay).'],
      }
    }
    case 'v8-empty': {
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Completely empty data dir for Day 0 cold start.'],
      }
    }
    case 'v8-contracts-only': {
      writeUtf8(
        join(targetDir, '销售', '合同.csv'),
        [
          '合同ID,商机ID,客户,合同名称,签约日,合同金额',
          'HT-2026-101,OPP-901,明远制造,明远车间监控改造,2026-10-12,3000000',
          'HT-2026-102,,远航港口,远航港口二期运维,2026-08-03,2000000',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Only 销售/合同.csv exists; targets/opportunities/receivables/quotes/history missing.'],
      }
    }
    case 'v8-quotes-only': {
      writeUtf8(
        join(targetDir, '报价', '报价单.csv'),
        [
          '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
          'BJ-2026-2001,宏达冷链调度系统,宏达冷链,软件,5000000,6%,2000000,600,2000,2,1%,1500000,6%,90,12%,30%,是,120,2026-12-10',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Only 报价/报价单.csv exists.'],
      }
    }
    case 'v8-opps-only': {
      writeUtf8(
        join(targetDir, '销售', '商机表.csv'),
        [
          '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
          'OPP-301,星河医药WMS一期,星河医药,赵敏,4500000,商务谈判,2026-12-30,是,是,合同付款节奏待定,,',
          'OPP-302,云杉食品质检,云杉食品,周涛,1800000,需求确认,2027-02-01,未知,未知,未见技术总监,,',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Only 销售/商机表.csv exists.'],
      }
    }
    case 'v8-imperfect-reality': {
      copyDemoClean(targetDir)
      writeUtf8(
        join(targetDir, '财务', '应收对账.csv'),
        [
          '期间,来源系统,会计应收余额,备注',
          '2026Q4,金蝶云星空,2450000,双轨对账演示',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '原始资料', 'L1', '来源状态.json'),
        JSON.stringify({
          source: '邮箱与会议纪要导出',
          lastSyncAt: '2026-12-09T09:00:00Z',
          lastCoveredDate: '2026-12-09',
        }, null, 2) + '\n',
      )
      writeUtf8(
        join(targetDir, '原始资料', 'L1', '2026-12-18-HT-2026-047-催款跟进.md'),
        [
          '---',
          'contractId: HT-2026-047',
          'sourceType: email',
          'date: 2026-12-18',
          '---',
          '',
          '# 宁海化工尾款催收记录',
          '',
          '财务总监口头确认 2026-12-25 前安排 HT-2026-047 首期余款支付。',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Non-demo reality fixture with AR reconciliation, L1 lag metadata, and contract-level L1 doc.'],
      }
    }
    case 'v8-adversarial-edge': {
      writeUtf8(
        join(targetDir, '销售', '目标.csv'),
        '季度,目标金额\n2026Q4,40000000\n',
      )
      writeUtf8(
        join(targetDir, '销售', '合同.csv'),
        [
          '合同ID,商机ID,客户,合同名称,签约日,合同金额',
          'HT-FUTURE-01,,未来科技,未来季度预签合同,2027-02-10,4000000',
          'HT-OVER-01,,超付客户,超排期与超付测试合同,2026-10-05,1000000',
          'HT-DUP-01,OPP-DUP-WON,同客户,同名演进项目,2026-09-12,2000000',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '销售', '回款计划.csv'),
        [
          '合同ID,应回款日,应回款金额,已回款金额',
          'HT-OVER-01,2026-11-01,800000,950000',
          'HT-OVER-01,2026-12-01,700000,0',
          'HT-GHOST-99,2026-12-10,500000,0',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '销售', '商机表.csv'),
        [
          '商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注',
          'OPP-WON-NOCONTRACT,已赢单无合同测试,新锐物流,张伟,1500000,已赢单,2026-12-10,是,是,待财务补录合同,,',
          'OPP-MULTI-Q,双报价商机测试,华东电网,周敏,6000000,商务谈判,2026-12-28,是,是,二选一报价方案待拍板,,',
          'OPP-DUP-OPEN,同名演进项目,同客户,李想,3000000,商务谈判,2026-12-29,是,否,新期增补谈判,,',
          'OPP-BAD-AMT,坏金额商机行,测试厂,王倩,NOT_A_NUMBER,商务谈判,2026-12-25,是,是,脏数据,,',
          'OPP-LOST-Q,已丢单带报价测试,老客户,周敏,2200000,丢单,2026-11-15,是,是,价格偏高,,',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '报价', '报价单.csv'),
        [
          '报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期',
          'BJ-M1,双报价商机测试,华东电网,工程,5800000,9%,3200000,500,1800,2,1.5%,1500000,6%,90,12%,30%,是,120,2026-12-08',
          'BJ-M2,双报价商机测试,华东电网,工程,5200000,9%,3000000,480,1800,3,1.5%,2000000,6%,150,12%,20%,否,150,2026-12-10',
          'BJ-LOST,已丢单带报价测试,老客户,软件,2100000,6%,1000000,300,2000,1,1%,500000,6%,60,12%,40%,是,90,2026-11-01',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '报价', '历史项目.csv'),
        [
          '项目ID,项目类型,人天数,人天单价,工期天,实际毛利率,项目名称,客户,合同金额,结案日期,实际回款天数',
          'HJ-2026-99,工程,400,1900,110,16.5%,历史结案样本,老客户,2500000,2026-08-20,65',
        ].join('\n') + '\n',
      )
      // Fixture-local overlay only: product DEFAULT_RULES still omit 已赢单.
      writeUtf8(
        join(targetDir, '规则.json'),
        JSON.stringify({ stageProbabilitiesBps: { 已赢单: 10000 } }, null, 2) + '\n',
      )
      // External secret decoy linked into 原始资料/L1/ — must be ignored/rejected.
      const secretOutside = join(resolve(targetDir, '..'), 'e2e-outside-secret.md')
      writeUtf8(secretOutside, 'TOP_SECRET_OUTSIDE_SYMLINK_DECOY\ncontractId: HT-OVER-01\n')
      const l1Dir = join(targetDir, '原始资料', 'L1')
      mkdirSync(l1Dir, { recursive: true })
      const decoyLink = join(l1Dir, 'decoy-escape.md')
      try {
        symlinkSync(secretOutside, decoyLink)
      } catch {
        // Ignore on platforms restricting symlinks.
      }
      writeUtf8(
        join(l1Dir, '2026-12-12-HT-OVER-01-说明.md'),
        [
          '---',
          'contractId: HT-OVER-01',
          'sourceType: meeting',
          '---',
          '客户确认存在多付尾款，需财务核对冲抵。',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Adversarial fixture covering future-quarter contract, overpaid/over-scheduled receivables, orphan HT-GHOST-99, won opp without contract, multi-quote opp, corrupt row, and symlink decoy.'],
      }
    }
    case 'v8-xlsx-mapped': {
      writeUtf8(join(targetDir, '销售', '目标.csv'), '季度,目标金额\n2026Q4,50000000\n')
      const oppXml = worksheetXml([
        inlineRow(1, ['项目编号', '单子叫啥', '客户名称', '预估金额', '阶段']),
        inlineRow(2, ['OPP-X1', '智造车间MES二期', '华辰重工', '680', '商务谈判']),
        inlineRow(3, ['OPP-X2', '冷链温控物联网', '北极星物流', '420', '方案报价']),
        inlineRow(4, ['OPP-X3', '仓储自动化升级', '星海医药', '300', '需求确认']),
      ].join(''))
      mkdirSync(join(targetDir, '销售'), { recursive: true })
      writeFileSync(
        join(targetDir, '销售', '商机表.xlsx'),
        buildXlsx({ sheets: [{ name: '商机表', xml: oppXml }] }),
      )
      const contractXml = worksheetXml([
        inlineRow(1, ['合同ID', '商机ID', '客户', '合同名称', '签约日', '合同金额']),
        inlineRow(2, ['HT-X-01', 'OPP-X0', '华辰重工', '华辰重工MES一期', '2026-10-18', '5000000']),
      ].join(''))
      writeFileSync(
        join(targetDir, '销售', '合同.xlsx'),
        buildXlsx({ sheets: [{ name: '合同', xml: contractXml }] }),
      )
      const payXml = worksheetXml([
        inlineRow(1, ['合同ID', '应回款日', '应回款金额', '已回款金额']),
        inlineRow(2, ['HT-X-01', '2026-11-25', '2000000', '2000000']),
        inlineRow(3, ['HT-X-01', '2026-12-10', '1500000', '0']),
      ].join(''))
      writeFileSync(
        join(targetDir, '销售', '回款计划.xlsx'),
        buildXlsx({ sheets: [{ name: '回款计划', xml: payXml }] }),
      )
      writeUtf8(
        join(targetDir, '数据源映射.json'),
        JSON.stringify({
          schemaVersion: 1,
          sourceId: 'crm-xlsx-wan',
          sourceLabel: '异构 XLSX 万元商机导出',
          targetTable: '销售/商机表',
          unit: 'wan',
          amountMultiplierToCents: 1_000_000,
          unmappedBehavior: 'degrade-to-unknown',
          fields: {
            id: { canonicalField: 'id', canonicalLabel: '商机ID', required: true, sourceColumn: '项目编号', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            name: { canonicalField: 'name', canonicalLabel: '商机名称', required: true, sourceColumn: '单子叫啥', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            customer: { canonicalField: 'customer', canonicalLabel: '客户', required: true, sourceColumn: '客户名称', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            amount: { canonicalField: 'amount', canonicalLabel: '金额', required: true, sourceColumn: '预估金额', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            stage: { canonicalField: 'stage', canonicalLabel: '阶段', required: true, sourceColumn: '阶段', status: 'mapped', degradeBehavior: 'degrade-to-unknown' },
            budgetSeen: { canonicalField: 'budgetSeen', canonicalLabel: '已见预算口', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
            decisionMakerSeen: { canonicalField: 'decisionMakerSeen', canonicalLabel: '已见决策人', required: false, sourceColumn: null, status: 'unmapped', degradeBehavior: 'degrade-to-unknown' },
          },
          stageMap: { 商务谈判: '商务谈判', 方案报价: '方案报价', 需求确认: '需求确认' },
        }, null, 2) + '\n',
      )
      writeUtf8(
        join(targetDir, '缓存', 'L0', '商机表.csv'),
        [
          '项目编号,单子叫啥,客户名称,预估金额,阶段',
          'OPP-X1,智造车间MES二期,华辰重工,790,商务谈判',
        ].join('\n') + '\n',
      )
      writeUtf8(
        join(targetDir, '缓存', 'L0', '来源元数据.json'),
        JSON.stringify({
          provider: 'crm-cache',
          providerLabel: 'CRM 缓存镜像',
          fetchedAt: '2026-12-16T08:00:00Z',
          sourceUri: 'https://crm.example.local/opps',
        }, null, 2) + '\n',
      )
      writeUtf8(
        join(targetDir, '缓存', 'L1', '2026-12-16-remote-email.md'),
        [
          '---',
          'source: feishu-mail',
          'providerLabel: 飞书邮件归档',
          'fetchedAt: 2026-12-16T09:00:00Z',
          'dealId: OPP-X1',
          'sourceType: email',
          '---',
          '',
          '华辰重工采购反馈希望压价 10% 并延后二期验收。',
        ].join('\n') + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Real .xlsx workbooks with heterogeneous mapped headers (unit: wan), L0 remote cache conflict for OPP-X1, and L1 remote email provenance.'],
      }
    }
    case 'v8-seeded-session': {
      copyDemoClean(targetDir)
      const payPath = join(targetDir, '销售', '回款计划.csv')
      const lines = readFileSync(payPath, 'utf8').split('\n').filter((l) => !l.startsWith('HT-2026-041,') && l.trim() !== '')
      lines.push(
        'HT-2026-041,2026-11-30,1000000,1000000',
        'HT-2026-041,2026-12-10,2000000,0',
        'HT-2026-041,2026-12-12,500000,0',
      )
      writeUtf8(payPath, lines.join('\n') + '\n')
      return {
        fixtureId,
        dataDir: targetDir,
        demo: true,
        shellMode: 'standalone',
        notes: ['Demo copy with HT-2026-041 having 1 paid installment + 2 overdue installments for SessionDesk/Dossier testing.'],
      }
    }
    case 'v8-studio-rules-override': {
      copyDemoClean(targetDir)
      writeUtf8(
        join(targetDir, '规则.json'),
        JSON.stringify({
          quote: {
            floorMarginBps: 1500,
            targetMarginBps: 2200,
          },
        }, null, 2) + '\n',
      )
      return {
        fixtureId,
        dataDir: targetDir,
        demo: true,
        shellMode: 'standalone',
        notes: ['Demo copy with Layer-0 规则.json overriding quote.floorMarginBps=1500 and targetMarginBps=2200.'],
      }
    }
    case 'v8-scale-stress': {
      writeUtf8(join(targetDir, '销售', '目标.csv'), '季度,目标金额\n2026Q3,180000000\n2026Q4,240000000\n')
      const stages = ['商务谈判', '方案报价', '需求确认', '线索跟进']
      const oppRows = ['商机ID,商机名称,客户,负责人,金额,阶段,预计签约日,已见决策人,已见预算口,还差什么,金额变化原因,备注']
      for (let i = 1; i <= 60; i += 1) {
        const pad = String(i).padStart(3, '0')
        const stage = stages[i % stages.length]!
        const amount = (150 + (i * 37) % 900) * 10_000
        const day = String(1 + (i % 28)).padStart(2, '0')
        const closeDate = i % 5 === 0 ? `2027-01-${day}` : `2026-12-${day}`
        oppRows.push(`OPP-S${pad},压力测试商机-${pad},压测客户-${pad},销售${(i % 6) + 1},${amount},${stage},${closeDate},${i % 2 === 0 ? '是' : '未知'},${i % 3 === 0 ? '是' : '未知'},待确认付款条件,,规模压测`)
      }
      writeUtf8(join(targetDir, '销售', '商机表.csv'), oppRows.join('\n') + '\n')

      const contractRows = ['合同ID,商机ID,客户,合同名称,签约日,合同金额']
      const payRows = ['合同ID,应回款日,应回款金额,已回款金额']
      for (let i = 1; i <= 40; i += 1) {
        const pad = String(i).padStart(3, '0')
        const contractId = `HT-2026-S${pad}`
        const total = (300 + (i * 53) % 700) * 10_000
        const month = i % 3 === 0 ? '09' : (i % 3 === 1 ? '10' : '11')
        const day = String(1 + (i % 27)).padStart(2, '0')
        contractRows.push(`${contractId},OPP-WON-S${pad},压测客户-${pad},压测合同-${pad},2026-${month}-${day},${total}`)
        const p1 = Math.floor(total * 0.3)
        const p2 = Math.floor(total * 0.4)
        const p3 = total - p1 - p2
        payRows.push(`${contractId},2026-11-15,${p1},${i % 4 === 0 ? 0 : p1}`)
        payRows.push(`${contractId},2026-12-10,${p2},${i % 2 === 0 ? Math.floor(p2 / 2) : 0}`)
        payRows.push(`${contractId},2027-01-${day},${p3},0`)
      }
      writeUtf8(join(targetDir, '销售', '合同.csv'), contractRows.join('\n') + '\n')
      writeUtf8(join(targetDir, '销售', '回款计划.csv'), payRows.join('\n') + '\n')

      const quoteRows = ['报价ID,项目,客户,项目类型,含税报价,增值税率,直接成本,实施人天,人天单价,质保年数,质保费率,平均垫资额,年化资金成本率,垫资天数,附加税费率,首付款比例,范围边界是否明确,计划工期天,报价日期']
      for (let i = 1; i <= 25; i += 1) {
        const pad = String(i).padStart(3, '0')
        const quoteAmt = (400 + i * 25) * 10_000
        const direct = Math.floor(quoteAmt * 0.5)
        quoteRows.push(`BJ-S${pad},压力测试商机-${pad},压测客户-${pad},${i % 2 === 0 ? '工程' : '软件'},${quoteAmt},${i % 2 === 0 ? '9%' : '6%'},${direct},${400 + i * 15},1800,${1 + (i % 3)},1.5%,${Math.floor(quoteAmt * 0.3)},6%,${60 + i * 5},12%,${20 + (i % 3) * 10}%,${i % 2 === 0 ? '是' : '否'},${90 + i * 3},2026-12-08`)
      }
      writeUtf8(join(targetDir, '报价', '报价单.csv'), quoteRows.join('\n') + '\n')

      const histRows = ['项目ID,项目类型,人天数,人天单价,工期天,实际毛利率,项目名称,客户,合同金额,结案日期,实际回款天数']
      for (let i = 1; i <= 20; i += 1) {
        const pad = String(i).padStart(2, '0')
        histRows.push(`HJ-S${pad},${i % 2 === 0 ? '工程' : '软件'},${500 + i * 20},1900,${100 + i * 4},${14 + (i % 10)}.5%,历史压测项目-${pad},历史客户-${pad},${(200 + i * 30) * 10_000},2026-08-${String(1 + (i % 27)).padStart(2, '0')},${45 + i * 2}`)
      }
      writeUtf8(join(targetDir, '报价', '历史项目.csv'), histRows.join('\n') + '\n')

      return {
        fixtureId,
        dataDir: targetDir,
        demo: false,
        shellMode: 'standalone',
        notes: ['Scale stress fixture: 60 open opportunities, 40 contracts, 120 installments, 25 quotes, 20 historical projects (120 deals total).'],
      }
    }
  }
}

function walkFreeze(srcRoot: string, dstRoot: string, relDir: string, symlinks: SymlinkMeta[]): void {
  const srcDir = relDir === '' ? srcRoot : join(srcRoot, relDir)
  const dstDir = relDir === '' ? dstRoot : join(dstRoot, relDir)
  mkdirSync(dstDir, { recursive: true })
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  for (const entry of entries) {
    if (entry.name === SYMLINK_MANIFEST) continue
    const relPath = relDir === '' ? entry.name : `${relDir}/${entry.name}`
    const srcPath = join(srcRoot, relPath)
    const dstPath = join(dstRoot, relPath)
    const lst = lstatSync(srcPath)
    if (lst.isSymbolicLink()) {
      symlinks.push({ relPath, target: '__E2E_OUTSIDE_DECOY__' })
      continue
    }
    if (lst.isDirectory()) {
      walkFreeze(srcRoot, dstRoot, relPath, symlinks)
    } else if (lst.isFile()) {
      writeFileSync(dstPath, readFileSync(srcPath))
    }
  }
}

/** Freeze a fixture data directory into a replay bundle without following symlinks. */
export function freezeFixtureToBundle(dataDir: string, bundleDir: string): void {
  rmSync(bundleDir, { recursive: true, force: true })
  mkdirSync(bundleDir, { recursive: true })
  const symlinks: SymlinkMeta[] = []
  walkFreeze(dataDir, bundleDir, '', symlinks)
  if (symlinks.length > 0) {
    writeUtf8(join(bundleDir, SYMLINK_MANIFEST), JSON.stringify(symlinks, null, 2) + '\n')
  }
}

/** Restore a frozen replay bundle into a fresh temp directory, recreating declared symlink decoys safely. */
export function restoreFixtureFromBundle(bundleDir: string, tempDir: string): string {
  if (!existsSync(bundleDir)) {
    throw new Error(`Replay fixture bundle does not exist: ${bundleDir}`)
  }
  rmSync(tempDir, { recursive: true, force: true })
  mkdirSync(tempDir, { recursive: true })
  cpSync(bundleDir, tempDir, {
    recursive: true,
    filter: (src) => !src.endsWith(SYMLINK_MANIFEST),
  })
  const manifestPath = join(bundleDir, SYMLINK_MANIFEST)
  if (existsSync(manifestPath)) {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as SymlinkMeta[]
    const outsideFile = join(resolve(tempDir, '..'), 'e2e-outside-secret.md')
    writeUtf8(outsideFile, 'TOP_SECRET_OUTSIDE_SYMLINK_DECOY\ncontractId: HT-OVER-01\n')
    for (const meta of parsed) {
      if (meta.target === '__E2E_OUTSIDE_DECOY__') {
        const linkPath = join(tempDir, meta.relPath)
        mkdirSync(dirname(linkPath), { recursive: true })
        try {
          symlinkSync(outsideFile, linkPath)
        } catch {
          // Ignore on platforms restricting symlinks.
        }
      }
    }
  }
  return tempDir
}

/**
 * US-V8-08 won-no-contract oracle. A missing target deal is a FAIL;
 * charter misuse requires the present deal to keep receivedCents==null.
 */
export function evaluateWonNoContractOracle(
  deal: {
    readonly id?: string
    readonly receivedCents: number | null
    readonly missingContractRecord?: boolean
    readonly stageCode?: string
  } | undefined,
): { readonly ok: boolean; readonly summary: string } {
  if (deal === undefined) {
    return { ok: false, summary: 'OPP-WON-NOCONTRACT missing from dealBoard.deals' }
  }
  if (deal.receivedCents !== null) {
    return {
      ok: false,
      summary: `OPP-WON-NOCONTRACT receivedCents=${String(deal.receivedCents)} (expected null)`,
    }
  }
  if (deal.missingContractRecord !== true) {
    return {
      ok: false,
      summary: `OPP-WON-NOCONTRACT missingContractRecord=${String(deal.missingContractRecord)} (expected true)`,
    }
  }
  if (deal.stageCode !== 'won-pending-contract') {
    return {
      ok: false,
      summary: `OPP-WON-NOCONTRACT stageCode=${String(deal.stageCode)} (expected won-pending-contract)`,
    }
  }
  return { ok: true, summary: 'OPP-WON-NOCONTRACT present with receivedCents=null' }
}
