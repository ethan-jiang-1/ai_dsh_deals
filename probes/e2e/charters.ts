/**
 * RE-61 Gate 01 compliant Story Charters for V8 Owner Deal Desk & full plugin E2E exploration.
 *
 * Every charter is strictly derived from PRODUCT.md, DATA-CONTRACT.md, and user mental models
 * (`derived_from_sut_code: false`), never copied from implementation branches.
 */
import type { FixtureId } from './fixtures.ts'

export interface StoryCharter {
  readonly id: string
  readonly title: string
  readonly persona: string
  readonly fixtureId: FixtureId
  readonly locale?: 'zh' | 'en'
  readonly preconditions: readonly string[]
  readonly steps: readonly string[]
  readonly user_visible_oracle: string
  readonly backend_state_oracle: string
  readonly misuse_variants: readonly string[]
  readonly derived_from_sut_code: false
  readonly no_claim: readonly string[]
  /** The backend oracle cannot be met without real DSH Inspector sampling (`--inspector`). */
  readonly requiresInspector?: boolean
  /** Runner `session.step('<id>', ...)` IDs that enforce this charter's steps and oracles. */
  readonly runnerStepIds?: readonly string[]
}

const VAGUE_ORACLES = new Set([
  'ok',
  'fine',
  'looks fine',
  'works',
  'works fine',
  'pass',
  'good',
  'lgtm',
  '没问题',
  '正常',
  '通过',
])

function normWs(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function normOracle(value: string): string {
  return normWs(value).replace(/[\s.,!?;:。，！？；：]+$/g, '')
}

/**
 * Fail-closed RE-61 Gate 01 validator for Story Charters.
 * Checks uniqueness, distinct cross-step actions, non-vague dual-track oracles,
 * preconditions, misuse variants, and explicit `derived_from_sut_code === false`.
 */
export function validateStoryCharters(payload: unknown): string[] {
  let list: readonly unknown[]
  if (Array.isArray(payload)) {
    if (payload.length === 0) {
      return ['ROOT: charter list must be non-empty']
    }
    list = payload
  } else if (payload !== null && typeof payload === 'object') {
    list = [payload]
  } else {
    return ['ROOT: charter payload must be an object or non-empty array']
  }

  const errors: string[] = []
  const seenIds = new Set<string>()
  const requiredStrings = ['id', 'persona', 'user_visible_oracle', 'backend_state_oracle'] as const
  const requiredLists = ['preconditions', 'steps', 'misuse_variants'] as const

  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i]
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push(`[${i}]: charter entry must be a plain object`)
      continue
    }
    const item = raw as Record<string, unknown>
    const rawId = item.id
    const sid = typeof rawId === 'string' ? rawId.trim() : ''
    const label = sid || `entry#${i}`
    if (sid !== '') {
      const idKey = sid.toLowerCase()
      if (seenIds.has(idKey)) errors.push(`${label}: duplicate story id`)
      seenIds.add(idKey)
    }

    for (const key of requiredStrings) {
      const val = item[key]
      if (typeof val !== 'string' || val.trim() === '') {
        errors.push(`${label}: missing or blank string '${key}'`)
      }
    }
    for (const okey of ['user_visible_oracle', 'backend_state_oracle'] as const) {
      const oval = item[okey]
      if (typeof oval === 'string' && VAGUE_ORACLES.has(normOracle(oval))) {
        errors.push(`${label}: vague ${okey} '${oval}' is forbidden`)
      }
    }
    for (const key of requiredLists) {
      const val = item[key]
      if (!Array.isArray(val) || val.length === 0 || !val.every((x) => typeof x === 'string' && x.trim() !== '')) {
        errors.push(`${label}: '${key}' must be a non-empty list of non-blank strings`)
      }
    }
    if (Array.isArray(item.steps)) {
      const distinct = new Set(
        item.steps
          .filter((s): s is string => typeof s === 'string' && s.trim() !== '')
          .map((s) => normWs(s)),
      )
      if (distinct.size < 2) {
        errors.push(`${label}: needs >=2 distinct cross-step actions, not a single feature-area name`)
      }
    }
    if (item.derived_from_sut_code !== false) {
      errors.push(`${label}: must explicitly declare derived_from_sut_code=false (SATER anti-bias rule)`)
    }
    if (item.requiresInspector !== undefined && typeof item.requiresInspector !== 'boolean') {
      errors.push(`${label}: 'requiresInspector' must be a boolean when present`)
    }
    if (item.runnerStepIds !== undefined) {
      if (
        !Array.isArray(item.runnerStepIds)
        || item.runnerStepIds.length === 0
        || !item.runnerStepIds.every((x) => typeof x === 'string' && x.trim() !== '')
      ) {
        errors.push(`${label}: 'runnerStepIds' must be a non-empty list of non-blank strings when present`)
      } else {
        const seenStepIds = new Set<string>()
        for (const stepId of item.runnerStepIds) {
          if (seenStepIds.has(stepId)) errors.push(`${label}: duplicate runnerStepId '${stepId}'`)
          seenStepIds.add(stepId)
        }
      }
    }
  }
  return errors
}

/**
 * Extract literal `session.step('<id>', ...)` step IDs from runner source and verify
 * every charter declares at least one mapped runner step that actually exists.
 */
export function extractRunnerStepIds(runnerSource: string): Set<string> {
  const ids = new Set<string>()
  const re = /\bsession\.step\(\s*['"]([^'"]+)['"]/g
  let match: RegExpExecArray | null
  while ((match = re.exec(runnerSource)) !== null) {
    if (match[1]) ids.add(match[1])
  }
  return ids
}

export function validateCharterRunnerCoverage(
  charters: readonly StoryCharter[],
  runnerSource: string,
): string[] {
  const errors: string[] = []
  const runnerSteps = extractRunnerStepIds(runnerSource)
  for (const charter of charters) {
    if (!runnerSource.includes(`'${charter.id}'`) && !runnerSource.includes(`"${charter.id}"`)) {
      errors.push(`${charter.id}: missing scenario handler in runner.ts`)
    }
    if (!Array.isArray(charter.runnerStepIds) || charter.runnerStepIds.length === 0) {
      errors.push(`${charter.id}: missing non-empty runnerStepIds mapping`)
      continue
    }
    for (const stepId of charter.runnerStepIds) {
      if (!runnerSteps.has(stepId)) {
        errors.push(`${charter.id}: runnerStepId '${stepId}' not found in runner.ts session.step(...)`)
      }
    }
  }
  return errors
}

export const STORY_CHARTERS: readonly StoryCharter[] = Object.freeze([
  {
    id: 'US-V8-01',
    title: '老板 10 秒眼前生意盘扫视、钱袋守恒、双语与暗色对比',
    persona: '第一次打开生意管家的中小企业老板（中/英、浅/深色）',
    fixtureId: 'v8-demo',
    preconditions: [
      '隔离 DSH_HOME 已安装 @local/dsh-deals-butler',
      '演示数据目录包含跨季合同 HT-2026-039、跨季回款 2027-01-15、报价单与历史项目',
    ],
    steps: [
      '首屏直接落到眼前生意盘，核对定心总调、三格钱袋子与 14 单卡片',
      '展开跨季度回款时间线，断言 2027-01-15 宁海回款与未排期汇总可见',
      '切换四列看板与清单视图，按阶段筛选并输入关键字搜索，展开过去已结',
      '切换深色主题审计文字对比度，并在独立 --locale 静态运行中检查当前 locale 的 L0 文案',
    ],
    user_visible_oracle: '首屏三格钱包与 /deals-butler/snapshot 整数分精确对齐；2027-01-15 与四列看板无溢出；L0 零 V8_L0_BANNED_JARGON；深色模式正文对比度达标；EN 模式界面与关键业务标签无意外中文泄露',
    backend_state_oracle: 'snapshot.dealBoard.deals.length==14 AND cashSummary.unscheduledCents==840000000 AND cashSummary.negotiatingTotalCents equals sum(negotiating deal.amountCents) AND cashTimeline contains 2027-01-15',
    misuse_variants: [
      '在英文界面下查看定心总调焦点药丸、同名消歧标签与阶段文案是否泄露硬编码中文',
      '搜索仅匹配过去已结项目时验证是否自动展开过去分组',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['open-home', 'timeline-kanban-search', 'dark-mode-contrast', 'en-locale-check'],
    no_claim: ['real-remote-llm-turns', 'real-enterprise-data', 'human-aesthetic-signoff'],
  },
  {
    id: 'US-V8-02',
    title: 'L1 简明账连翻、顺口问套入沙盒、单层原文内钻与分层 Esc',
    persona: '正在逐单拍板的老板（偏好键盘连翻与核对原文）',
    fixtureId: 'v8-demo',
    preconditions: [
      '演示数据目录已加载并显示 OPP-1101 江北机场商机与 2026-12-12 沟通纪要原文',
    ],
    steps: [
      '在筛选仅保留部分单子或折叠过去已结时打开 OPP-1101 抽屉并点击下一单 / 按 ArrowRight',
      '点击顺口问预设按钮生成结果，再点击套入沙盒验证报价沙盒输入框被预填',
      '点击证据原文入口，验证单层 DealBriefDrawer 原地进入原文视图并成功显示原文，无第二层抽屉',
      '按一次 Escape 从原文回到单子简报（焦点回原文入口），再按一次 Escape 关闭 DealBriefDrawer，焦点回到原触发按钮',
    ],
    user_visible_oracle: '连翻顺序遵循当前可见列表而非越界跳入已过滤或已折叠项；顺口问套入沙盒后对应输入框值立刻变为预设值；elementFromPoint 命中单层抽屉中的原文视图；两次 Escape 逐层返回并关闭（原文→简报→关闭）',
    backend_state_oracle: '/deals-butler/evidence?id=<ev_id> 返回 HTTP 200 且原文包含「评标结果预计下周出」；snapshot.quotes 与顺口问计算毛利口径一致',
    misuse_variants: [
      '在列表搜索过滤后点下一单是否误跳到被过滤掉的单子',
      '从单层抽屉内钻原文后按 Escape 是否直接关闭整个抽屉而丢掉简报上下文',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['open-deal-and-filter-flip', 'inline-ask-prefill-sandbox'],
    no_claim: ['real-remote-llm-turns', 'screen-reader-full-audit'],
  },
  {
    id: 'US-V8-03',
    title: 'L2 正式报价沙盒边界、谈判底牌与未报价粗算估算隔离',
    persona: '压价谈判前用沙盒推演毛利底线的老板与财务',
    fixtureId: 'v8-demo',
    preconditions: [
      'OPP-1101 关联正式报价 BJ-2026-1201；OPP-1102 无正式报价',
    ],
    steps: [
      '打开 OPP-1101 正式报价沙盒，输入 -50 人天验证 dirty/invalid 警告且会话交接按钮禁用',
      '输入 58 年质保验证不可解提示，重置后展开明早谈单底牌并检查只读提示',
      '切到未挂正式报价的 OPP-1102 打开粗算估算沙盒，验证显式假设徽标且不修改 L0 已核实金额',
    ],
    user_visible_oracle: '非法输入时禁用交接并标脏；58 年质保明确提示不可解；谈单底牌仅本地展示/复制不外发；OPP-1102 估算沙盒显式标假设且关闭抽屉后 L0 金额/徽标不变',
    backend_state_oracle: 'snapshot.dealBoard OPP-1101 quoteSummary 与 quote-core 计算一致；OPP-1102 保持 quoteId==null 且 quoteSummary==null；磁盘文件零修改',
    misuse_variants: [
      '负值人天、超大质保年限与未报价单据估算是否污染 L0 钱包或触发未捕获异常',
      '在 OPP-1101 沙盒打开时直接点下一单切到 OPP-1102 是否串用草稿状态',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['evidence-inline-view-and-escape-stack', 'formal-sandbox-dirty-and-unsolvable', 'rough-sandbox-and-flip-isolation'],
    no_claim: ['real-remote-llm-turns', 'clipboard-os-permission-in-headless'],
  },
  {
    id: 'US-V8-04',
    title: 'L2-C 探索摸底清单刷新持久化与账本变更自动隔离',
    persona: '在跟进早期探索单 OPP-1103 的老板',
    fixtureId: 'v8-demo',
    preconditions: [
      'OPP-1103 处于 exploring 分段，初始决策人与预算口均为未知',
    ],
    steps: [
      '打开 OPP-1103 抽屉进入摸底清单，勾选决策人与预算口并关闭抽屉',
      '核对 L0 卡片微圆点同步点亮，整页刷新 reload 后断言勾选状态保持',
      '修改临时数据目录中的商机表内容（改变 ledgerSignature）并刷新，断言旧账本摸底勾选自动清空隔离',
    ],
    user_visible_oracle: '同账本刷新后摸底勾选与 L0 微圆点一致保留；换账本签名后不继承旧账本草稿；全程零写磁盘业务表',
    backend_state_oracle: '修改前与修改后 /deals-butler/snapshot 的 ledgerSignature 严格不同且 dealBoard.deals 仍保留原始 decisionMakerSeen==未知',
    misuse_variants: [
      'localStorage 写入异常或账本签名变化时不得抛出未捕获异常',
      '原型键或伪造 dealId 键名不得污染原型链',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['check-qualify-and-reload', 'ledger-signature-isolation'],
    no_claim: ['cross-device-sync', 'real-enterprise-data'],
  },
  {
    id: 'US-V8-05',
    title: 'L2-D 在手合同回款排期、催款提纲与合同级 L1 文档证据闭环',
    persona: '盯紧超期回款 HT-2026-047 的老板/出纳',
    fixtureId: 'v8-imperfect-reality',
    preconditions: [
      'v8-imperfect-reality 包含财务/应收对账.csv、滞后来源状态.json 与合同级 L1 跟进文档 HT-2026-047',
    ],
    steps: [
      '展开跨季度回款时间线并点击宁海化工超期项直接打开 HT-2026-047 抽屉',
      '打开回款排期表与催款沟通提纲，逐行核对到期日/应收/已收/待收金额与后端一致性',
      '点击证据抽屉并打开合同级 L1 文档原文预览，核验 /deals-butler/evidence HTTP 200 与原文高亮',
    ],
    user_visible_oracle: '超期时间线直达 HT-2026-047；回款表每行数值与后端精确一致；外部对账卡片可见且无演示数据字样；L1 合同文档原文可正常打开并高亮',
    backend_state_oracle: 'snapshot.dealBoard HT-2026-047 payments[] 与 overdueCents 与 DOM 对齐；l1ContractSourcesRead >= 1；/deals-butler/evidence 返回 HTTP 200',
    misuse_variants: [
      '合同级 L1 文档的 evidenceId 是否真的能被 /deals-butler/evidence 检索到而不是返回 404',
      '外部源滞后与应收对账在非 demo 模式不得出现演示数据标记',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['timeline-to-contract-and-l1-doc'],
    no_claim: ['real-email-feishu-connector', 'real-bank-statement'],
  },
  {
    id: 'US-V8-06',
    title: 'V8 抽屉直跳 V7.2 后台规程工作室、保存实时传导与共享模式隔离',
    persona: '调整报价毛利率底线后立即回到前台核验的老板 + 使用共享 profile 的普通用户',
    fixtureId: 'v8-demo',
    preconditions: [
      'standalone 独立壳已启动且允许 owner-only 保存至临时数据目录 定制叠加/',
    ],
    steps: [
      '打开 OPP-1101 抽屉并点击「查看/调整本类生意流程图」直跳后台规程工作室',
      '确认跳转后前台 L1 单子抽屉已卸载关闭，不遮挡或残留到返回前台',
      '修改 01-fixed-delivery floorMarginBps 为 1500 保存，返回前台验证实时刷新至 15%，再恢复默认',
      '在独立共享 web profile（无 DEALS_STANDALONE_SHELL）验证 shellMode==shared 且不污染原生新建会话',
    ],
    user_visible_oracle: '跳后台工作室时 L1 抽屉同步收起；经左栏「眼前生意」单锚点返回日常审单后不再残留打开的旧抽屉；15.00% 底线实时传导至前台沙盒与快照；恢复默认成功；shared 模式零污染',
    backend_state_oracle: '保存后 /deals-butler/snapshot OPP-1101 quoteSummary.floorMarginBps==1500；重置后恢复 1200；共享 profile shellMode==shared',
    misuse_variants: [
      '从 L1 抽屉跳后台 ConfigHub 再点左栏「眼前生意」单锚点返回时是否仍压着未关闭的旧抽屉',
      '无 CSRF intent 头的 POST /deals-butler/archetype-override 必须返回 403',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['studio-jump-drawer-cleanup-and-csrf', 'studio-save-1500-and-restore'],
    no_claim: ['real-remote-llm-turns', 'multi-user-concurrent-save'],
  },
  {
    id: 'US-V8-07',
    title: 'Day 0 零表冷启动与缺表优雅降级矩阵',
    persona: '刚装好插件、只有零张表或单张业务表的老板',
    fixtureId: 'v8-empty',
    preconditions: [
      '准备空目录、仅合同表、仅报价表、仅商机表四种临时数据目录',
    ],
    steps: [
      '打开 v8-empty 验证直接展示温和 Day 0 冷启动卡片、输入框与 3 条可点起手样例',
      '逐个打开 v8-contracts-only、v8-quotes-only、v8-opps-only 验证有哪张表亮哪块',
      '核对缺失表对应的钱包字段显示缺表而非伪造 ¥0',
    ],
    user_visible_oracle: '空目录不显示报错白屏或强制建 6 表拦路墙；单表目录成功渲染已有分段并诚实标注缺表，绝不把缺失金额渲染成 ¥0 或 NaN',
    backend_state_oracle: 'v8-empty /deals-butler/snapshot ok==false code==DATA_EMPTY；单表目录 ok==true 且对应 tableAvailability 布尔准确、缺表汇总字段为 null',
    misuse_variants: [
      '仅存在 销售/合同.csv 或仅存在 报价/报价单.csv 时 Host 是否误判为 DATA_EMPTY',
      '仅存在 报价/历史项目.csv 时 Host 是否仍能正常返回 ok==true',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['day0-coldstart', 'partial-load'],
    no_claim: ['arbitrary-mixed-excel-decomposition', 'real-remote-llm-turns'],
  },
  {
    id: 'US-V8-08',
    title: '对抗脏数据与会计守恒不变量探针',
    persona: '表里有超付、超排期、孤儿回款、坏行、未来季合同和符号链接诱饵的真实企业账本',
    fixtureId: 'v8-adversarial-edge',
    preconditions: [
      '临时目录包含：未来季合同、超付回款、超排期合同、孤儿回款 HT-GHOST、无合同已赢单商机、同商机双报价、重复名称商机、坏金额行与 L1 符号链接诱饵',
    ],
    steps: [
      '启动隔离 harness 加载 v8-adversarial-edge 并抓拍页面与完整 snapshot JSON',
      '校验合同总额守恒：activeContractTotalCents vs quarterSignedCents + priorActiveContractsCents',
      '校验孤儿回款、超排期、坏行与无合同已赢单商机的 unknowns 记录与前端呈现',
      '校验 L1 符号链接诱饵未越界泄漏到证据列表或 /deals-butler/evidence',
    ],
    user_visible_oracle: '页面零崩溃、零 NaN/Infinity、零把缺失显示成 ¥0；已赢单无合同卡片不误报缺回款表假象；坏数据与异常状态透明可见',
    backend_state_oracle: 'activeContractTotalCents 守恒核验；所有超排期钳零且写 unknowns；孤儿回款与次要报价不静默丢失；符号链接诱饵不入 l1ContractSourcesRead',
    misuse_variants: [
      '未来季度已签合同是否落入 quarterSigned与priorActive 之外的静默差额',
      'receivedAmount > dueAmount 是否让已收大于合同应收而无 unknowns 警告',
      '已赢单但无合同行的商机在回款表已读时是否仍输出 receivedCents==null 并显示缺表',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['adversarial-accounting-invariants'],
    no_claim: ['real-erp-sync', 'multi-currency-fx'],
  },
  {
    id: 'US-V8-09',
    title: '抽屉打开期间底表变更、单子被删与离线刷新保留旧账',
    persona: '边看单子边更新表格或网络临时抖动的老板',
    fixtureId: 'v8-demo',
    preconditions: [
      '使用可写临时数据目录复制演示夹具，打开 OPP-1101 详情抽屉',
    ],
    steps: [
      '保持 OPP-1101 抽屉打开，修改盘上商机金额并点刷新，断言抽屉与首页实时看到新金额',
      '模拟浏览器离线状态点刷新，断言保留旧快照并展示离线提示（SWR），无白屏崩溃',
      '恢复网络后再次修改/删除正在查看的商机并刷新，断言抽屉优雅关闭且页面无悬空引用',
    ],
    user_visible_oracle: '改金额刷新后抽屉与钱包同步；离线刷新保留旧数据并显示 stale 警告；恢复后删除当前单子抽屉自动收起不报错',
    backend_state_oracle: '盘上商机改额后 /deals-butler/snapshot ledgerSignature 改变且金额更新；恢复删除后 deals[] 不再包含该 ID；runtime issues==0',
    misuse_variants: [
      '断网后点重新读取不得把页面清空为错误白屏',
      '正在查看的单子从盘上消失时不得留存僵尸抽屉或抛 undefined 异常',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['amount-refresh-offline-swr-and-open-drawer-delete'],
    no_claim: ['service-worker-offline-mode', 'multi-tab-conflict'],
  },
  {
    id: 'US-V8-10',
    title: '390px 窄屏全流程零溢出、弹窗焦点陷阱与 DSH 原生 Inspector 采样',
    persona: '用手机查看并重度依赖键盘导航的老板 + 用 DSH 原生 Inspector 排查的研发',
    fixtureId: 'v8-demo',
    requiresInspector: true,
    preconditions: [
      '开启 DSH 原生 @deepseek-ai/dsh-experimental-inspector 与 slot-inspector 临时 overlay',
    ],
    steps: [
      '在 390x844 窄屏依次检查 L0 清单、时间线、四列看板、L1 抽屉、L2 报价沙盒与 HT-2026-047 回款排期表是否横向溢出',
      '在桌面态打开 DealBriefDrawer 连续按 Shift+Tab 与 Tab 验证 aria-modal 弹窗焦点是否被正确困在抽屉内',
      '采集 DSH 原生 Inspector Worker 暴露的目标列表/Cordis/Stall 诊断摘要写入 inspector.json',
    ],
    user_visible_oracle: '390px 下 L0/看板/时间线/抽屉/沙盒/回款表均无 scrollWidth > clientWidth + 1；aria-modal 抽屉按 Tab/Shift+Tab 焦点不逃逸到背景页',
    backend_state_oracle: 'DSH 原生 Inspector patch 在隔离 profile 下无启动崩溃；runtime issues==0；inspector.json 记录采样状态',
    misuse_variants: [
      '390px 手机下回款表格与四列看板是否撑爆视口产生横向滚动条',
      'DealBriefDrawer 打开时按 Tab 是否直接跑到背景页按钮上',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['mobile-390-overflow-sweep', 'drawer-modal-focus-trap'],
    no_claim: ['real-ios-safari-touch', 'full-wcag-aaa-certification'],
  },
  {
    id: 'US-V8-11',
    title: '真实英文 Locale 全应用巡检（L0/看板/抽屉/沙盒/工作室/配置舱/冷启动）',
    persona: '使用英文界面的企业老板或海外合伙人',
    fixtureId: 'v8-demo',
    locale: 'en',
    preconditions: [
      '隔离 harness 通过原生 DSH --patch 设置 locale.preference: en',
      'Chrome 启动参数携带 --lang=en-US',
    ],
    steps: [
      '打开 L0 眼前生意盘核对 <html lang="en"> 与英文主导航/三格钱袋子',
      '展开回款时间线、切换四列看板、打开 DealBriefDrawer 与 QuoteSandboxPanel 并审计硬编码中文',
      '打开 DataDrawer 与 ConfigHub 全部 4 个 Tab（Sources/Lineage/Rules/Advanced），截图并统计中文泄露',
      '在独立 v8-empty 英文实例上核验 Day0ColdStart 是否泄露后端中文提示',
    ],
    user_visible_oracle: '文档 lang 为 en 且界面呈英文；L0、抽屉、沙盒、ConfigHub 与 Day0ColdStart 均无未本地化的硬编码中文状态/引导/按钮',
    backend_state_oracle: 'v8-demo snapshot ok==true 且 deals==14；v8-empty snapshot code==DATA_EMPTY；runtime issues==0',
    misuse_variants: [
      'EN 态下切换至 ConfigHub 与 Day 0 冷启动页是否直接透出中文错误或中文消歧后缀',
      'EN 态下顺口问与交接提示词是否仍注入中文',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['en-l0-sweep', 'en-drawer-and-sandbox', 'en-studio-and-configbay'],
    no_claim: ['human-english-copyediting-signoff', 'real-remote-llm-turns'],
  },
  {
    id: 'US-V8-12',
    title: '后台规程工作室 7 类原型、MOQ 扫测、滑块量程、规则叠加与共享模式跳转',
    persona: '定期调整公司毛利底线和采购红线的老板',
    fixtureId: 'v8-studio-rules-override',
    preconditions: [
      '临时数据目录包含 规则.json（floorMarginBps=1500, targetMarginBps=2200）',
    ],
    steps: [
      '进入 ConfigHub Rules（ArchetypeHubView），依次切换全部 7 类原型卡片并核验详情渲染',
      '在 05-milestone-mfg 查看 4 档 MOQ 压测，在 02-trade-epc 核验 peakCashCapCents 滑块量程可用性',
      '在 01-fixed-delivery 的百分数输入框填 12（=1200 bps）并保存，刷新后核验是否被 规则.json 吞回 1500',
      '检查工作室深色模式对比度与 390px 溢出，并在 shared 共享 profile 点击工作室入口核验默认落地页',
    ],
    user_visible_oracle: '7 类原型无报错；滑块范围适合业务数值（不跳变数亿元）；保存 12% 刷新后仍保持 12%；深色对比度与 390px 合格；共享模式进入工作室直达规程页',
    backend_state_oracle: 'POST /deals-butler/archetype-override 返回 200 后 GET /deals-butler/snapshot 的 fixed-delivery floorMarginBps==1200',
    misuse_variants: [
      'Layer-0 规则.json 覆盖某阈值时，将 Layer-1 改回出厂默认值是否被静默丢弃',
      'trade-epc.peakCashCapCents 滑块 max==1e14 导致拖动 1px 跳变数十亿',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['studio-7-archetypes-and-moq', 'studio-slider-and-mobile-dark', 'studio-save-default-over-rules-json'],
    no_claim: ['real-remote-llm-turns', 'concurrent-multi-owner-save'],
  },
  {
    id: 'US-V8-13',
    title: '预置会话融合、SmartRouterModal 叠层 Escape 与多期逾期合同误开',
    persona: '在已有活跃会话的商机上反复核查并查看决策研判视图的老板',
    fixtureId: 'v8-seeded-session',
    preconditions: [
      '临时 profile 安装 e2e-deals-seeder 并预置 quote_turn（BJ-2026-1201）与 audit_turn（wf-fixed-delivery-sow-audit）',
      'HT-2026-041 在回款计划中第 1 期已结清，第 2/3 期逾期未付',
    ],
    steps: [
      '新建 deals 会话并注入 quote_turn 与 audit_turn，验证 DealsSessionDeskView 与工作流核查卡片渲染',
      '打开决策研判视图，断言利润桥五行守恒（收入 − 直接 − 人力 − 其他 = 真实毛利）与三条谈判路径全部达线',
      '回到首页打开 OPP-1101 的 DealBriefDrawer，点击触发 SmartRouterModal 叠层后按 Escape',
      '回到预置会话的决策研判总览点击 HT-2026-041 逾期提醒，断言打开的是逾期期次而非已结清第 1 期',
    ],
    user_visible_oracle: '决策研判显示真实毛利利润桥与三条均显示达线的谈判路径；按 Escape 先关闭顶层 SmartRouterModal 且不误关底层 DealBriefDrawer；点击 HT-2026-041 逾期提醒显示真实未付金额与逾期天数而非 ¥0 绿色已结清；无 React 重复 key 错误',
    backend_state_oracle: '/e2e-seed 注入 quote_turn 后 dealsMatter.anchorId==BJ-2026-1201；再注入带 dealId 的 audit_turn 后 dealsMatter.anchorId==OPP-1101 且 dealsAudit.entries.length==1；snapshot 中 HT-2026-041 存在多条回款行且逾期金额 > 0',
    misuse_variants: [
      'SmartRouterModal 盖在 DealBriefDrawer 之上时按 Escape 是否关闭底层抽屉并把弹窗卡死',
      '同一合同首期已付次期逾期时按 contractId.find() 是否误开已付期次',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['seed-quote-and-audit-turns', 'decision-desk-profit-bridge-and-three-paths', 'overdue-reminder-opens-unpaid-installment', 'smart-router-modal-escape-stack'],
    no_claim: ['real-remote-llm-turns', 'real-subagent-execution'],
  },
  {
    id: 'US-V8-14',
    title: '异构 XLSX + 数据源映射 + 远程缓存冲突 + 血缘与高级配置舱',
    persona: '从 CRM 导出异构 Excel 万元表并接入缓存对账的老板与 IT',
    fixtureId: 'v8-xlsx-mapped',
    preconditions: [
      '临时数据目录包含真实 .xlsx 工作簿、数据源映射.json（unit: wan）、缓存/L0 冲突与 缓存/L1 邮件',
    ],
    steps: [
      '打开首页对比 snapshot.health.opportunities 与 snapshot.dealBoard.deals 的商机覆盖一致性',
      '打开 DataDrawer 与 ConfigHub Lineage 页检查是否暴露 dealBoard.unknowns',
      '在 ConfigHub Sources 页审计 21 词零黑话，在 Advanced 配置向导预览（演示样例）发送含明文密钥文本验证本地拦截',
      '切换到 IT 控制台 4 个标签（systems/mapping/conflicts/firewall）核验冲突与防火墙呈现',
    ],
    user_visible_oracle: 'health 与 dealBoard 对映射 .xlsx 商机覆盖一致（不静默丢单）；Sources 零黑话；AI 代配拦截明文密钥；DataDrawer/Lineage 诚实展示 dealBoard 未知项',
    backend_state_oracle: 'snapshot.ok==true 且 health.opportunities.length==3 且 dealBoard.deals 含 OPP-X1..X3 且 remoteCache.conflicts.length>=1',
    misuse_variants: [
      '数据源映射.json 缺少 expectedClose 字段时 deal-board 是否 100% 静默丢弃所有商机',
      '在 AI 代配输入 sk-live-secret-1234567890abcdef 是否在本地被拦截且不回显',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['xlsx-mapped-seam-parity', 'confighub-jargon-secret-and-it-tabs'],
    no_claim: ['real-feishu-erp-credentials', 'arbitrary-multi-sheet-excel'],
  },
  {
    id: 'US-V8-15',
    title: 'Day 0 冷启动提交链路、侧栏刷新报错与 Host 路由边界矩阵',
    persona: '未建表直接粘贴报价试用的老板 + 检查接口边界的工程师',
    fixtureId: 'v8-empty',
    preconditions: [
      '隔离 harness 加载完全空目录 v8-empty',
    ],
    steps: [
      '在 Day0ColdStart 输入框粘贴一段报价描述并点击提交，核验是否保留草稿并打开会话而非报 WORKSPACE_MISMATCH',
      '测试侧栏账本快速刷新在接口返回 HTTP 500 时是否在冷启动首页显式提示错误',
      '对 Host 路由发送负控请求：非法 asOf(400)、非法 quarter(400)、text/plain POST(415)、>64KiB POST(413)',
      '核验临时 demo 目录下 POST archetype-override 返回的 ledgerSignature 与固定 asOf 快照签名是否一致',
    ],
    user_visible_oracle: 'Day 0 提交成功拉起会话且不无故清空草稿；冷启动刷新失败显式提示错误；负控请求精确返回 400/415/413 且无未捕获异常',
    backend_state_oracle: 'v8-empty snapshot 返回可用 workspaceBinding（或前端优雅兜底）；invalid asOf/quarter=400、text/plain=415、>64KiB=413；pinned asOf 签名一致',
    misuse_variants: [
      'DATA_EMPTY 响应漏发 workspaceBinding 时点击起手样例或提交是否必现 WORKSPACE_MISMATCH 且吞掉草稿',
      '冷启动态侧栏 forceRefresh 失败时 Home 是否静默吞错',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['day0-submit-and-host-boundaries'],
    no_claim: ['real-remote-llm-turns', 'tls-reverse-proxy-deployment'],
  },
  {
    id: 'US-V8-16',
    title: '120 单规模压测、窄屏零溢出与 DSH 原生 Inspector Cordis/Stall 审计',
    persona: '单量上百的中型企业老板 + 使用 DSH 原生 Inspector 查卡顿的工程师',
    fixtureId: 'v8-scale-stress',
    requiresInspector: true,
    preconditions: [
      '临时数据目录包含 60 商机、40 合同、120 期回款、25 报价、20 历史项目（共 120 单）',
      '开启 DSH 原生 @deepseek-ai/dsh-experimental-inspector 与 slot-inspector 临时 overlay',
    ],
    steps: [
      '加载首页核对 120 单与现金钱包守恒、零 NaN/Infinity',
      '展开回款时间线、切换四列看板、搜索并打开 DealBriefDrawer 核验 1440px 与 390px 均零溢出',
      '通过 Inspector WebSocket 调用 DSHInspector.getCordisTree 与 Log.enable 采集宿主纤维树与主线程 stall',
    ],
    user_visible_oracle: '120 单场景渲染正常、无 NaN/Infinity、1440px 与 390px 均无横向溢出',
    backend_state_oracle: 'snapshot.dealBoard.deals.length>=100；inspector.json mounted==true 且 cordisSummary.hostFiberCount>0 且记录 stallCount',
    misuse_variants: [
      '120 期回款展开后是否触发宿主主线程长卡顿（>200ms stall）或页面溢出',
    ],
    derived_from_sut_code: false,
    runnerStepIds: ['scale-stress-120-deals'],
    no_claim: ['production-10000-row-benchmark', 'browser-fps-profiling-signoff'],
  },
])

export function getCharterById(id: string): StoryCharter | undefined {
  return STORY_CHARTERS.find((charter) => charter.id === id)
}
