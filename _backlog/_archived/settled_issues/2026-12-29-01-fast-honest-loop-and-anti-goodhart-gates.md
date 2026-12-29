---
status: 已结
opened: 2026-12-29
---

# Wave 0：快闭环、零 Flake 与反 Goodhart 门禁底座

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 持久决定将于 Wave 2 并入 `notes/implemented/architecture/2026-12-29-what-and-eval-root-mechanics-reset.md`（支撑研究：[what-and-eval-root-mechanics-reset](../../research/what-and-eval-root-mechanics-reset/README.md) · [取证总账](../../research/what-and-eval-root-mechanics-reset/2026-12-29-forensic-evidence-ledger.md)）

**问题与期望结果：** Round 4 证明当前门禁和反馈环正在主动制造文书剧场、刷榜和慢速 flake（52/54 提交改 `current-verification.json`、32 次 `unverified` 盖章、29 连跳 `审查：跳过`、B2-6 分片刷榜、`nice +10` 饥饿与 3 次重复 `pnpm build`）。本卡在 Wave 0 一次修好反馈环速度、flake 根因与激励机制，为 Wave 1 三路并行卡铺平高速且诚实的底座。

## 已知与未决

- **Blocked by:** None（Wave 0 — 立即可开，阻塞 Issues 02 / 03 / 04）。
- **授权边界：** 触及 `checks/`、`package.json` 脚本及门禁/验收合同（属根 `AGENTS.md` 操作权限矩阵强授权面）；**执行前须用户明确批准 A1**。不改 `presets/deals.patch.yml`、不碰全局 `~/.dsh`、不新增运行时 npm 依赖。
- **速度预估口径：** 目标耗时（`gate-negative <15s`、`pnpm check <45s`、`pnpm check:full <120s`）为工程预估，实施时必须做同机同命令 Before/After 实测，以实测为准不造假。
- **保留已证伪边界：** 遵守 [2026-12-27 负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)——不剥除有效 `BUG-NNN` 外键、不强砍薄根 `AGENTS.md`、不对 `.ts` 全文扫考场词。

## 方案与取舍

### Behavioral What（`Current -> Desired`）

1. **解除文书盖章税**：
   - `Current`：`verification-current.ts` 硬锁 `counts.{issues,bugs,notes,methods}` 导致每增删 1 张卡必改 `current-verification.json`；`behavior-eval-evidence.ts` 对 `status: "unverified"` 仍强绑 `triggerDigest`，逼出无实质变化的盖章提交；`docs/product/ROADMAP.md` 第 7 行膨胀成 12,377B 单行 53 链接。
   - `Desired`：`verification-current.ts` 仅校验 `sourceDigest` 与实际测试运行计数（`tests`/`pass`/`fail`/`xfail`/`gateNegative`/`testFiles`/`activeBugs`），不再锁死归档总卡数 `issues`/`bugs`/`notes`/`methods`；`behavior-eval-evidence.ts` 仅对 `verified`/`partial`/`failed` 强绑 `triggerDigest`，`unverified` 仅校验合法结构与 `rerunCommand`/`owner`/`unverifiedReason`；精简 `ROADMAP.md` 当前阶段摘要为短列表（不丢历史归档入口）。
2. **修好速度与 6 大 Flake 根因**：
   - `Current`：`tools/test/cpu-budget.ts` 默认把测试/`gate-negative`/`test-teeth` 降级为 `nice +10` + `MAX_TEST_WORKERS=4`；`dist-smoke.ts` 外层 90s 超时套住内层 110s；`archetype-skill-provider.ts` 存在非递归→递归 watcher TOCTOU（`BUG-347`）；`interaction-invariants.ts` / `page-smoke.ts` / `page-inspect.ts` 硬编码等待超时且 `probes/e2e/session.ts` 藏 4 个 `setTimeout`；`pnpm check:full` 跑 3 次相同 `pnpm build`（16 `tsc`）并重复创建 `empty-dir`/`demo` 浏览器会话；`gate-negative.ts` 含冗余 `backlog.ts verify` 子进程、误入 spawn 的用例及 ~55 次无缓存全仓 AST 解析。
   - `Desired`：`cpu-budget.ts` 改为仅显式 `DEALS_LOW_PRIORITY=1` 时降优先级并自适应并发 worker；修复 `dist-smoke.ts` 超时预算倒挂（内层≤外层且 env 可配）；消除 `archetype-skill-provider.ts` watcher TOCTOU（挂载即检测叠加目录并重试/补扫）；浏览器探针超时 env 可配并清除 `probes/e2e/session.ts` 隐藏 `setTimeout`；`pnpm check:full` 单次 `build` 贯穿全链并合并重复的 `empty-dir`/`demo` 冷启动；`gate-negative.ts` 删除冗余基线 spawn 与非 `mustSpawn` 子进程，对只读规则/AST 增加受控缓存（保留模块单例隔离）。
3. **封死 Goodhart 与 29 连跳审查漏洞**：
   - `Current`：`backlog.ts` 对 `审查：通过` 与 `审查：跳过` 一视同仁；`module-boundaries.ts` `ENTRY_EXPORT_BASELINES` 仅点名 15 个分片文件，漏管 4 个宽顶层文件且允许同域重复导出，并遗漏新增子入口的 `browserSafeRoots` 传递安全检查；`client-contracts.ts` 未拦条件 Hook 调用；`test-architecture.ts` 未对 `tests/` 1,734 处 `any`、21 份 `client-hooks`、源码刮取及 `*-regressions*` 设只降不升防线。
   - `Desired`：`backlog.ts` 机械拒绝任何修改 `packages/`/`checks/`/`probes/`/`tools/` 的 `已结` issue 写 `审查：跳过`（仅纯文档/纯记账卡允许跳过并写明理由）；`module-boundaries.ts` 改按**域级总唯一导出集合** + **同域零重复导出** + **覆盖全部顶层公开入口**管控，并补齐所有浏览器安全根；`client-contracts.ts` 新增 `no-conditional-hook-call` 零容忍规则；`test-architecture.ts` 冻结 `tests/` `any` 棘轮（基线 ≤1,734，仅降不升）并拒绝新增 `client-hooks.ts` 依赖或新增 `*-regressions*`/源码刮取测试文件。

### Pre-Agreed Seams（附 1 行权衡）

- `checks/verify.ts`（`runVerify`）与各 `checks/rules/*.ts` 导出函数：能抓全部规则正反例与 `gate-negative` 变异；漏真实运行时行为（由 Wave 1/2 业务测试与 `test:teeth` 兜底）；耗时秒级。
- `tools/test/cpu-budget.ts` + `package.json` `check:full` 编排：同机 Before/After 墙钟实测；漏跨机性能差异。
- `packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts` watcher 接口：通过 `tests/tools/archetype-tools-and-skills.tooling.test.ts` 高并发循环压测验证 TOCTOU 消除；代价极小。

### Out of Scope

- 不修改任何业务算账/政策/工作流/客户端/工具/评测语义（归 Issues 02 / 03 / 04）。
- 不扩充 `checks/test-teeth.ts`（归 Issue 05，需等 Issues 02–04 修完现存缺陷）。
- 不重排 `packages/dsh-deals-butler/src/` 平铺大文件目录（零停摆大搬家）。

### 落地执行计划

1. 先记基线墙钟：`pnpm check`（分段）与 `pnpm check:full`。
2. 逐条先红后绿：`backlog.ts` 拒代码卡 `审查：跳过`、`module-boundaries.ts` 域级唯一导出与重复导出、`client-contracts.ts` `no-conditional-hook-call`、`test-architecture.ts` `tests/` `any` 棘轮与新增禁令、`verification-current.ts` 解耦归档计数、`behavior-eval-evidence.ts` `unverified` 免盖章。
3. 修 `cpu-budget.ts`、`dist-smoke.ts`、watcher TOCTOU、浏览器超时/隐式 `setTimeout`、`check:full` 单次 build 及 `gate-negative.ts` 缓存。
4. 为新增/修改规则补 `gate-negative.ts` 正负变异证咬合；同机复测 `pnpm check` 与 `pnpm check:full` 并记录 Before/After 读数。

## 逃逸面清单

| 逃逸面 | 结论 / 计划证据 |
|---|---|
| 合同 | `checks/rules/*` 变更均同步更新 `RULE-ENFORCER-MAP.md` 与 `gate-negative.ts`；`verified`/`partial`/`failed` 仍强绑 `triggerDigest` |
| 状态 | 确认 AST 缓存不跨变异共享可变状态；模块级单例变异继续保留 `mustSpawn` 子进程隔离 |
| 边界 | `backlog.ts` 区分「仅改文档/记账」与「改 `packages/`/`checks/`/`probes/`/`tools/`」；`module-boundaries` 覆盖域内全部顶层 `.ts` |
| 多出口 | `package.json` `check:full` 仍执行与 CI 相同口径的所有探针与 `probe:dist`，不砍真实覆盖 |
| 信任边界 | 零放宽安全/权限/路径 containment/`hygiene`/`private-paths` 规则；`unverified` 永远不得冒充 `verified` |
| 漂移 | `ROADMAP.md` 第 7 行收敛为短摘要；解除归档总数锁后新增/归档卡片不再误报 `current-verification.json` 过期 |

## 真实面

- `pnpm typecheck`、`pnpm test`、`pnpm verify`、`pnpm gate:negative`、`pnpm check:runtime`、`pnpm probe:dist`（通过 `pnpm check:full` 全量实跑）。
- 针对 `BUG-347` watcher 做 20× 循环加压确认零偶发超时。
- **未验证边界**：不触及在线 LLM 评测与人工视觉审美。

## 验收标准

1. **文书解耦**：新增/归档一张纯文档或纯记账卡（不改代码/配置/契约）后，`pnpm verify` 无需改 `current-verification.json` 即 exit 0；修改 `packages/` 后未更新 `sourceDigest` 仍必红。
2. **`unverified` 免盖章**：`behavior-eval-current.json` 为 `status: "unverified"` 且 `triggerDigest` 与当前代码不同时，`pnpm verify` exit 0；`status: "verified"|"partial"|"failed"` 时 `triggerDigest` 不一致仍必红。
3. **审查跳过硬门**：构造 `已结` issue 且 `issue-evidence.changes` 含 `packages/`/`checks/`/`probes/`/`tools/` 但写 `审查：跳过` → `pnpm backlog:verify` 必红；写 `审查：通过` 或纯文档卡写 `审查：跳过 — 理由` → 绿。
4. **反导出刷榜**：`module-boundaries.ts` 覆盖 `workflow/`/`policy/`/`ledger/` 全部顶层公开 `.ts`（含原漏管的 4 个宽文件）与全部 `browserSafeRoots`；构造同域重复导出或超过域级唯一导出预算必红。
5. **条件 Hook 与测试防线**：`client-contracts.ts` 新增 `no-conditional-hook-call`（实测抓出 `HEAD` 上 `session-desk-view.ts:477` 或等价红样例并经 `gate-negative` 证咬合）；`test-architecture.ts` 拦截新增 `tests/` `any`（>1,734）、新增 `client-hooks.ts` 消费及新增 `*-regressions*` 文件。
6. **提速与零 Flake 实测**：记录同机 Before/After 墙钟（目标 `gate-negative <15s`、`pnpm check <45s`、`pnpm check:full <120s`，若未达标须诚实列出实测读数与剩余瓶颈）；`pnpm check:full` 仅执行 1 次 `pnpm build`；`BUG-347` 20× 循环全绿；`probes/e2e/session.ts` 隐藏 `setTimeout` 清零。
7. **审查与全绿**：Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 未修 P0/P1）；`pnpm check:full` exit 0。

## 落地记录

- 落地日期：2026-12-29（基线 `a1e8f45`，Commit 1）。
- 范围说明：
  - `DOMAIN_EXPORT_BASELINES` 按 Wave 0 冻结边界先将 `maxDupExtra` 锁定为当前实测基线（`workflow: 4`、`policy: 27`、`ledger: 41`，只降不升），消除 72 个重复 re-export 槽的业务迁移按分工交由 Wave 1A（Issue 02）完成。
  - `check:full` 已收敛为单次 `pnpm build` 贯穿全链并保留全部 9 个运行时探针 + `dist-smoke.ts`；`check:runtime` 内部重复的 `empty-dir`/`demo` 冷启动合并延后处理（避免改动探针独立运行语义）。
- 同机 Before / After 实测墙钟（注：共享宿主机高负载 `8 users`）：
  - 基线（`a1e8f45`）：`pnpm typecheck` `4.93s`、`pnpm test` **exit 1** `140.28s`（`nice +10` 饥饿，单测 `44.16s` 超 25s 预算）、`pnpm verify` `8.18s`、`pnpm gate:negative` `80.63s`（106 变异）、合计 `234.02s`。
  - 落地后（`loadavg: 25.03 32.00 31.27`）：`pnpm typecheck` `17.24s`（先前 `loadavg 24` 下，低负载预期 `~4s`）、`pnpm build` `17.42s`、`pnpm test:nobuild` **exit 0** `83.47s`（`1385/1385`，`OfficialConnectorItem` 由 `64.4s`/`44.1s` 降至 `1.21s`）、`pnpm verify` `9.17s`、`pnpm gate:negative` **`52.1s`（112 变异，自早先高负载 12m15s 大幅收敛）**、`interaction-invariants` `35.4s`、`pnpm check:full` **exit 0** `424.60s`（默认超时零放大参数，`dist-smoke` 全绿）。未达预估 `<15s/<45s/<120s` 目标系共享宿主机 `loadavg ~25` 与 `check:runtime` 独立冷启动所致，如实记录。
- `BUG-347` 实测：诊断证实 macOS `fs.watch` 在 `0–100ms` 挂载窗口存在 10% 丢事件（`3/30` 立即丢、`0/30` 100ms 后丢）；补齐中间目录 `定制叠加/` `overlayParentWatchers`（`confineToDirectorySync` + `assertNonSymlinkDirSync`）与 `unref()` 复检定时器（`120ms`/`350ms` + `existsSync` + `ENOENT` 守卫）后，20× 循环 `20/20 PASS` 且 `archetype-registry.contract.test.ts` `6/6 PASS`。
- 禁止改动核对：`git diff a1e8f45 -- AGENTS.md packages/dsh-deals-butler/presets/deals.patch.yml` 为空（零行改动）。

审查：通过 — 两轮独立 Fresh-Context `Spec ∥ Standards` 双轴只读审查：首轮检出 4/6 项真实 P1（`no-conditional-hook-call` 的 `as unknown as`/early-return/否定分支、`code-invariants.ts` 局部扫描棘轮、`module-boundaries.ts` 缓存磁盘解析边、`backlog.ts` 前缀正则豁免与路径绕过、`test-architecture.ts` 正则漏 `require`/wrapper、`archetype-skill-provider.ts` 中间目录 TOCTOU）全部修复；增量复审 Spec 10/11、Standards 9/10 CLOSED，双方唯一残余 P1（`confineToDirectorySync` 在 `try/catch` 外）已收进 `try/catch` 并补 `assertNonSymlinkDirSync` + 单测 `connector-lifecycle-union` 单次 `ts.createProgram`，最终 `pnpm check:full` exit 0（含 `gate-negative` 112/112）。

```json issue-evidence
{
  "changes": [
    "checks/gate-negative.ts",
    "checks/rules/backlog.ts",
    "checks/rules/behavior-eval-evidence.ts",
    "checks/rules/client-contracts.ts",
    "checks/rules/code-invariants.ts",
    "checks/rules/module-boundaries.ts",
    "checks/rules/test-architecture.ts",
    "checks/rules/verification-current.ts",
    "checks/verify.ts",
    "docs/product/ROADMAP.md",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/current-verification.json",
    "package.json",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/tools/archetype-skill-provider.ts",
    "probes/browser/interaction-invariants.ts",
    "probes/browser/page-inspect.ts",
    "probes/browser/page-smoke.ts",
    "probes/dsh/dist-smoke.ts",
    "probes/e2e/session.ts",
    "tests/checks/backlog.contract.test.ts",
    "tests/checks/behavior-eval-evidence.contract.test.ts",
    "tests/checks/client-contracts.contract.test.ts",
    "tests/checks/verification-current.contract.test.ts",
    "tests/client/connector-lifecycle-union.client.test.ts",
    "tests/tools/cpu-budget.tooling.test.ts",
    "tools/test/cpu-budget.ts"
  ],
  "criteria": [
    { "criterion": "AC-1 文书解耦（counts.{issues,bugs,notes,methods} 解耦且 sourceDigest/tests/xfail 仍严检）", "result": "pass", "evidence": "tests/checks/verification-current.contract.test.ts + checks/gate-negative.ts (sourceDigest/counts.xfail)" },
    { "criterion": "AC-2 unverified 免盖章（verified/partial/failed 仍强绑 triggerDigest）", "result": "pass", "evidence": "tests/checks/behavior-eval-evidence.contract.test.ts + checks/gate-negative.ts" },
    { "criterion": "AC-3 审查跳过硬门（代码卡禁跳过、51 文件精确白名单、路径归一化、非空理由）", "result": "pass", "evidence": "tests/checks/backlog.contract.test.ts (25/25) + checks/gate-negative.ts" },
    { "criterion": "AC-4 反导出刷榜（覆盖全部 21 顶层公开 .ts 与 17 浏览器安全根、纯 AST 缓存、域级基线与重复导出拦截）", "result": "pass", "evidence": "checks/rules/module-boundaries.ts + checks/gate-negative.ts (export-width-ratchet & duplicate-domain-reexport)；maxDupExtra 冻结基线 4/27/41 待 Issue 02 清零" },
    { "criterion": "AC-5 条件 Hook 与测试防线（no-conditional-hook-call 零容忍、tests any<=1734、client-hooks<=21 AST 传递追踪、禁新增 regressions）", "result": "pass", "evidence": "tests/checks/client-contracts.contract.test.ts + checks/gate-negative.ts (112/112) + session-desk-view.ts 临时双无条件调用止血" },
    { "criterion": "AC-6 提速与零 Flake 实测（单次 build、BUG-347 20x 全绿、setLocale rAF、记录诚实 Before/After 墙钟）", "result": "pass", "evidence": "BUG-347 20/20 PASS + connector-lifecycle-union 1.21s + pnpm check:full exit 0 (424.60s @ loadavg 25.03)" },
    { "criterion": "AC-7 审查与全绿", "result": "pass", "evidence": "两轮 Fresh-Context Spec ∥ Standards 审查收口（0 未修 P0/P1）+ pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "node --test tests/client/connector-lifecycle-union.client.test.ts", "exit": 0 },
    { "command": "node --test tests/engine/archetype-registry.contract.test.ts", "exit": 0 }
  ],
  "unverified": [
    "在线真实 LLM 行为评测（归 Issue 04 / 无凭据）",
    "人工视觉审美与最终可用性签收",
    "check:runtime 内部重复 empty-dir/demo 冷启动合并（延后处理）",
    "DOMAIN_EXPORT_BASELINES 同域重复导出归零（冻结基线 4/27/41，归 Issue 02 清零）"
  ]
}
```

## 反例走查

- **执行者：** 4 个独立 Fresh-Context 只读 `research` 子代理（首轮 `40310c3b` Spec、`91b07521` Standards；增量复审 `1531251b` Spec、`abdf3533` Standards）。
- **命令：** 全量静态源码审读 + `node -e` 只读复现 + `tests/checks/*.contract.test.ts` + `pnpm check:full`。
- **结果：** 首轮检出 6 类 P1 均已修复，增量复审 Spec 10/11、Standards 9/10 `CLOSED`，唯一残余 P1（`archetype-skill-provider.ts:277` `confineToDirectorySync` 越界/缺失目录抛出）已移入 `try/catch` 并升级为 `assertNonSymlinkDirSync`。
- **发现：** 低风险 P2 留档待后续顺带清理（`backlog.ts` `docs/../packages/` 折叠、`client-contracts.ts` `try`/`for` 块内早退跟踪、`dist-smoke` 最小 10s 极端值夹紧、`module-boundaries.ts` `export * as ns` 计槽）；不阻塞 Wave 0 收口。
- **未覆盖：** 在线模型行为评测、人工视觉审美、低负载机器绝对耗时。

## 关闭条件

- 全部 7 条验收标准均为 `pass` 并附真实命令与退出码（含同机 Before/After 墙钟对比）。
- 独立 Fresh-Context `Spec ∥ Standards` 双轴审查 `审查：通过`，零未修 P0/P1。
- 完成 1 次本地原子提交（不含 `git push`）并归档至 `_backlog/_archived/settled_issues/`。
