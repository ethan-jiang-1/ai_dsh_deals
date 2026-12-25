# checks/ · 质量门禁

`checks/` 是判断面：会拦住变更的机器门禁住在这里。它不启动服务、不修改业务数据、也不替代真实浏览器/模型会话验证。

| 文件 | 作用 |
|---|---|
| [verify.ts](verify.ts) | 仓库布局、YAML patch 真解析（devDependency `yaml`）、bundle、preset、skills 源目录/frontmatter、`.agents/skills` dev skills、根 `AGENTS.md` 行数/大小、必备子目录 `AGENTS.md`、ROADMAP 当前阶段的 `待落地` 计数、locale、依赖边界、只接受 TypeScript 源文件、新测试文件名 type 段、文档链接、Agent Notes、backlog、被跟踪文件卫生 |
| [contract-map.ts](contract-map.ts) | 检查 [合同—测试追踪账](../docs/verification/CONTRACT-TEST-MAP.md) 的条款级 anchor、断言/未覆盖原因、边界台账证据、合同指纹；复跑命令必须解析到真实 package.json script 或存在的 `node --test` 目标；只证明账的形状，不证明语义充分性 |
| [hygiene.ts](hygiene.ts) | 检查 `git ls-files` 里没有被强制加入的 `node_modules`/`.pnpm-store`/`runtime` 非 README/日志/凭据/生成物；非 git 目录跳过 |
| [private-paths.ts](private-paths.ts) | TS 源里的 `/Users/<name>/`、`/home/<name>/` 等开发者 home 绝对路径；只放行 `boss`/`user`/`example`/`Shared` 合成夹具和 `/Applications` 可选 Chrome 候选；报错点名 `resolveInstalledDshPackageDir()`（`tools/dsh-install.ts`） |
| [agent-notes.ts](agent-notes.ts) | Agent Note 生命周期、目录、头部和章节检查 |
| [backlog.ts](backlog.ts) | backlog 形状、状态、索引链接、必修方法（含 `backlog-sweep`）与活跃 issue 索引表镜像、活跃 bug 索引只能链接活跃卡、`待落地` 的 `## 落地记录`、`已结` 的 `json issue-evidence`/`审查：`、bug 的 `修复就绪` 章节/`授权：`、`fix-evidence`、`已修` 的 `审查：`、BUG 取号 |
| [module-specifiers.ts](module-specifiers.ts) | 基于 `typescript@5.9.3` AST 的模块说明符扫描（静态 import/export、动态 import、拼接/括号、require、`process.getBuiltinModule` 解构与 `createRequire` 别名），忽略字符串/注释假阳性 |
| [shared-fs.ts](shared-fs.ts) | 仓内共享文件遍历器（统一 `GENERATED_LIB_RE` 跳过生成 `lib/`、保留 `src/lib` 与 `tests/lib`） |
| [shared-markdown.ts](shared-markdown.ts) | 共享 CommonMark 代码围栏状态机（兼容 `` ``` `` 与 `~~~`、行内多反引号免疫） |
| [code-invariants.ts](code-invariants.ts) | 6 条 AST 代码不变量门禁（显式 `any`、`JSON.stringify` 相等、引擎裸 `fs`、可空金额强转、不可信裸 `{}` 字典、报错直插原始参数），配只降不升棘轮 [code-invariants-ratchet.json](code-invariants-ratchet.json)、AI-Friendly 报错与三锁豁免（`--print-ratchet` 输出基线） |
| [test-architecture.ts](test-architecture.ts) | 测试架构 3.0 单一规则源：封禁 `tests/repro` / `_backlog/repro` / `_backlog/bugs/_repro`、基于 `typescript@5.9.3` AST 校验 `knownBug('BUG-NNN')` 仅绑定活跃 bug 卡（涵盖别名、解构、重导出、类型断言、可选链、`.call`/`.apply`、动态导入与拼接静态 ID）、禁止新建 `bugfix`/`hunt`/`repro`/`vN` 批次命名测试文件（闭集白名单豁免既有历史文件） |
| [verification-current.ts](verification-current.ts) | 当前验证记录 freshness：`docs/verification/current-verification.json` 的 `sourceDigest` 必须覆盖当前源码/测试/门禁/探针/配置/文档/notes/agent skills/_backlog 文本/.gitignore（仅排除记录自身）；记录还带可由 verify 复核的 counts（tests/pass/fail/xfail/bugs/activeBugs/notes/issues/methods/contractRows/testFiles）。`--print` 输出当前 digest |
| [l4-evidence.ts](l4-evidence.ts) | L4 证据 freshness：对 model-visible 触发面算 `triggerDigest`，与 `docs/verification/l4-current.json` 对比；`verified` 记录必须有 8/8 pass^3、≥3 trials、零超时/error/input-required 和原始 transcript 审阅说明；`unverified` 必须写原因。`--print-digest` 输出当前 digest |
| [gate-negative.ts](gate-negative.ts) | 在临时副本里变异 ROADMAP 计数、根 AGENTS 行数、外部 import（含模板字面量动态 import）、agent-instructions 挂载、合同账 anchor/指纹/无证据条款/不存在的 pnpm script、issue 逃逸面硬门、`check:runtime` 接线（含 `probe:dsh-contract` 与 CI fail-open），并验证遗留 JS 源文件、无 type 段测试、禁用 `tests/repro/`、新批次命名测试、归档卡残留 `knownBug()`（含表达式/常量 ID）、非归档文档死链（含引用式定义）会被拒绝（需先 `pnpm install`；启动时经 `tools/cpu-budget.ts` 幂等降优先级为 `nice 10` 并对 `node --test` 施加并发上限）；backlog/notes 反例在 `tests/checks/` 用合成夹具 |

入口来自根 `package.json`：`pnpm verify`、`pnpm notes:verify`、`pnpm backlog:verify`、`pnpm gate:negative`；日常完整本地门禁用 `pnpm check`（typecheck + test + verify + gate-negative）。首次运行先 `pnpm install` 取 TypeScript、YAML 与 React/ReactDOM 依赖。本目录只做静态/源目录检查，不跑安装后的真实 harness；真实 preset/skill/工具发现由 [`pnpm probe:harness`](../probes/README.md) 负责，页面渲染由 [`pnpm probe:page`](../probes/README.md) 负责。

门禁/验收合同变更（`REQUIRED_*`、状态闭集、`required` 列表、`pnpm check` 组成）需要用户明确授权；改门禁先补正反例。本目录的接口变更要同步根 [AGENTS.md](../AGENTS.md) 与 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md)。

## 判据形状（2026-12-19 防逃逸门禁）

### 合同—测试追踪账

- **Authority：** [CONTRACT-TEST-MAP.md](../docs/verification/CONTRACT-TEST-MAP.md) 的 `## 条款账`、`## 边界输入台账` 与 `## 合同指纹`；owner = `checks/contract-map.ts`。
- **Readers：** `checks/verify.ts` 调用 `verifyContractTestMap`；`tests/checks/contract-map.contract.test.ts`；`gate-negative`。
- **Bad inputs：** 缺 `## 条款账`；条款 ID 重复；anchor 没有 `#`；anchor 在合同里找不到标题；没有 tests/probes/checks 链接、没有复跑命令、也没有「未覆盖 + 原因」；复跑命令引用的 pnpm/npm script 不在 package.json、`node --test` 目标不存在；边界台账行没有证据；四份合同任一未覆盖；少于 12 条；指纹块缺失/非法 JSON/与合同正文 SHA-256 不一致。
- **Legacy exit：** 无历史豁免；本表的 17 行已升为 21 条条款级 anchor，四份合同指纹由当前正文重新计算。
- **Proof：** `tests/checks/contract-map.contract.test.ts`（10 个：1 个基线 + 9 个反例）；`gate-negative` 的 anchor 不存在、合同改了不更新指纹、无证据条款、不存在的 pnpm script 4 个变异。

### issue 逃逸面与反例走查

- **Authority：** [_backlog/AGENTS.md](../_backlog/AGENTS.md)、[issues/README.md](../_backlog/issues/README.md) 与 [escape-surface 方法](../_backlog/methods/escape-surface.md)。
- **Readers：** `checks/backlog.ts` 的 `verifyIssueCard`；`tests/checks/backlog.test.ts`；`gate-negative`。
- **Bad inputs：** `opened ≥ 2026-12-19` 的已结 issue 卡（不论 `类型`）缺 `## 逃逸面清单`（六格）或 `## 反例走查`（执行者/命令/结果/发现/未覆盖）；把章节塞进代码围栏也算缺；纯文档/形状卡须写「不适用 — 理由」。
- **Legacy exit：** `opened < 2026-12-19` 的旧卡豁免（不重写历史卡）。
- **Proof：** `tests/checks/backlog.test.ts` 的缺项/六格/必填字段/补齐各例；`gate-negative` 的合成已结 Task 卡缺项变异（证明不按类型字面豁免）。

### issue 真实面字段门（2026-12-25）

- **Authority：** [_backlog/issues/README.md](../_backlog/issues/README.md) 的模板与 `checks/backlog.ts` 的 `verifyIssueCard`。
- **Readers：** `pnpm verify`、`tests/checks/backlog.test.ts`、`gate-negative`。
- **Bad inputs：** `opened ≥ 2026-12-25` 的 issue 卡（任何状态）缺 `## 真实面` 或该节为空（塞进代码围栏也算缺）。
- **Legacy exit：** `opened < 2026-12-25` 的旧卡豁免（不重写历史卡）。
- **Proof：** `tests/checks/backlog.test.ts` 的缺节/补节两例；`gate-negative` 的合成 `推敲中` 卡缺节变异。只证形状，不证该 probe 真跑过。

### 非 demo 页面状态门

- **Authority：** `package.json` 的 `check:runtime` → `probe:page:states` → [probes/page-states.ts](../probes/page-states.ts)；fixture 来自 [probes/page-inspect.ts](../probes/page-inspect.ts)。
- **Readers：** `pnpm check:runtime`；`tests/checks/page-states.contract.test.ts`；`gate-negative`；既有 SSR/bugfix 测试。
- **Bad inputs：** `empty-dir` 缺「还没有读到生意数据」；`imperfect-reality` 缺滞后/外部源/2,450,000 或出现「演示数据」；`check:runtime` 漏掉 `probe:dsh-contract`/`probe:page:states` 等任一 required probe；CI 的 `check:full` 行带 `|| true` 等 fail-open 后缀；`missing-opportunities` / `missing-quotes` 的快照 oracle 被删（`tests/engine/page-state-data-oracle.contract.test.ts`）。
- **Legacy exit：** 旧 `probe:page` 的 demo 路径保留；新门只加不减，失败仍 fail loud。
- **Proof：** `node probes/page-states.ts` 真实隔离 harness/页面通过（2026-12-25 起 2 个 fixture）；`tests/engine/page-state-data-oracle.contract.test.ts` 承接 missing-opportunities / missing-quotes 的快照级 oracle；`tests/checks/page-states.contract.test.ts`（required probe 闭集 + CI 整行锚定 + 快照 oracle 存在）；`gate-negative` 的 `check:runtime` 去 `probe:page:states` / 去 `probe:dsh-contract` / CI fail-open 变异。

### 变异矩阵

| 变异 | 期望门禁 | 证明 |
|---|---|---|
| anchor 改成不存在的标题 | `verify` 红（找不到标题） | `gate-negative` |
| 合同正文变更但不更新指纹 | `verify` 红（合同指纹不匹配） | `gate-negative` |
| 条款既无证据也无未覆盖原因 | `verify` 红 | `gate-negative` |
| `check:runtime` 不再接 `probe:page:states` | page-states 接线测试红 | `gate-negative` |
| `check:runtime` 不再接 `probe:dsh-contract` | page-states 接线测试红 | `gate-negative` |
| CI `run: pnpm check:full || true` | page-states 接线测试红 | `gate-negative` |
| 合同账命令证据换成不存在的 pnpm script | `verify` 红（不存在的 pnpm script） | `gate-negative` + `tests/checks/contract-map.contract.test.ts` |
| 模板字面量动态 import 未声明外部模块 | `verify` 红（未声明的外部模块） | `gate-negative` + `tests/checks/module-specifiers.test.ts` |
| 表达式形式/常量 ID 的过期 `knownBug()` | `verify` 红（不在活跃区） | `gate-negative` + `tests/checks/test-architecture.contract.test.ts` |
| 文档引用式死链 | `verify` 红（本地链接不存在） | `gate-negative` |
| 已结 issue 卡缺逃逸面/反例走查（Task 也一样） | `verify` 红 | `gate-negative` |
| `opened ≥ 2026-12-25` 的 issue 缺 `## 真实面` | `verify` 红 | `gate-negative` + `tests/checks/backlog.test.ts` |
| 删掉 `quotesTableRead` 状态分支 | 既有 BUG-011 测试红 | 手动负控，记录在 issue |
| 新建 `tests/repro/` 或批次命名新测试 | `verify` 红 | `gate-negative` + `tests/checks/test-architecture.contract.test.ts` |
| 已归档 bug 残留 `knownBug()` | `verify` 红 | `gate-negative` + `tests/checks/test-architecture.contract.test.ts` |
| 非归档文档链接已退役 `tests/repro/` | `verify` 红 | `gate-negative` |

### 测试架构 3.0 门禁（2026-12-22）

- **Authority：** `checks/test-architecture.ts`（被 `checks/verify.ts` 与 `tools/bugs.ts` 共用）。
- **Readers：** `pnpm verify`、`pnpm bug:archive`、`pnpm bug:stats`、`tests/checks/test-architecture.contract.test.ts`、`gate-negative`。
- **Bad inputs：** 存在 `tests/repro` / `_backlog/repro` / `_backlog/bugs/_repro`；`tests/` 或 `probes/` 残留非活跃卡的 `knownBug(...)`（任意表达式位置、同文件 const 字面量 ID；无法静态解析的 ID 也红）；新建 `bugfix`/`hunt`/`repro`/`vN` 批次命名测试文件；非归档文档链接 `tests/repro/`；活跃或新归档卡把 `tests/repro/` 写入 `fix-evidence.guard.path`。
- **Legacy exit：** 既有 15 个批次命名测试文件列入闭集白名单；`_backlog/_archived/` 中不可变历史文档的 `tests/repro/` 链接及 14 张历史卡（`BUG-066`、`BUG-078`–`085`、`BUG-087`–`091`）的 `guard.path` 仅在归档区豁免。
- **Proof：** `tests/checks/test-architecture.contract.test.ts`（4 项）+ `gate-negative` 新增 5 条变异。

### 当前验证 freshness 门（2026-12-22）

- **Authority：** `docs/verification/current-verification.json` 的 `schema` / `command` / `exit` / `verifiedAt` / `sourceDigest` / `counts`；owner = `checks/verification-current.ts`。
- **Readers：** `checks/verify.ts`、`pnpm verification:digest`、`tests/checks/verification-current.contract.test.ts`、`gate-negative`。
- **Bad inputs：** 文件缺失、JSON 畸形、schema 不足 2、非 `pnpm check:full`、`exit` 非 0、`verifiedAt` 非日期、digest 非 64 位十六进制、digest 与当前 code/tests/tools/checks/probes/benchmarks/config/docs/notes/.agents/_backlog 文本/.gitignore 不一致（记录自身除外）；counts 缺字段、tests ≠ pass+fail、exit=0 但 fail>0、tests 小于当前 `tests/*.test.ts` 数、activeBugs/notes/issues/bugs/methods/contractRows/testFiles/xfail 与当前实测不一致。
- **Legacy exit：** 无；历史 `VERIFICATION.md` 段落不参与 freshness，活跃区只认这一份机器可读记录。
- **Proof：** `tests/checks/verification-current.contract.test.ts`（改源码、README、污染 counts 后拒绝旧记录）；`gate-negative` 的 digest 变异；`pnpm verification:digest` 为更新入口。`tests/pass/fail/gateNegative` 仍由执行者报告的 run summary 提供，gate 只核对内部一致性与可重算的 counts。

### 本机绝对路径门（2026-12-25）

- **Authority：** `checks/private-paths.ts`；owner 是 `checks/verify.ts` 的 `verifyPrivateHostPaths(ROOT)`。
- **Readers：** `pnpm verify`、`tests/checks/private-paths.contract.test.ts`、`gate-negative`。
- **Bad inputs：** TS 源中的 `/Users/<real-name>/`、`/home/<real-name>/` 或 Windows 用户目录；放行 `boss`/`user`/`example`/`Shared` 合成夹具、`/tmp` 与 `/Applications` Chrome 候选。报错点名 `resolveInstalledDshPackageDir()`（`tools/dsh-install.ts`）。
- **Legacy exit：** 无；历史 `/Users/bowhead` 引用已清除，合成 `/Users/boss` 保留为夹具。
- **Proof：** `tests/checks/private-paths.contract.test.ts` 的拒绝/放行/当前仓库三例；`gate-negative` 的私路变异。

### 棘轮必须收紧到实际值（2026-12-25）

- **Authority：** `checks/code-invariants.ts` 的 `no-new-explicit-any` 上限比较；`checks/code-invariants-ratchet.json` 是唯一基线。
- **Readers：** `pnpm verify`、`node checks/code-invariants.ts`、`tests/checks/code-invariants.contract.test.ts`。
- **Bad inputs：** `actual > cap` 仍拒绝；`actual < cap` 也算 stale（必须运行 `node checks/code-invariants.ts --print-ratchet` 提交收紧后的基线）；零容忍规则保留非空棘轮仍拒绝。
- **Legacy exit：** 无；本次把 2 个空位（`gate-negative.ts` 37→36、`build-dist.ts` 13→12）收紧，总数 1124→1122。
- **Proof：** `tests/checks/code-invariants.contract.test.ts` 新增 stale 反例；`gate-negative` 的新增 any 变异仍红。

### L4 证据 freshness 门（2026-12-25）

- **Authority：** `checks/l4-evidence.ts`；触发面 owner 是 `computeL4TriggerDigest()`；记录 owner 是 `docs/verification/l4-current.json`。
- **Readers：** `pnpm verify`、`pnpm l4:digest`、`pnpm l4:evidence`、`tests/checks/l4-evidence.contract.test.ts`。
- **Bad inputs：** 缺记录；`triggerDigest` 与当前 preset/archetypes/src/tools/guard-policy/L4 探针不一致；`status: verified` 但没有 8/8 pass^3、trials<3、超时/error/input-required，或缺 `rawTranscriptAudit`；`status: unverified` 没有 `unverifiedReason`。`unverified` 是显式 U，不伪装成 green。
- **Legacy exit：** 无；2026-12-23 的旧 pass^2 不得冒充当前证据。
- **Proof：** `tests/checks/l4-evidence.contract.test.ts` 的缺记录、digest 漂移、部分 pass、trials<3、unverified 反例；当前记录为 `unverified`（无模型凭据）。

## 判据形状（2026-12-23 防逃逸 4.0 Wave 1）

- **Authority：** `typescript@5.9.3` AST、`checks/code-invariants.ts`、`checks/code-invariants-ratchet.json`、`checks/shared-fs.ts`、`checks/shared-markdown.ts` 与 `checks/backlog.ts`。
- **Readers：** `checks/verify.ts`、`checks/gate-negative.ts`、`tools/bugs.ts`、`tests/checks/`。
- **Bad inputs：** 解构 `getBuiltinModule` / 拼接或括号动态 `import`；`(knownBug as any)` / 可选链 / `.call` / 动态导入 / 拼接 ID 的过期 `knownBug()`；新增显式 `any`；`JSON.stringify` 相等比较；引擎新文件引 `node:fs` 无 `safe-path.ts`；金额/毛利 `?? 0` 套格式化函数或超棘轮；不可信边界模块裸 `{}` 动态键字典；安全/CLI 校验报错直插原始参数；格式残缺或过期的三锁豁免；`opened >= 2026-12-23` 新卡缺少 `mistakeClass`/`leverageLayer` 或落 L3–L5 缺 `whyHigherLayerFailed`。
- **Legacy exit：** 存量按精确文件锁定于 `code-invariants-ratchet.json`（只降不升）；`opened < 2026-12-23` 历史 bug 卡豁免新 `fix-evidence` 字段。
- **Proof：** `tests/checks/{code-invariants,bug-circuit-breaker}.contract.test.ts`、`tests/checks/module-specifiers.test.ts`、`tests/checks/test-architecture.contract.test.ts` 与 `gate-negative` 新增 6 条变异。

| 变异 | 期望门禁 | 证明 |
|---|---|---|
| client 解构 `process.getBuiltinModule('node:fs')` | `verify` 红（client 禁引 `node:`） | `gate-negative` + `module-specifiers.test.ts` |
| `(knownBug as any)('BUG-025', ...)` | `verify` 红（不在活跃区） | `gate-negative` + `test-architecture.contract.test.ts` |
| 新增 1 处显式 `any` | `verify` 红（`no-new-explicit-any` 超棘轮） | `gate-negative` + `code-invariants.contract.test.ts` |
| 新增 `JSON.stringify(a) === JSON.stringify(b)` | `verify` 红（`no-json-stringify-equality`） | `gate-negative` + `code-invariants.contract.test.ts` |
| 引擎新增文件引 `node:fs` 无 `safe-path.ts` | `verify` 红（`no-raw-fs-without-containment`） | `gate-negative` + `code-invariants.contract.test.ts` |
| 过期三锁豁免 `expires: 2020-01-01` | `verify` 红（三锁豁免已过期） | `gate-negative` + `code-invariants.contract.test.ts` |
