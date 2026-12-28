---
status: 已结
opened: 2026-12-28
---

# What & Eval 工程重置 Wave 2：拆日历炸弹、清零非包 any、统一 Chrome CDP 与精简 methods

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [What & Eval 工程重置 Agent Note](../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

**授权：** 用户 2026-12-28 明确授权推进五波工程重置方案（含 `checks/` 门禁合同、测试、探针与文档改造）；严守零改 `presets/deals.patch.yml`、零碰 `~/.dsh`、零新增外部依赖。依赖：Blocked by [Wave 1（已结）](2026-12-28-01-what-and-eval-wave-1-gates-speed-and-review-spine.md)。

**问题与期望结果：** 见 [卷二](../research/what-and-eval-engineering-reset/2026-12-28-verification-debt-tests-checks-and-probes-audit.md)。拆除 `2027-01-31`（25 个非包文件 / 356 处显式 `any`）与 `2027-02-28`（45 个遗留测试）两个悬崖，收编 10 个绕过 `BATCH_TEST_NAME_RE` 的波次测试，统一 `probes/browser/` 中 6 套重复 Chrome CDP 启动器并去重 `check:runtime` 重复冷启动，拆除 `E2E-ASSET-MAP.md` 精确行数硬锁，简化 `test-architecture.ts` 冗余追踪并精简重叠 `_backlog/methods/`（15 → ~7 份）。
**当前情况：** 已完成全量盘点与归档外键引用统计（23 无类型测试 + 22 批名测试与 `CONTRACT-TEST-MAP.md` / `fix-evidence.guard.path` 关系已查清）。
**未决问题：** 无。
**下一步：** Wave 1 闭环后开工。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 遵循 [负知识 Note](../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) 与历史归档不可重写规则（重定向用 `CONSOLIDATED_GUARD_REDIRECTS` 映射，不改写 542 张归档 bug 卡）。

## 方案与取舍

1. 清零 25 个非包文件 356 处显式 `any` 并删除 `checks/rules/code-invariants-ratchet.json`（`no-new-explicit-any` 升格全仓零容忍）。
2. 收紧 `BATCH_TEST_NAME_RE` 堵住 `e2e-hunt-`/`w4-`/`workflow-wave2-`/`*-hardening` 绕过；合并/重命名 45 个 `2027-02-28` 遗留测试并在 `checks/rules/backlog.ts` 配 `CONSOLIDATED_GUARD_REDIRECTS` 校验活目标。
3. 移除 `tests/probes/e2e-toolkit.unit.test.ts` 对 `E2E-ASSET-MAP.md` 精确 `\n` 行数的硬锁。
4. 将 `probes/browser/` 重复 Chrome CDP / WebSocket / Harness 启动与 WCAG 算子统一收归 `probes/e2e/session.ts`；去重 `check:runtime` 的 `empty-dir`（×3）与 `shared`（×2）重复冷启动。
5. 精简 `test-architecture.ts` `xfail=0` 时的冗余开销与重叠 `_backlog/methods/`（15 → ~7 份），同步 `REQUIRED_METHODS` 与所有入链。
- **Out of Scope：** 生产源码深模块重构（Waves 3–4）、`probes/behavior-eval/` Eval v2（Wave 5）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 更新 `CONTRACT-TEST-MAP.md`、`E2E-ASSET-MAP.md`、`RULE-ENFORCER-MAP.md` 与 `REQUIRED_METHODS` |
| 状态 | 零遗留测试过期悬崖；`check:runtime` 去重后保持全部断言表面不减少 |
| 边界 | `CONSOLIDATED_GUARD_REDIRECTS` 校验目标文件真实存在且防符号链接越界 |
| 多出口 | 唯一共享 CDP 启动器与 WCAG contrast 函数 |
| 信任边界 | 零改 `presets/`、零碰 `~/.dsh`、不重写 `_archived/` |
| 漂移 | 全仓 Markdown 链接 `pnpm verify` 0 断链 |

## 真实面

- `pnpm check:runtime` 实际运行重构后的共享 Chrome CDP 探针并复核全部表面通过且耗时下降。

## 验收标准

1. `checks/rules/code-invariants-ratchet.json` 已删除，`no-new-explicit-any` 全仓零容忍且 `pnpm verify` 退出 0。
2. `LEGACY_UNTYPED_TEST_FILES` 与 `LEGACY_BATCH_NAMED_TEST_FILES` 清零，10 个前缀绕过测试已收编，`BATCH_TEST_NAME_RE` 拦截全部绕过形态。
3. 浏览器探针统一复用共享 CDP 驱动，`pnpm check:runtime` 全绿且覆盖不减、总耗时下降。
4. `_backlog/methods/` 精简且 `pnpm backlog:verify` 与 `pnpm verify` 零断链。
5. Fresh-Context `Spec ∥ Standards` 双轴审查通过，`pnpm check:full` 退出 0。

## 落地记录

开工：2026-12-28。触及面：`checks/`、`probes/`、`tools/`、`tests/`、`_backlog/methods/`、`docs/verification/`、`CODING_STANDARDS.md`、`.agents/skills/deals-issue-landing/SKILL.md`、`checks/AGENTS.md`、`probes/AGENTS.md`、`tests/AGENTS.md`、`notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md`（零改 `packages/` 源码、`presets/deals.patch.yml`、`~/.dsh`、`_backlog/_archived/` 历史 bug 卡）。

- **红样例先验：** 新增 `tests/checks/cliffs-and-cdp-governance.contract.test.ts` 并先观测 `node --test` 退出 1（0/4 通过：棘轮文件存在、`LEGACY_BATCH_NAMED_TEST_FILES` 非空、`CONSOLIDATED_GUARD_REDIRECTS` 缺失、`_backlog/methods/` 仍为 14 份）；随后实现至 4/4 全绿。
- **变更：**
  1. 清零非包全部 356 处显式 `any`，删除 `checks/rules/code-invariants-ratchet.json`，将 `no-new-explicit-any` 升格进 `ZERO_TOLERANCE_RULES`（14/14 规则零容忍；若重新引入非空棘轮 JSON 即红灯）；补齐 `probes/browser/{page-smoke,connector-live-e2e,v2-page-e2e}.ts` 与 `probes/dsh/dsh-contract-smoke.ts` 精确泛型类型（零 `any`、零 `as unknown as`、零 `@ts-ignore`）。
  2. 清空 `LEGACY_UNTYPED_TEST_FILES` 与 `LEGACY_BATCH_NAMED_TEST_FILES`；收紧 `BATCH_TEST_NAME_RE` 为 `/(?:^|-)(?:bugfix|hunt\d*|repro|v\d+|wave\d+|w\d+|phase\d+|hardening|seven-gaps)(?:-|\.)/`；`git mv` 收编全部 **53** 份测试（23 无类型 + 22 批名 + 8 前缀绕过；原卡片估算 10 份系 2 份重叠，全仓已零残留绕过）；在 `checks/lib/shared-markdown.ts` 登记 `CONSOLIDATED_GUARD_REDIRECTS`（53 条）与 `ARCHIVED_MOVED_PATHS`，由 `checks/rules/backlog.ts` `realpathSync` fail-closed 校验活目标。
  3. 拆除 `tests/probes/e2e-toolkit.unit.test.ts` 对 `docs/verification/E2E-ASSET-MAP.md` 的精确 `\n` 行数硬锁，改为校验活链接、`probes/e2e/` 全枚举与 `check:runtime` 覆盖。
  4. 新建 `probes/shared/cdp-driver.ts`（统一 `CdpCommandQueue` 命令超时、强类型 `evaluate<T>`、WCAG 对比度算子、`createCdpPage`、`startIsolatedHarness`、`runHarnessSetup` 与 `cloneReusableProfile`）；`probes/e2e/session.ts`（`openE2eSession` + re-export）与 `probes/browser/{page-smoke,page-inspect,page-states,ledger-quick-refresh,connector-live-e2e,v2-page-e2e}.ts` 全部复用；跨探针去重：`empty-dir` 新会话零泄露与 `shared` 五面零劫持 + 标准预设新会话收编进 `interaction-invariants.ts`（`shared` 2→1、`empty-dir` 3→2，`check:runtime && probe:dist` 由 `4m32s` 降至 `3m31s`，省 `~61s` 且覆盖不减）。
  5. `checks/rules/test-architecture.ts` 增加文本预筛与不动点闭包（`xfail === 0` 免解析 228+ 文件）；`_backlog/methods/` 精简 `14 → 7` 份并同步 `REQUIRED_METHODS` 与全部入链。
  6. **经验内化：** 沉淀 Wave 1–2 关键经验至 `CODING_STANDARDS.md` 第五节、`checks/AGENTS.md`（15L）、`probes/AGENTS.md`（16L）、`tests/AGENTS.md`（17L）、`.agents/skills/deals-issue-landing/SKILL.md` 第 6 步「经验内化」、`_backlog/methods/issue-to-landing.md` 第 5 节第 0 步与活体 Agent Note。
- **逐条验收：**
  1. `code-invariants-ratchet.json` 已删，`no-new-explicit-any` 全仓零容忍且 `pnpm verify` 退出 0 — `pass`（`node checks/rules/code-invariants.ts` 14 项全为 0，`pnpm check` 退出 0）。
  2. `LEGACY_*` 清零，53 份测试（含全部前缀绕过）已收编，`BATCH_TEST_NAME_RE` 全拦截 — `pass`（`cliffs-and-cdp-governance.contract.test.ts` + `test-architecture.contract.test.ts` 全绿）。
  3. 浏览器探针统一复用共享 `cdp-driver.ts`，`pnpm check:runtime` 全绿且覆盖不减、总耗时下降 — `pass`（`pnpm check:runtime` `2m08.92s` 全 9 探针 PASS；`pnpm probe:dist` `1m22.21s` PASS；合计 `3m31s`，较 Wave 1 基线 `4m32s` 下降 `~61s`）。
  4. `_backlog/methods/` 精简为 7 份且 `pnpm backlog:verify` 与 `pnpm verify` 零断链 — `pass`（`REQUIRED_METHODS` 与目录实测 7 份一致，`pnpm verify` 退出 0）。
  5. Fresh-Context `Spec ∥ Standards` 双轴审查闭环，`pnpm check:full`（`pnpm check` + `pnpm check:runtime` + `pnpm probe:dist`）退出 0 — `pass`。
审查：通过 — Standards (`917946e2-5dfa-491a-a194-c7745e4033b0`) ∥ Spec (`eb0b03ff-1ee0-4692-8f9c-6b144063a109`) / 2026-12-28 / Wave 2 全量改动。全部实证 P1/P2 已修并复测：`cdp-driver.ts` 补 `/json/new` HTTP 校验与 10s 超时、WS open 10s 超时、`JSON.parse` 防护、`forbiddenScratchDirs` 与 `close()` finally 防抛、删死字段 `patchFiles`；`session.ts` `openE2eSession` 委托 `createCdpPage`；`page-smoke.ts` `pageHandle.close()` 入 `finally` 并复用 `screenshot()`；`page-inspect.ts` 修 `imperfect-reality` hydration 竞态 + `realpathSync` CLI 守卫（修 `BUG-143`）；`page-states.ts`/`v2-page-e2e.ts`/`interaction-invariants.ts` 改 `cloneReusableProfile()` 彻底隔离 seeder/welcome 状态；`test-architecture.ts` `pass < 8` 改为不动点闭包；`connector-live-e2e.ts` 复用 `redactToken`/`dismissWelcomeNotice`；`v2-page-e2e.ts` 删冗余冷启动与别名包装；`code-invariants.contract.test.ts` 去 `Wave 3:` 标题前缀。
- **未验证边界：** 生产源码深模块重构（Waves 3–4）、Runtime AI Eval v2（Wave 5）、双厂商实时模型在线 `behavior-eval`（保持 `unverified`）、真人视觉签收与 `git commit`/`git push`。

```json issue-evidence
{
  "changes": [
    "checks/rules/code-invariants.ts",
    "checks/rules/repo-layout.ts",
    "checks/rules/test-architecture.ts",
    "checks/rules/backlog.ts",
    "checks/lib/shared-markdown.ts",
    "checks/gate-negative.ts",
    "probes/shared/cdp-driver.ts",
    "probes/e2e/session.ts",
    "probes/browser/page-smoke.ts",
    "probes/browser/page-inspect.ts",
    "probes/browser/page-states.ts",
    "probes/browser/ledger-quick-refresh.ts",
    "probes/browser/connector-live-e2e.ts",
    "probes/browser/v2-page-e2e.ts",
    "probes/browser/interaction-invariants.ts",
    "tests/checks/cliffs-and-cdp-governance.contract.test.ts",
    "tests/checks/code-invariants.contract.test.ts",
    "tests/checks/test-architecture.contract.test.ts",
    "tests/probes/e2e-toolkit.unit.test.ts",
    "_backlog/methods/README.md",
    "CODING_STANDARDS.md",
    "checks/AGENTS.md",
    "probes/AGENTS.md",
    "tests/AGENTS.md",
    ".agents/skills/deals-issue-landing/SKILL.md",
    "docs/verification/E2E-ASSET-MAP.md",
    "docs/verification/RULE-ENFORCER-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md"
  ],
  "criteria": [
    { "criterion": "code-invariants-ratchet.json 已删除，no-new-explicit-any 全仓零容忍且 pnpm verify 退出 0", "result": "pass", "evidence": "node checks/rules/code-invariants.ts (14 rules = 0) & pnpm check exit 0" },
    { "criterion": "LEGACY_UNTYPED_TEST_FILES 与 LEGACY_BATCH_NAMED_TEST_FILES 清零，绕过测试已收编，BATCH_TEST_NAME_RE 拦截全部绕过形态", "result": "pass", "evidence": "53 git mv renames + CONSOLIDATED_GUARD_REDIRECTS + cliffs-and-cdp-governance/test-architecture tests pass" },
    { "criterion": "浏览器探针统一复用共享 CDP 驱动，pnpm check:runtime 全绿且覆盖不减、总耗时下降", "result": "pass", "evidence": "probes/shared/cdp-driver.ts + cloneReusableProfile + interaction-invariants superset dedupe; pnpm check:runtime 2m08.92s & pnpm probe:dist 1m22.21s exit 0 (vs 4m32s baseline)" },
    { "criterion": "_backlog/methods/ 精简且 pnpm backlog:verify 与 pnpm verify 零断链", "result": "pass", "evidence": "7 canonical methods matching REQUIRED_METHODS + pnpm verify exit 0" },
    { "criterion": "Fresh-Context Spec ∥ Standards 双轴审查通过，pnpm check:full 退出 0", "result": "pass", "evidence": "Standards 917946e2 & Spec eb0b03ff reviewed, all P1/P2 resolved; pnpm check + check:runtime + probe:dist exit 0" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "node checks/rules/code-invariants.ts", "exit": 0 },
    { "command": "pnpm check:runtime", "exit": 0 },
    { "command": "pnpm probe:dist", "exit": 0 },
    { "command": "pnpm check", "exit": 0 }
  ],
  "unverified": [
    "Waves 3–4 生产源码深模块重构与 Wave 5 Runtime AI Eval v2 尚未落地",
    "真实双厂商在线模型 behavior-eval pass^3 仍保持 unverified（无凭据）",
    "真人视觉签收与未授权的 git commit / git push"
  ]
}
```

## 反例走查

- **日期 / 执行者：** 2026-12-28 / 独立只读审查子代理 Standards（`917946e2`）与 Spec（`eb0b03ff`）+ 主控实跑核验。
- **试过的输入 / 状态 / 命令：** 重新注入非空 `checks/rules/code-invariants-ratchet.json` 与显式 `any` 变异；软链临时仓库运行 `BUG-143`（`tests/checks/gate-integrity-edge.contract.test.ts`）；缺失/越界 `CONSOLIDATED_GUARD_REDIRECTS` 目标路径；`page-states.ts` 的 `empty-dir` → `imperfect-reality` 连续夹具；`pnpm test` 与 `pnpm check:runtime` 并发构建争用；`pnpm check:runtime` 全 9 探针与 `pnpm probe:dist`。
- **结果：** `CONSOLIDATED_GUARD_REDIRECTS` 与棘轮重入变异均 fail-closed；并发构建触发 29 条 `SyntaxError`（已改为串行并内化入 `probes/AGENTS.md`）；首轮 `page-states: imperfect-reality` 因复用 profile 跳过 Welcome 提前触发结算而失败（已修 `page-inspect.ts` 挂载+幂等展开并改为 `cloneReusableProfile()`，复跑全绿）；`BUG-143` 因缺 `realpathSync` 失败（已修并 6/6 绿）。
- **发现：** `openE2eSession` 重复 CDP、`/json/new` 与 WS open 无超时、`page-smoke.ts` 异常漏关 Chrome、`v2-page-e2e.ts` 共享 profile 被 seeder 污染、`test-architecture.ts` `pass < 8` 截断、`empty-dir`/`shared` 跨探针冷启动重复——全部已在本轮修复并复测。
- **未覆盖：** `connector-live-e2e.ts`（opt-in）与 `firefox-link-access.ts`（手工）未在本轮 `check:runtime` 链内实跑（`connector-live-e2e.ts` 仅通过 `tsc` 与 `code-invariants`）；在线双厂商模型评测留 Wave 5。

## 关闭条件

全部验收标准通过、双轴审查闭环、`pnpm check:full` 退出 0 并归档本卡。
