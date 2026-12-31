# checks/ · 质量门禁

`checks/` 根目录只放总编排入口；共享扫描器放 `lib/`，每类门禁规则放 `rules/`。它不启动服务、不修改业务数据、也不替代真实浏览器/模型会话验证。

| 路径 | 作用 |
|---|---|
| [verify.ts](verify.ts) | 静态门禁总编排入口（`pnpm verify`）：串联 `rules/` 下全部检查模块 |
| [gate-negative.ts](gate-negative.ts) | 门禁负控变异套件入口（`pnpm gate:negative`）：在临时副本里按实时变异套件运行（实时数量见 current-verification.json），验证门禁会真正变红（启动时经 `tools/test/cpu-budget.ts` 幂等降为 `nice 10` 并限制并发） |
| [test-teeth.ts](test-teeth.ts) | 测试敏感度 canary（`pnpm test:teeth`，已接入 `pnpm check` 与 `pnpm check:full`）：固定 39 个语义变异覆盖 6 大核心模块（`quote-core`、`deal-economics-core`、`host/index`、`workflow/lib/{gates,host-operators}`、`ledger/` + `safe-path`、`tools/tooling`、`guard-policy`），经单次 base 快照 + 并发 per-worker `COPYFILE_FICLONE` 隔离副本执行，严格唯一子串替换 → 必须变红 → 还原校验；失配或存活退出非 0 |
| [lib/shared-fs.ts](lib/shared-fs.ts) | 仓内共享文件遍历器（统一跳过生成 `lib/`、保留 `src/lib` 与 `tests/lib`） |
| [lib/shared-markdown.ts](lib/shared-markdown.ts) | CommonMark 代码围栏状态机，以及不可变 `_backlog/_archived/` 历史路径豁免单 owner |
| [lib/module-specifiers.ts](lib/module-specifiers.ts) | 基于 `typescript@5.9.3` AST 的模块说明符扫描（静/动态 import、require、`getBuiltinModule`、`createRequire` 别名） |
| [rules/bundle.ts](rules/bundle.ts) | bundle manifest、Cordis YAML patch、preset 只读隔离、locale、随包 skills、模块边界与伴生模板检查 |
| [rules/archetypes.ts](rules/archetypes.ts) | 随包 `archetypes/` 声明、v2 多角色工作流、阈值与内核默认一致及示例单回归 |
| [rules/repo-layout.ts](rules/repo-layout.ts) | 仓目录布局、纯 TypeScript 源文件、新测试命名 `<subject>.<type>.test.ts` 与必需文档/演示数据存在性 |
| [rules/docs-and-links.ts](rules/docs-and-links.ts) | 开发侧 `.agents/skills/`、`REQUIRED_AGENTS` 存在、根 `AGENTS.md` 的必填路由（不再有行数/字节上限）及全仓 Markdown 行内/引用式链接（不再解析 ROADMAP 待落地句式） |
| [rules/contract-map.ts](rules/contract-map.ts) | [合同—测试追踪账](../docs/verification/CONTRACT-TEST-MAP.md) 的条款级 anchor、断言/命令/未覆盖原因与边界台账（无合同 SHA 指纹锁） |
| [rules/hygiene.ts](rules/hygiene.ts) | `git ls-files` 卫生检查（拒收 `node_modules`/`.pnpm-store`/非 README `runtime/`/凭据/生成物/非夹具 CSV/XLSX） |
| [rules/private-paths.ts](rules/private-paths.ts) | 拦截开发者 home 绝对路径；报错点名 `resolveInstalledDshPackageDir()`（`tools/harness/dsh-install.ts`） |
| [rules/agent-notes.ts](rules/agent-notes.ts) | Agent Note 生命周期、目录、Status 语法/唯一与章节骨架检查（不锁空行/行号排版；`pnpm notes:verify`） |
| [rules/backlog.ts](rules/backlog.ts) | backlog 形状、状态、索引镜像、活跃 bug 索引、`issue-evidence`/`fix-evidence` 与取号（`pnpm backlog:verify` / `backlog:next-bug-id`） |
| [rules/code-invariants.ts](rules/code-invariants.ts) | AST 代码不变量门禁（规则清单以 `INVARIANT_RULE_IDS` 为唯一事实源；14 条规则全部零容忍，`code-invariants-ratchet.json` 已于 2026-12-28 清零退役） |
| [rules/client-contracts.ts](rules/client-contracts.ts) | 客户端 TS AST 契约门禁（11 条零容忍规则，清单以 `CLIENT_CONTRACT_RULE_IDS` 为唯一事实源）：虚构 DSH API、假暗色选择器、`:root` `--dbt-*` 冻结、未定义 `dbt-*` 类名、直调剪贴板、未守卫 Enter、未隔离 standalone 品牌/启动跳转、条件 Hook、未知图标、无标签图标按钮 |
| [rules/module-boundaries.ts](rules/module-boundaries.ts) | TS AST 模块边界门禁（7 条规则：零循环依赖、禁 `src/` `export *` Barrel、单向分层、`client` 传递浏览器安全含裸 `isBuiltin`、`tools/` 禁引 `probes/`、包源码 `package-src-containment`、非测试代码 `tests-folder-is-private`） |
| [rules/test-architecture.ts](rules/test-architecture.ts) | 测试架构 3.0 单一规则源：禁 `tests/repro`、AST 校验 `knownBug()` 仅绑活跃卡、禁新建批次命名测试文件 |
| [rules/verification-current.ts](rules/verification-current.ts) | `docs/verification/current-verification.json` 的 schema-3 `provenance` 机器回执、`sourceDigest` 与可重算计数 freshness；仅 `tools/verification/check-full.ts` 成功跑完整链后写记录。sourceDigest 只哈希代码/配置/4 份契约文档；计数不得手填 |
| [rules/behavior-eval-evidence.ts](rules/behavior-eval-evidence.ts) | `behavior-eval` 的 `triggerDigest` 与 `docs/verification/behavior-eval-current.json` freshness（`pnpm behavior-eval:digest`） |

入口来自根 `package.json`：`pnpm verify`、`pnpm notes:verify`、`pnpm backlog:verify`、`pnpm gate:negative`、`pnpm test:teeth`；日常完整本地门禁用 `pnpm check`（typecheck + test + verify + gate-negative + test-teeth）。本目录只做静态/源目录检查，真实安装/页面由 [`probes/`](../probes/README.md) 负责。

`pnpm test:teeth` 已正式接入 `pnpm check`、`pnpm check:full` 与 `.github/workflows/verify.yml`：39 个跨 6 大核心模块的固定语义变异必须让对应公开 Seam 边界/安全测试变红。

`checks/verify.ts` 支持 `--only=<VerifyRuleId,...>` 做子集审计（`gate-negative` 的 mustSpawn 子进程只传该变异需要的规则）：未知或空规则名必须退出非 0（fail-closed），无参数时仍是全量 `pnpm verify`。实测数字与证据见 [issue](../_backlog/_archived/settled_issues/2026-12-28-what-and-eval-round-2-e1-gate-negative-speed.md) 与 [VERIFICATION.md](../docs/verification/VERIFICATION.md)。

门禁/验收合同变更（`REQUIRED_*`、状态闭集、`required` 列表、`pnpm check` 组成）需要用户明确授权；改门禁先补正反例。本目录的接口变更要同步根 [AGENTS.md](../AGENTS.md) 与 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md)。

## 判据形状（摘要）

### 合同—测试追踪账
- **Authority：** [CONTRACT-TEST-MAP.md](../docs/verification/CONTRACT-TEST-MAP.md)；owner = `checks/rules/contract-map.ts`。
- **Readers：** `checks/verify.ts`、`tests/checks/contract-map.contract.test.ts`、`checks/gate-negative.ts`。
- **Bad inputs：** 缺 `## 条款账`、ID 重复、anchor 无 `#` 或找不到标题、既无证据也无「未覆盖 + 原因」、引用不存在的 pnpm script 或 `node --test` 目标、边界台账缺证据、任一合同未覆盖。
- **Proof：** `tests/checks/contract-map.contract.test.ts` + `gate-negative` 5 个变异。

### issue 逃逸面、反例走查与真实面字段门
- **Authority：** [_backlog/AGENTS.md](../_backlog/AGENTS.md) 与 `checks/rules/backlog.ts` 的 `verifyIssueCard`。
- **Bad inputs：** `opened ≥ 2026-12-19` 已结 issue 缺六格 `## 逃逸面清单` 或 `## 反例走查`；`opened ≥ 2026-12-25` issue（任何状态）缺非空 `## 真实面`。
- **Proof：** `tests/checks/backlog.contract.test.ts` + `gate-negative`。

### 非 demo 页面状态门
- **Authority：** `package.json` 的 `check:runtime` → `probe:page:states` → [probes/browser/page-states.ts](../probes/browser/page-states.ts)；fixture 来自 [probes/browser/page-inspect.ts](../probes/browser/page-inspect.ts)。
- **Proof：** `node probes/browser/page-states.ts`（`empty-dir` 与 `imperfect-reality`）；`tests/engine/page-state-data-oracle.contract.test.ts`；`tests/checks/page-states.contract.test.ts`；`gate-negative`。

### 测试架构 3.0 门禁
- **Authority：** `checks/rules/test-architecture.ts`（被 `checks/verify.ts` 与 `tools/governance/bugs.ts` 共用）。
- **Bad inputs：** 禁用 repro 目录；残留非活跃卡 `knownBug(...)`；新建批次命名测试；非归档文档链接 `tests/repro/`。
- **Legacy exit：** 45 份历史无类型/批名测试已于 2026-12-28 全量迁至领域命名（`LEGACY_UNTYPED_TEST_FILES` 与 `LEGACY_BATCH_NAMED_TEST_FILES` 清空，归档 `fix-evidence.guard.path` 经 `checks/lib/shared-markdown.ts` 的 `CONSOLIDATED_GUARD_REDIRECTS` Fail-Closed 重定向解析）；`_backlog/_archived/` 历史只读豁免（含 `ARCHIVED_MOVED_PATHS` 闭集）。

### 当前验证 / 模型行为评测 freshness 门
- **Authority：** `checks/rules/verification-current.ts`（`docs/verification/current-verification.json`）与 `checks/rules/behavior-eval-evidence.ts`（`docs/verification/behavior-eval-current.json`）。
- **Scope：** verification sourceDigest 只含 code dirs + `package.json`/`tsconfig.json`/`pnpm-lock.yaml`/`.gitignore` + 4 份契约（`docs/design/{DATA-CONTRACT,EVIDENCE,ARCHITECTURE}.md`、`docs/operations/OPERATIONS.md`）；文档/期刊/回顾散文改动不令记录 stale（文档一致性由链接检查/评审）。
- **Proof：** `tests/checks/verification-current.contract.test.ts`、`tests/checks/deep-module-and-fast-gates.contract.test.ts`、`tests/checks/behavior-eval-evidence.contract.test.ts`、`gate-negative`。

### 模块边界与反 Barrel 门禁
- **Authority：** `checks/rules/module-boundaries.ts`（编排于 `checks/verify.ts`，复用 `checks/lib/shared-fs.ts`、`checks/lib/module-specifiers.ts` 与 Node `isBuiltin`）。
- **Bad inputs：** runtime 或 type-only 相对循环依赖；`packages/dsh-deals-butler/src/` 内的 `export *` 巨型 Barrel；违反单向分层的跨层 import（`engine -> tools/host/client`、`client/host -> tools` 等）；从 `src/client/index.ts` 出发的运行时传递链路引用 `node:*`/裸 Node 内建模块（`isBuiltin`）/`src/host/`/`src/tools/`；`tools/` 引用 `probes/`；`packages/<pkg>/src/` 相对路径逃出所属包 `src/`；`packages/`/`checks/`/`tools/`/`probes/`/`benchmarks/` 引用 `tests/`。
- **Proof：** `tests/checks/module-boundaries.contract.test.ts` + `checks/gate-negative.ts`（7 条变异）。

### 客户端 AST 契约门禁
- **Authority：** `checks/rules/client-contracts.ts`（编排于 `checks/verify.ts`，规则清单 `CLIENT_CONTRACT_RULE_IDS`）。
- **Bad inputs：** 虚构 `setExpanded`/`sidebarRight.expanded`/`initializeDefault().value`/boolean `replaceTab`/`openResource` 冲突参数；`[data-theme="dark"]` 与人工注入 `data-theme`；任意 `src/client/*.ts` 内 `:root` 冻结 `--dbt-*`（含 CSS 嵌套）；未在 `styles.ts` 定义的字面量 `dbt-*` 类名；`interaction-primitives.ts` 外的 `clipboard.writeText`（含方括号与解构）；未按分支守卫 IME 的 Enter 或 `switch(ev.key)`；未受 standalone 守卫的 brand/permission/view 槽位、favicon、`document.title` 或启动期 `layout.selectPanel()`。
- **Proof：** `tests/checks/client-contracts.contract.test.ts` + `checks/gate-negative.ts`（+7 规则变异 + 1 `RULE-ENFORCER-MAP` 同步变异）+ `pnpm probe:dsh-contract`（真 DSH 令牌/`SlotMap`/`ISidebarRight`）。

### 本机绝对路径、棘轮收紧与防逃逸 4.0 AST 门禁
- **Authority：** `checks/rules/private-paths.ts`、`checks/rules/code-invariants.ts`、`checks/lib/shared-fs.ts`、`checks/lib/shared-markdown.ts`、`checks/lib/module-specifiers.ts`。
- **Bad inputs：** 绝对本机路径；超棘轮或 `actual < cap` stale（用 `node checks/rules/code-invariants.ts --print-ratchet` 收紧）；`JSON.stringify` 相等；引擎新文件引 `node:fs` 无 `safe-path.ts`；可空金额 `?? 0`；不可信裸 `{}`；报错直插原始参数；过期或残缺三锁豁免。
- **Proof：** `tests/checks/{code-invariants,bug-circuit-breaker,private-paths}.contract.test.ts`、`tests/checks/module-specifiers.contract.test.ts`、`tests/checks/test-architecture.contract.test.ts`、`gate-negative`。
