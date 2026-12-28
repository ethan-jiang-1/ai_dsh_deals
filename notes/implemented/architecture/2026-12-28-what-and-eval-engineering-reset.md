# Agent Note: What & Eval 工程重置（五波架构、门禁、审查与 Eval v2 基线）

Status: implemented

## Problem

在 10 个日历日累计 542 张已修缺陷、防御层代码达到 82,658 行（生产代码 60,394 行的 1.37×）之后，本仓在清洁 `HEAD 431ff1a` 上仍暴露五类结构性病灶：① `checks/rules/backlog.ts` 硬拒 `L2` 导致二次熔断后 `leverageLayer` 异化为 119/119 假 `L1`，`checks/rules/verification-current.ts` 哈希 `_backlog/research/` 导致纯研究文档打红 `pnpm verify`，`checks/gate-negative.ts` 串行冷启动 107+ 个 Node 子进程把 `pnpm check` 拖慢到数分钟；② 源码 Top 15 巨石占 48.9%，`module-boundaries.ts` 只锁 WHOM 不锁 HOW（无深模块私有 `lib/` 入口与文件长度门禁）；③ 缺少只在审查期加载的 `CODING_STANDARDS.md` 与 Fresh-Context `Spec ∥ Standards` 双轴审查，控制面存在 11 处文档/门禁冲突；④ 验证基建存在 356 处非包 `any`、45 个 `2027-02-28` 到期遗留测试与 6 套重复 Chrome CDP 启动器；⑤ `behavior-eval` 因无区分步数惩罚、拒收非满贯报告及缺乏多角色 `mode="live"` 覆盖而无法日常运转，也无法支撑 V0.2/V0.3 的 PDF 与长文方案评测。

## Decision

采用五波渐进式工程重置（Wave 1–5），以「对外目录深模块 1–3 小入口 + 对内 `lib/` 200–600 行文件 + 不可糊弄的行为与 Eval 验收 + 放手局部过程」取代堆规则与百张级扫雷：

1. **Wave 1（已落地基线）**：`verification-current.ts` 将 `_backlog/research/` 排除出 `sourceDigest`；`backlog.ts` 二次熔断同时接受 `L1 | L2`（保留 `premiseFalsified` 与 `structuralGuard` 要求）；`module-boundaries.ts` 新增零配置路径深度规则 `deep-module-entrypoint-boundary`、`deep-module-tests-through-entrypoints` 与 `ai-first-file-length-budget`（`lib/` 单文件 ≤800 行）；`checks/verify.ts` 导出 `runVerify(root)` 供 `gate-negative.ts` 进程内执行变异（保留真实 CLI 子进程与 `node --test` 烟测）；新建 Review 专用 `CODING_STANDARDS.md` 并对齐 `_backlog/AGENTS.md`、`_backlog/methods/` 与 `.agents/skills/`（消除 `plugin_manager`/`cua_run_code`/根 `GLOSSARY.md` 等冲突）。
2. **Wave 2（已落地基线）**：清零 25 个非包文件 356 处显式 `any` 并删除棘轮 JSON（`no-new-explicit-any` 升格全仓零容忍）；收编 53 个遗留/批名/前缀绕过测试（23 无类型 + 22 批名 + 8 前缀绕过）并登记 fail-closed `CONSOLIDATED_GUARD_REDIRECTS`；拆除 `E2E-ASSET-MAP.md` 精确 `\n` 行数硬锁；统一共享 `probes/shared/cdp-driver.ts`（`CdpCommandQueue` 命令超时、强类型 `evaluate<T>`、WCAG 算子与 `startIsolatedHarness`）并复用 `createReusableProfile()` 去重冷启动；精简 `_backlog/methods/`（14 → 7 份）；在 `deals-issue-landing` / `issue-to-landing` 落地归档前「经验内化」检查项（2026-12-29 A2-5 已撤销强制：改为仅人类明确要求时做 Retro）。
3. **Wave 3（已落地基线）**：Strangler 深化 `src/engine/policy/`（6 个 `lib/` 文件 192–591L + `index/loader/store` 3 入口，清零双标志 `respectInputThresholds`）与 `src/engine/workflow/` + `deal-clause-text.ts`（13 个 `lib/` 文件 106–543L + `contract/index/runner` 3 入口 + SDK 风格 `SubagentRunnerPort` 双 adapter，统一校验/dry-run/live 单轨 preflight 并竞速 `abortPromise`）。
4. **Wave 4（已落地基线）**：Strangler 深化 `src/engine/ledger/`（3 入口无环 DAG `contract/io/index` + 7 个 `lib/*.ts`，统一商机/合同/回款与不动点 `relatedEntityIds`，保留 `BUG-523` 口径 B，预埋 V0.2 `EvidenceLocator` 判别联合与 fail-closed 校验）+ `src/engine/i18n-codes.ts` 结构化 `{ code, params }`（清零全部 14+1 个非 locale 客户端文件的 175 处中文反译，新增 Rule 8 `no-client-chinese-reverse-translator` 与 EN 篡改证明测）+ `src/client/session-store/`（按 `(sessionId, snapshotVersion, scope)` 隔离，彻底删除无归属全局 `focusAnchorId`/`focusAnchorOwner`，新增 `requestHomeReveal`/`consumeHomeReveal`）。
5. **Wave 5（已落地基线）**：Runtime AI Eval v2（`N1/N2` 分离 `skill`/`deals_scan` 与业务/死循环调用、18 场景 / 5 条具名能力切片覆盖 `deals_audit_workflow(mode="live")` 与全部 7 业务形态、四态证据 `verified|partial|failed|unverified` 取消 14 天机械改日期并保持 `triggerDigest` 与 Release `12+ pass^3` 硬门槛、共享 `redactSecrets`/`hasResidualSecret` 失败回流 CLI、`session-replay-probe` 多轮 `turns[]` Seam、真跨厂商互换盲评 `compare-cli.ts --live`［缺凭据诚实退码 `2`］、Tier 3 五维老板品味人工抽验量表与共享 profile `cua_run_code` 防护测试）。

全程坚守已证伪负知识（[2026-12-27 负知识 Note](../../rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)）、零外部运行时依赖、零改全局 `~/.dsh` 与不未经授权改动 `presets/deals.patch.yml`。

## Consequences

- 纯研究文档更新不再使清洁工作树的 `pnpm verify` 失效；`pnpm gate:negative` 执行时间大幅缩短，使紧反馈环重新可用。
- 复发缺陷可诚实记录为 `L2` 静态/AST 门禁而不必强贴假 `L1`。
- 后续新收编的深模块（`<pkg>/src/<layer>/<domain>/lib/**`）从第一天起即受 AST 入口隔离与文件体量上限保护，且不破坏既有平铺代码。
- 审查阶段获得独立的 `CODING_STANDARDS.md` 标尺与 Fresh-Context `Spec ∥ Standards` 双轴隔离，实现期 `AGENTS.md` 维持精简导航指针。
- 截至 Wave 5 收口，五波工程重置已全部落地并归档；对应支撑研究题 `what-and-eval-engineering-reset` 已整目录归档至 `_backlog/_archived/research/`。后续 V0.2（M3 标书 PDF）与 V0.3（M4 方案）直接复用 `EvidenceLocator`、`ledger/`、`policy/`、`workflow/`、`session-store/` 与 Eval v2 底座。

## 可复用工程经验（已内化）

| 来源波次 | 经验 / 陷阱 | 已内化的长效杠杆 |
|---|---|---|
| Wave 1 | 携带模块级单例缓存（如 `blueprint-loader.ts` `cachedLayer0`）或动态 ESM `import()` 的变异用例会污染进程内运行器 | `CODING_STANDARDS.md` 第五节 + `checks/AGENTS.md` |
| Wave 1 | Skill 规则括号内点名禁用工具（粉红大象）会诱导调用并触发技能卫生门禁 | `CODING_STANDARDS.md` 第五节 |
| Wave 2 | 高频零命中 AST 扫描应先做廉价原文关键字预筛（`xfail === 0` 免解析 228+ 文件） | L1 `checks/rules/test-architecture.ts` + `checks/AGENTS.md` |
| Wave 2 | 历史归档不可重写，搬迁/退役被引用路径须走单源 fail-closed `CONSOLIDATED_GUARD_REDIRECTS` / `ARCHIVED_MOVED_PATHS` | L1/L2 `checks/lib/shared-markdown.ts` + `checks/AGENTS.md` + `tests/AGENTS.md` |
| Wave 2 | 自写 `Promise<any>` CDP 包装会回漏 `any` 并复制超时隐患；映射文档精确行数硬锁制造噪音 | L1 `probes/shared/cdp-driver.ts` + `probes/AGENTS.md` + `CODING_STANDARDS.md` 第五节 |
| Wave 2 | 跨场景共用可变 `DSH_HOME` 会串味（seeder 插件/welcome 确认态）；导出函数的 CLI 探针在软链目录须用 `realpathSync` 守卫；并发跑 `pnpm test` 与 `pnpm check:runtime` 会争写 `lib/client/index.js` | L1 `cloneReusableProfile()`（`probes/shared/cdp-driver.ts`）+ `page-inspect.ts` + `probes/AGENTS.md` |
| Wave 2 | 收口不沉淀，经验就会困在聊天或归档卡里 | 原 `.agents/skills/deals-issue-landing/SKILL.md` + `_backlog/methods/issue-to-landing.md`「经验内化」检查项；**2026-12-29 A2-5 已撤销强制**：改为仅人类明确要求时做 Retro |
| Wave 3 | `module-boundaries.ts` 对 `type-only` 环同样零容忍；把共享契约收进无依赖纯叶（`workflow/contract.ts`）并在 `engine/` 放共享纯文案（`deal-clause-text.ts`）才能根绝跨层环 | L1 `workflow/contract.ts` + `deal-clause-text.ts` + `src/engine/AGENTS.md` |
| Wave 3 | 拆分深模块后，只扫描薄入口 `index.ts` 会漏掉 `workflow/lib/*.ts` 浏览器安全传递检查；模型可见文件迁出 `src/tools/` 时必须同步补进 `BEHAVIOR_EVAL_TRIGGER_PATHS` | L2 `checks/rules/module-boundaries.ts` Rule 4（多根遍历）+ `checks/rules/behavior-eval-evidence.ts` + `checks/gate-negative.ts` |
| Wave 3 | 临时拷贝测试过滤 `!src.includes('/lib')` 会误跳深模块源码 `src/engine/*/lib/`；`Promise.race` 必须显式挂 parent `AbortSignal` 分支，测试中止须在 activation 启动回调内确定性触发 | L1 `workflow/lib/runner-loop.ts` + `tests/checks/bundle-exam-words.contract.test.ts` + `tests/AGENTS.md` |
| Wave 4 | `home.ts` 中间投影白名单会静默丢弃 `sourceCode`/`locatorMeta`/`structuredFields`，`canonicalField` 会掩盖 `tableFieldCodeFromHeader`（`商机ID`→`'id'`），单遍 `for` 链接会随报价顺序漏关联；Store 写入按 `sessionId` 隔离后，读取端漏改 `rightbarSubViewForSession(sessionId)` 会静默失效；非字符串 `locator.file` 不先 `typeof` 校验会被 `String()` 洗白 | L1 `home.ts` + `entity-identity.ts`（不动点闭包）+ `evidence.ts` + `evidence-locator.ts` + `cockpit-dock.ts` + `session-store/` + L2 Rule 8 `no-client-chinese-reverse-translator` + EN 篡改证明测 + `src/engine/AGENTS.md` + `src/client/AGENTS.md` + `CODING_STANDARDS.md` |
| Wave 5 | 模块级 `/gi` 正则调用 `.test()` 会因 `lastIndex` 隔次 fail-open；`fetch()` 不设 `redirect: 'error'` 会让跨域重定向绕过 URL 校验并带走 `x-api-key`；只查 `.endsWith('.zstd')` 或读完缓冲才查 32 MiB 会漏掉无后缀/超大日志 | L1 `tools/governance/behavior-eval-redact.ts` + `compare-cli.ts` + `tools/governance/behavior-eval-evidence.ts` + `checks/rules/behavior-eval-evidence.ts` + `probes/AGENTS.md` + `CODING_STANDARDS.md` |

## Alternatives considered

- **维持现行规则并继续叠加百张级 bug-hunt 补丁**：已被 12-23 至 12-28 连续多波回归与 119/119 假 `L1` 证伪；拒绝。
- **一次性停摆式全仓目录重排**：爆炸半径过大，违背 Strangler 渐进保绿原则；拒绝。
- **引入外部 `dependency-cruiser` 强制深模块边界**：违反零外部运行时/配置极简惯例，且本仓已有成熟 TS AST 门禁 `module-boundaries.ts`；拒绝。
- **将 `mattpocock-skills` 原文整包拷入仓库**：造成与环境已有全局技能的双份 Context Tax，且违反 Engine-in-Container 原则；拒绝。
