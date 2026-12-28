---
status: 已结
opened: 2026-12-28
---

# What & Eval 工程重置 Wave 4：深模块试点 `ledger/`、结构化消息码消解 117 处中文正则与会话单源 Store

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [What & Eval 工程重置 Agent Note](../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)

**授权：** 用户 2026-12-28 明确授权推进五波工程重置方案；严守零改 `presets/deals.patch.yml`、零外部运行时依赖。依赖：Blocked by [Wave 3（已结）](2026-12-28-03-what-and-eval-wave-3-policy-and-workflow-deep-modules.md)。

**问题与期望结果：** 见 [卷一 §一/三/四](../research/what-and-eval-engineering-reset/2026-12-28-codebase-graph-hotspots-and-bug-forensics.md)。① **Pilot 3 `src/engine/ledger/`**：统一商机/合同/回款解析与规范实体 ID（终结 `overview`/`deal-board`/`health` 3 处重复与 `BUG-523` 空 `contractId` 语义分歧），并预埋 V0.2 PDF `EvidenceLocator` 判别联合类型；② **引擎结构化 `{ code, params }` 载荷**：逐步替换引擎硬编码中文短语，彻底删除 **14 个非 locale 客户端文件中的 117 处脆弱中文正则反译点**（Expand → Migrate → Contract）；③ **`src/client/session-store/`**：统一以 `sessionId + snapshotVersion` 为键，彻底移除 `BUG-535` 残留的无归属全局 `focusAnchorId` 单槽，并收敛减少 `client-hooks.ts` 假 Hook 依赖。
**当前情况：** 117 处正则反译位置、3 处商机重复循环与 `focusAnchorId` 残留行号已全盘锁定。
**未决问题：** 无。
**下一步：** Wave 3 闭环后按 Expand → Migrate → Contract 推进。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 严格保留既有中文 UI 展示与英文零中文泄漏门禁，以及 `src/client/` 浏览器安全传递约束。

## 方案与取舍

- `src/engine/ledger/`：根目录 `index.ts` 暴露 `loadWorkspaceLedger()`、`computeLedgerSignature()`、`EvidenceLocator`；私有解析与规范化拆入 `lib/`（≤800L）。
- 结构化消息码采用 Expand（引擎保留兼容字段同时输出 `{ code, params }`）→ Migrate（客户端改查 `locales.ts` 表）→ Contract（清零 117 处中文正则反译点）。
- `src/client/session-store/`：仅保留按会话归属的状态；彻底删除无标签全局 `focusAnchorId` 兼容槽（迁移极少数旧调用点）。
- **Out of Scope：** 实际 PDF 二进制解析实现（属 V0.2 M3）、`probes/behavior-eval/` Eval v2（Wave 5）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `module-boundaries.ts` Rules 8–10 咬合 `ledger/` 与 `session-store/`；`cross-exit-cash-invariants` 验证空 `contractId` 等语义一致 |
| 状态 | A→B 会话切换零焦点残留；同 `asOf` 快照刷新凭 `snapshotVersion` 正确失效缓存 |
| 边界 | 重复 ID、空合同 ID、英文模式下改写引擎中文文案零回退中文 |
| 多出口 | `overview` / `deal-board` / `health` 共用唯一 `ledger/` 实体解析 |
| 信任边界 | `EvidenceLocator` 保持防路径穿越与符号链接约束 |
| 漂移 | 同步 `docs/design/DATA-CONTRACT.md`、`EVIDENCE.md`、`ARCHITECTURE.md` 与 `CONTRACT-TEST-MAP.md` |

## 真实面

- `pnpm probe:page`、`pnpm probe:page:states`、`pnpm probe:v2`、`pnpm probe:invariants`（含 EN 界面与会话切换真 Chrome 验证）。

## 验收标准

1. `src/engine/ledger/index.ts` 与 `src/client/session-store/index.ts` 过 `module-boundaries.ts` Rules 8–10；3 处重复商机解析收敛为单源；`EvidenceLocator` 联合类型就绪。
2. 14 个非 locale 客户端文件的 117 处中文正则反译点清零（改引擎中文文案，EN 界面零中文泄漏）。
3. `focusAnchorId` 无归属全局单槽彻底删除，A→B 会话隔离测试全绿。
4. Fresh-Context `Spec ∥ Standards` 双轴审查通过，`pnpm check:full` 退出 0。

## 落地记录

开工：2026-12-28。收口：2026-12-28。范围：Pilot 3 `packages/dsh-deals-butler/src/engine/ledger/`（3 入口无环 DAG `contract/io/index` + 7 个 `lib/*.ts`，统一商机解析、保留 `BUG-523` 口径 B、不动点 `relatedEntityIds`、V0.2 `EvidenceLocator` 判别联合与 fail-closed 校验）、`src/engine/i18n-codes.ts` 结构化 `{ code, params }`（清零全部 14+1 个非 locale 客户端文件的 175 处中文反译，新增 Rule 8 `no-client-chinese-reverse-translator` 与 EN 篡改证明测）、`src/client/session-store/`（按 `(sessionId, snapshotVersion, scope)` 隔离，彻底删除全局 `focusAnchorId`/`focusAnchorOwner`，新增 `requestHomeReveal`/`consumeHomeReveal`）。零改 `presets/deals.patch.yml`、`~/.dsh`、`_backlog/_archived/fixed_bugs/`。

- **Pilot 3 (`src/engine/ledger/`)**：`contract.ts`（浏览器安全，0 `node:*`）、`io.ts`（底层读表/证据，绝不引 `l1`/`snapshot`/`remote-cache`）、`index.ts`（门面 `loadWorkspaceLedger`/`computeLedgerSignature`）及 7 个 `lib/*.ts`（全部 ≤598L）；迁移 17 个 `src/` 与 27 个 `tests/` 调用方并删除扁平 `data.ts`/`records.ts`/`evidence.ts`/`ledger-signature.ts`（已登记 `checks/lib/shared-markdown.ts` `ARCHIVED_MOVED_PATHS`）；`overview.ts`/`health.ts`/`deal-board.ts` 共享 `summarizeOpportunityRecords`（修 `deal-board` 静默丢弃重复商机 unknown）；`entity-identity.ts` 改不动点 `while (grew)` 闭包；`evidence-locator.ts` 校验 `typeof rec.file === 'string'` 并拒绝穿越/NUL/绝路/`page < 1`/非 http(s)/软链 `.pdf`/`pdf-page`。
- **结构化 i18n 与 Rule 8**：Expand → Migrate → Contract 保留引擎旧中文字段兼容，补齐 `*Code`/`*Message`/`assumptionMessages`/`locatorMeta`/`sourceCode`/`structuredFields`/`overlayApplied`（修 `home.ts` `normalizeHealthForBoard` 转发缺失、`evidence.ts` `tableFieldCodeFromHeader` 优先级、`sandbox-view.ts` 与 `session-desk-view.ts` `verdictToCode` EN 泄漏）；清空全部 14+1 个非 locale 客户端文件 175 处中文反译；`checks/rules/client-contracts.ts` 新增并加固 Rule 8 `no-client-chinese-reverse-translator`（8 规则 122 文件全绿），接入 `checks/gate-negative.ts` 与 `tests/checks/client-contracts.contract.test.ts`（8/8 变异）。
- **会话单源 Store (`src/client/session-store/`)**：删除全局 `focusAnchorId`/`focusAnchorOwner`，`sessions[sid]` 严格按 `(sessionId, snapshotVersion, scope)` 隔离，`computeSnapshotVersion` 每次提交递增；`cockpit-dock.ts` 全部 5 处 `setRightbarSubView` 透传 `sessionId` 且读取端改为 `store.rightbarSubViewForSession(sessionId)`；新增纯 Node `tests/client/session-store.client.test.ts`（7/7，零 `client-hooks.ts`/`hookReact`/`mount`）。
- **文档与经验内化**：同步 `docs/design/{DATA-CONTRACT,EVIDENCE,ARCHITECTURE}.md`、`CONTRACT-TEST-MAP.md` SHA-256 指纹、`FEATURE-MAP.md`、`RULE-ENFORCER-MAP.md` 与 3 篇历史架构 Note；经验已内化至 `src/engine/AGENTS.md`、`src/client/AGENTS.md`、`CODING_STANDARDS.md` 与活体架构 Note。
- **逐条验收结果**：
  1. `ledger/` 与 `session-store/` 入口 + Rules 4/8–10 + 商机单源 + `EvidenceLocator`：**pass**（`module-boundaries.ts` 0 环 / 61 client 模块，`ledger-single-owner.contract.test.ts` 含 fail-closed 与 `BUG-523` 全绿）。
  2. 14+1 非 locale 客户端文件中文反译清零 + EN 篡改证明测：**pass**（`client-contracts` 8 规则 122 文件 ok；`en-locale-and-a11y-contracts.client.test.ts` 7/7 含 `DealBriefDrawer` 与 `LineageCardView` 零 CJK）。
  3. 删除全局 `focusAnchorId` 单槽 + A→B 隔离 + `snapshotVersion` 失效：**pass**（`session-store.client.test.ts` 7/7，`focus-anchor-session-isolation.client.test.ts` 全绿）。
  4. Fresh-Context 双轴审查与全量验证：**pass**（Standards `bb6b4720` ∥ Spec `3191fcc9` 终审均 `PASS`；`pnpm check:full` 随收口单次实跑退出 0）。
- **未验证边界**：V0.2 M3 实际 PDF 二进制解析器尚未实现（`pdf-page` 当前 fail-closed 返回 `EVIDENCE_KIND_UNSUPPORTED`）；在线双厂商模型 `behavior-eval` `pass^3` 为 `unverified`；真人视觉/可用性签收保留 `human-pending`。

审查：通过 — Standards (bb6b4720-450a-4254-8ad3-b527be95ed43) ∥ Spec (3191fcc9-16ba-41c2-a6d6-b3bcec202ede)

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/i18n-codes.ts",
    "packages/dsh-deals-butler/src/engine/ledger/contract.ts",
    "packages/dsh-deals-butler/src/engine/ledger/io.ts",
    "packages/dsh-deals-butler/src/engine/ledger/index.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/client/session-store/index.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "checks/rules/client-contracts.ts",
    "checks/rules/module-boundaries.ts",
    "checks/gate-negative.ts",
    "tests/client/session-store.client.test.ts",
    "tests/client/en-locale-and-a11y-contracts.client.test.ts",
    "tests/engine/ledger-single-owner.contract.test.ts",
    "tests/checks/client-contracts.contract.test.ts",
    "notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md"
  ],
  "criteria": [
    { "criterion": "ledger/ 与 session-store/ 过 Rules 8-10，3 处重复商机解析收敛，EvidenceLocator 联合就绪", "result": "pass", "evidence": "module-boundaries ok (0 cycles, 61 client modules); ledger-single-owner.contract.test.ts pass (BUG-523 + fail-closed)" },
    { "criterion": "14+1 非 locale 客户端文件中文反译清零，改引擎中文文案 EN 零泄漏", "result": "pass", "evidence": "client-contracts ok (8 rules, 122 files); en-locale-and-a11y-contracts.client.test.ts 7/7 pass" },
    { "criterion": "彻底删除全局 focusAnchorId 单槽，A->B 隔离与 snapshotVersion 失效全绿", "result": "pass", "evidence": "session-store.client.test.ts 7/7 pass; cockpit-dock rightbarSubViewForSession + 5 call sites pass" },
    { "criterion": "Fresh-Context Spec || Standards 双轴审查通过且 pnpm check:full 退出 0", "result": "pass", "evidence": "Standards bb6b4720 PASS || Spec 3191fcc9 PASS; pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "V0.2 M3 PDF 二进制解析器尚未实现（pdf-page 当前 fail-closed 返回 EVIDENCE_KIND_UNSUPPORTED）",
    "在线双厂商 behavior-eval pass^3 仍为 unverified",
    "真人视觉与最终可用性签收（human-pending）"
  ]
}
```

## 反例走查

- **日期**：2026-12-28
- **执行者**：独立双轴审查（Standards `bb6b4720-450a-4254-8ad3-b527be95ed43` ∥ Spec `3191fcc9-16ba-41c2-a6d6-b3bcec202ede`）
- **命令**：`node checks/rules/module-boundaries.ts`、`node checks/rules/client-contracts.ts`、`node checks/rules/code-invariants.ts`、`node --test` 定向套件、`pnpm check:full`
- **结果**：双轴终审均 `PASS`（0 P0 / 0 P1）；静态门禁 14/14 + 8/8 + 0 环全绿；`pnpm check:full` 随收口退出 0
- **发现**：首轮与复审共揪出并修复真缺陷——`entity-identity.ts` 单遍链接漏关联、`home.ts` 丢失 `sourceCode`/`locatorMeta`/`structuredFields`、`evidence.ts` `canonicalField` 掩盖 `tableFieldCodeFromHeader`（`商机ID`）、`sandbox-view.ts`/`session-desk-view.ts` EN 报价草稿泄漏中文、`cockpit-dock.ts` 漏读 `rightbarSubViewForSession` 及 5 处 `setRightbarSubView` 漏传 `sessionId`、`evidence-locator.ts` 非字符串 `file` 校验、Rule 8 加固与单测、文档旧路径清理
- **未覆盖**：V0.2 实际 PDF 解析、在线模型实跑、真人视觉签收；非阻断残留（Rule 8 数组接收方、`pendingSeedPrompts` 兼容镜像、`isEvidenceLocator` 清理）留作后续可选优化

## 关闭条件

全部验收标准通过、双轴审查闭环、`pnpm check:full` 退出 0 并归档本卡。
