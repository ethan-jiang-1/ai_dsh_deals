---
topic: 平面 A（传统生产源码、注释、豁免与 L2 棘轮）实证审计
intent: 定量盘点 packages/*/src/、checks/、tools/、probes/、tests/ 的注释密度、BUG-NNN 外键、坏 JSDoc、L2 门禁自缺陷与 2027-01-31 棘轮悬崖，确定本仓不照搬批量删注释并精准定位真病灶
---

# 平面 A：传统生产源码、注释、豁免与 L2 棘轮实证审计

> 性质：研究原料（100% 只读审计）。基准：`HEAD = b13c084`（`2026-12-27`）。

## 一、宏观注释与抑制基线（`git ls-files` 全量 AST 扫描）

| 范围 | 文件数 | 总行数 | 注释行（占比） | JSDoc 行（占比） | `//` 行内注（占比） | `BUG-NNN` | `Round`/`Wave` | 抑制指令 | `allow-*` 三锁豁免 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `packages/*/src/` | 83 | 56,826–56,909 | 1,690 纯注（2.97%，含 10 行尾注 = 2.99%） | 1,172（2.06%，275 块，占注释 69.3%） | 470（0.83%） | 70 处（62 唯一 ID） | 0 / 0（Phase 3） | **0** | **0** |
| `checks/` | 21 | 7,792 | 224（2.87%） | 162（2.08%） | 62（0.80%） | 2 | 0 / 1 | **0** | **0** |
| `tools/` | 20 | 4,517 | 188（4.16%） | 165（3.65%） | 23（0.51%） | 2 | 0 / 0 | **0** | **0** |
| `probes/` | 40 | 16,243 | 653（4.02%） | 510（3.14%） | 143（0.88%） | 6 | 0 / 1 | **0** | **0** |
| `tests/` | 179 | 51,216 | 950（1.85%） | 88（0.17%） | 853（1.67%） | 952（493 唯一 ID） | 10 / 7 | **0** | **0** |

> 说明：早期粗扫把尾注与 `packages/dsh-deals-companion-template/src/index.ts` 口径混算为 1,642 行（2.89%）与 63 处 `BUG-NNN`；经独立 Red Team A 复核补齐为 **1,690 纯注释行（2.97%，+10 行尾注 = 2.99%）** 与 **70 处 `BUG-NNN`（62 个唯一 ID）**。另 `checks/` 与 `tests/` 中仅存在用于测试门禁自身的字面量夹具字符串，无真实抑制指令。

### 1.1 最近 30 个触及 `packages/*/src/` 的真实提交增量

| 指标 | 实测值 | 结论 |
|---|---:|---|
| 新增代码行 / 新增注释行 | +18,496 / +551（**2.89%**） | 与存量完全持平，无 AI 废话膨胀 |
| 新增 `BUG-NNN` 注释 | 50 处 | 几乎全部包裹安全、时序或跨模块不变量 |
| 新增 `@ts-*` / `eslint-disable` / `oxlint-disable` | **0 条** | 已被 L2 `no-ts-suppression` 零容忍封死 |
| 新增 `// allow-<rule>:` 临时豁免 | **0 条** | 三锁纪律保持零豁免债 |
| 新增 `Round-N` / `Wave-N` / `Phase-N` | 3 处 | 增量极低 |

### 1.2 死代码注释与无牙护身符核验

- **注释掉的死代码**：正则初筛命中 `packages/dsh-deals-butler/src/client/connector-model.ts:1607` 与 `src/engine/session-matter-core.ts:202`，人工逐行核查确认均为自然语言契约句（误报），**实际为 0 处**。
- **无牙护身符（`IMPORTANT` / `DO NOT REMOVE` / `HACK` / `WORKAROUND` / `FIXME` / `XXX` / `TEMP`）**：正则初筛命中 `src/engine/archetype-override-store.ts:15`（`staged temp-write` 描述原子写临时文件），人工核查确认为误报，**实际为 0 处**。
- **62 个唯一 `BUG-NNN` 外键核验**：全部 62 个 ID 均存在于 `_backlog/_archived/fixed_bugs/`（**0 个悬空引用**）。热点集中在 `client/connector-model.ts`（18）、`client/session-desk-view.ts`（8）、`engine/deal-economics-core.ts`（7），几乎全部记录极易被后续 Fresh Agent 误“简化”的高价值不变量：如 `useSyncExternalStore` 引用稳定性（`BUG-382`）、融资扣减顺序（`BUG-251`）、并发开关串行化（`BUG-408`）、DSH `0.3.0-rc.4` wire contract（`BUG-364/368/446`）。**结论：严禁批量或顺手剥除 `BUG-NNN`，严禁新增注释词法门禁。**

## 二、实锤的真实平面 A 缺陷（可确定性修复）

### 2.1 `src/engine/` 中遗留自 `.mjs` → `.ts` 迁移的失真 / 错位 / 复述型 JSDoc

`packages/dsh-deals-butler/src/engine/` 中存在 32 块旧式 `@param/@returns` JSDoc（分布于 `csv.ts`、`dates.ts`、`money.ts`、`scan.ts`、`snapshot.ts`、`table-specs.ts`、`values.ts`），经逐块核查筛出 **11 块确凿坏 JSDoc**：

1. **事实撒谎（1 块）**：`packages/dsh-deals-butler/src/engine/snapshot.ts:192-195` 仍写着 `"This is the only write in V0.1 and stays inside <data>/快照/"` —— 自 V7.2（`2026-12-24`）起 owner-only `POST /deals-butler/archetype-override` 与 `/reset` 已写入 `<dataDir>/定制叠加/archetypes/`（`BUG-355` 修了文档，漏了 `snapshot.ts:194`）。
2. **错位挂载（1 块）**：`packages/dsh-deals-butler/src/engine/scan.ts:10-15` 把 `/** ... @param {string} rootDir */` 错贴在 `export interface ScanOptions` 上，而非 `runScan()`。
3. **与 TS 签名矛盾（5 块）**：`packages/dsh-deals-butler/src/engine/dates.ts:20-23, 68-71, 96-99, 114-119, 127-131` 均注明 `@param {string}`，实际 TS 签名为 `unknown`。
4. **纯复述签名（4 块）**：`packages/dsh-deals-butler/src/engine/csv.ts:10-12`（`constructor(message: string)` 上的 `@param {string} message`）与 `money.ts:151, 156, 161`（三处 `/** @param {unknown} value */`）。

### 2.2 L2 门禁自缺陷与脆性变异雷区

1. **`checks/rules/code-invariants.ts:53-61` Rule #12 漏入 `ZERO_TOLERANCE_RULES`**：
   - `no-discarded-wait-for-selector` 在 `INVARIANT_RULE_IDS`（`:29`）注册，且在 `:1091` 发射 `zeroTolerance: true` finding，但**漏入 `ZERO_TOLERANCE_RULES`（`:53-61`）**。
   - **已实测验证的三重后果**：① `node checks/rules/code-invariants.ts --print-ratchet` 输出多余空键 `"no-discarded-wait-for-selector": {}`（与 `checks/rules/code-invariants-ratchet.json` 脱节）；② `verifyCodeInvariants`（`:1255-1262`）无法拒绝有人给该规则添加棘轮豁免上限；③ 一旦命中违规，会被 `:1246`（零容忍）与 `:1280`（超上限 0）双重报错。
2. **`checks/gate-negative.ts:114` 硬编码 `"max": 36,` 脆性变异**：
   - 该变异用字面量 `text.replace('"max": 36,', '"max": 37,')` 修改棘轮基线；全文件只有 `checks/gate-negative.ts` 自己恰好是 `"max": 36`。任何清理把 `gate-negative.ts` 的显式 `any` 从 36 降到 < 36，都会当场炸掉 `pnpm gate:negative`（报错 `mutation did not change checks/rules/code-invariants-ratchet.json`）。

### 2.3 三重集中过期悬崖（已实跑复现）

| 到期日 | 距离基准日 | 载体 | 规模与实测结果 |
|---|---:|---|---|
| **`2027-01-10`** | **14 天** | [behavior-eval-current.json](../../../../docs/verification/behavior-eval-current.json) `:5` | 过期后 `checks/rules/behavior-eval-evidence.ts:144` 直接令 `pnpm verify` 变红 |
| **`2027-01-31`** | **35 天** | `checks/rules/code-invariants-ratchet.json` | 全部 **69 条 / 884 项** 同步到期（实跑 `CODE_INVARIANTS_TODAY=2027-02-01 node checks/rules/code-invariants.ts` exit `1`，**`69 problem(s)`**）。细拆：`no-new-explicit-any` 40 文件 / 814（`src/client/` 495、`checks/` 141 [`backlog.ts` 65、`gate-negative.ts` 36、`contract-map.ts` 28、`agent-notes.ts` 11、`hygiene.ts` 1]、`probes/` 138、`tools/` 56、`src/engine/` 0）；`no-raw-fs-without-containment` 7 文件 / 25；`no-plain-object-untrusted-dict` 12 文件 / 24；`no-raw-arg-in-error` 10 文件 / 21 |
| **`2027-02-28`** | **63 天** | `checks/rules/test-architecture.ts:37-65` | `LEGACY_BATCH_NAMED_TEST_FILES` 共 **22 个** 白名单测试文件同步到期 |

另附实证旁发现：`checks/rules/test-architecture.ts:74` 的 `BATCH_TEST_NAME_RE = /^(?:bugfix|hunt\d*|repro|v\d+|wave\d+|phase\d+)(?:-|\.)/` 只锚定文件名前缀，已被中缀命名绕过（`tests/client/e2e-hunt-known-bugs.client.test.ts`、`tests/engine/e2e-hunt-known-bugs.contract.test.ts`、`tests/engine/workflow-wave2-hardening.contract.test.ts`）。`tests/` 中含 952 处 `BUG-NNN` 引用（493 唯一）及数十处 `Round N` / `Wave N` 标题注释。

## 三、平面 A 处置结论

- **坚决不做**：不剥除 `packages/*/src/` 中 70 处 `BUG-NNN` 外键；不做全仓注释大扫荡；不新增注释正则 Lint 门禁。
- **纳入 S2（立即修复）**：① 修正上述 11 块确凿坏 JSDoc（重点是 `snapshot.ts:194` 事实撒谎、`scan.ts:10-15` 错位、`dates.ts` 5 块签名矛盾、`csv.ts`/`money.ts` 4 块纯复述）；② 修复 `code-invariants.ts:53-61` 将 `no-discarded-wait-for-selector` 补入 `ZERO_TOLERANCE_RULES`；③ 修复 `gate-negative.ts:114` 改用正则匹配（消除 `"max": 36,` 脆性炸弹）并补负控。
- **单列后续轨（不塞进本次小切片）**：`2027-01-31` 棘轮悬崖按风险分层拆债——先清 **70 项非 `any` 安全/边界棘轮**（`25 raw-fs` + `24 untrusted-dict` + `21 raw-arg`）与 `checks/` 141 `any`，再分批处理 `src/client/` 495 `any`，禁止盲目批量推迟 `expires`。
