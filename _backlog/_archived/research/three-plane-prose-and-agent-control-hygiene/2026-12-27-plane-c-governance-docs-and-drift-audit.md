---
topic: 平面 C（治理文档、AGENTS.md、Agent Notes、Backlog 与门禁锁）实证审计
intent: 对比参考仓定位本仓治理面真实熵增（活跃僵尸、triggers.md 失实行、验证地图与合同内部矛盾、notes/implemented 搬迁路径漂移及 notes/rejected 空白），并盘点全部测试正则锁与 SHA-256 指纹雷区
---

# 平面 C：治理文档、`AGENTS.md`、Agent Notes、Backlog 与门禁锁审计

> 性质：研究原料（100% 只读审计）。基准：`HEAD = b13c084`（`2026-12-27`）。

## 一、全仓三面资产体量总览

| 平面 | 覆盖目录 | 文件数 | 行数 | 字节 | 对 Agent 的加载方式 |
|---|---|---:|---:|---:|---|
| 平面 A · 生产源码 | `packages/*/src/` | 83 | 56,909 | 2,444.2 KB | 按需打开 |
| 平面 A' · 校验/测试/工具/探针 | `tests/` + `checks/` + `tools/` + `probes/` | 281 | 80,815 | 3,720.3 KB | CI/命令触发（平时 0 token） |
| 平面 B · 运行态智能体内容面 | `presets/` + `archetypes/` + 伴生模板 `archetypes/` | 100 | 5,376 | 216.1 KB | persona 常驻；skills/roles 按需 |
| 平面 C · 研发治理与记忆 | 21 份 `AGENTS.md`（根 46L / 5.2 KB）+ `CHARTER`/`README` + `docs/`（28 份，`VERIFICATION.md` 独占 137.1 KB）+ `.agents/skills/`（8 份）+ `notes/`（42 implemented / 0 proposed / 0 rejected）+ 活跃 `_backlog/` | — | — | 根常驻 **5.2 KB**；其余按需 | 根 `AGENTS.md` 每次常驻 |

## 二、为什么本仓**不给根 `AGENTS.md` 瘦身**

参考仓根 `AGENTS.md` 达 14.0 KB / 95 行且存在 3 组同文件重复；而本仓根 [AGENTS.md](../../../../AGENTS.md) 已经压在 **46 行 / 5,370 字节**（远低于 `checks/rules/docs-and-links.ts` 的 70 行 / 8 KiB 硬顶），且核心句式被 4 处机器检查锁定（`docs-and-links.ts:34-47`、`tests/checks/development-charter.test.ts:23-24`、`tests/checks/backlog-lifecycle.contract.test.ts:15-17`、`tests/tools/zero-approval-startup.contract.test.ts:15-24`）。动它收益接近 0、误伤锁的风险极高。真正接近上限的是 `_backlog/AGENTS.md`（**64 行 / 7,523 字节**，距 8 KiB 上限仅剩 669 字节），后续维护须留意勿再往里堆砌细则。

## 三、实锤的治理面僵尸、失实与漂移清单

### 3.1 活跃 Backlog 僵尸与索引漂移（S3a）
1. **`_backlog/research/bug-sweep-2026-12-27/` 已无活跃消费者**：经逐卡核对，`BUG-457..542` 全部 **86 张**（含 W1–W4 的 57 张与第二轮的 29 张，含 W1/W2 唯一旁发现 `US-V8-01 en-locale-check` → 已在 `b13c084` 关为 `BUG-533`）全部已在 `_backlog/_archived/fixed_bugs/`，[_backlog/bugs/](../../../bugs/README.md) 活跃卡为 **0**。整目录可按归档纪律 `git mv` 入 `_backlog/_archived/research/`。
2. **`_backlog/research/README.md:57`**：紧挨 2 行表格下方仍写 `当前有 1 项活跃研究题`。
3. **[_backlog/bugs/README.md](../../../bugs/README.md) `:22, 43`**：仍冻结在第四轮（`2026-12-23`、`545/545`、67 张 `BUG-245–311`），滞后 231 张已修卡与 702 条单测（当前 542 已修 / 1,247 测试；`:12-19` 活跃计数 `0` 与空索引块本身准确）。

### 3.2 [_backlog/triggers.md](../../../triggers.md) 12 行全量审计

| 行号 | 对象 | 裁决 | 证据 |
|---:|---|---|---|
| `:7` | 多公司 / 当前工作区 | **保留（OPEN）** | V0.1 仍为单公司 + `DEALS_DATA_DIR` |
| `:8` | L0 数据入口 | **收窄（STALE）** | 假陈述「Excel `.xlsx` 尚未直读」——Issue 04 已交付 `src/engine/xlsx.ts`；仅保留不受支持的 Excel 特性（合并单元格/隐藏行列/公式求值） |
| `:9` | L1 远程连接器 | **保留（OPEN）** | 真实邮箱/飞书连接器与 prompt-injection 评审仍未落地 |
| `:10` | 周节奏 | **保留（OPEN）** | 尚未替老板创建真实 schedule（`OP-03`） |
| `:11` | 财务与风险口径 | **小更新（OPEN）** | 触发条件有效，但机制已扩展为 `规则.json` + Layer 1 `定制叠加/archetypes/` + 蓝图默认 |
| `:12` | 证据打开原文 | **删除（ZOMBIE）** | 100% 假陈述「尚不能从面板打开真实原文文件」——Issue 03 已交付并在 V9 升级为单层 `v8-drawer-original-view`；点击率指标已在 `:13` 跟踪 |
| `:13` | 采纳与证据指标 | **保留（OPEN）** | 无自动采纳/点击落盘 |
| `:14` | DSH 版本 | **保留（OPEN）** | 绑 `current-dsh.json` 的常驻触发 |
| `:15` | 页面视觉与真实 preset 会话 | **收窄（严禁删除）** | 「没有浏览器控制」已假（已有 CDP + 探针 + 16 条 Charter）；但人工视觉签收（`OP-06`）与真实模型回合（`AR-04`）仍真实未验，必须保留 |
| `:16` | 连接器 Phase B2 | **保留（OPEN）** | 活跃 `等人拍板` issue 消费中 |
| `:17` | 单型与工作流引擎簇深化（Candidate 1） | **小更新（OPEN）** | 触发有效，但 `6 文件 8,839 LOC` 已漂移为 **10,682 LOC**（宜更新或改指活文件清单避免再漂移） |
| `:18` | Node 运行时版本（24.x → 26.x） | **保留（OPEN）** | `b13c084` 新登记 |

### 3.3 `docs/verification/` 与 [ROADMAP.md](../../../../docs/product/ROADMAP.md) 漂移（S3a）
1. [RULE-ENFORCER-MAP.md](../../../../docs/verification/RULE-ENFORCER-MAP.md)：漏列第 12 条 AST 规则 `no-discarded-wait-for-selector`；`:24` 误写 `effectiveFrom: 2026-12-27`（实际 `checks/rules/mistake-classes.json:3` 为 `2026-12-26`，24 canonical + 135 legacyAliases 准确）；`:28` 误写 `6 旅程索引`（实际 [FEATURE-MAP.md](../../../../docs/verification/FEATURE-MAP.md) 有 **7 条** `J1–J7`）。
2. `docs/verification/README.md`：`:11` `FEATURE-MAP.md` 误写 `6 条`（实为 7 条）；`:16` 第二轮报告仍写 `27 张 P1（BUG-514–540）`（收口共关闭 29 张 `BUG-514–542`）。
3. [E2E-ASSET-MAP.md](../../../../docs/verification/E2E-ASSET-MAP.md) `:21`：`probes/e2e/` 仍记 `5028` 行且漏列 `replay-identity.ts`；实际为 **8 文件 / 5,988 行**（偏差 +960L）。该漂移被 `tests/probes/e2e-toolkit.unit.test.ts:583-584` 的静默 `continue` 掩盖（单单元格写了 7 个加数而目录链接只有 1 个，`Number(...)` 变 `NaN` 后跳过）。
4. `docs/verification/VERIFICATION.md:5-7`：缺失第二轮（`BUG-514..542`，`activeBugs 27→0`）收口日志条目。
5. [ROADMAP.md](../../../../docs/product/ROADMAP.md)：`:7` 日期停留在 `2026-12-26`；`:14` 保留过时 `2026-12-17` 过程句；`:39` 把已交付归档的 `01`/`08` 留在「尚未交付」下。

### 3.4 合同文档内部自相矛盾（S3b，需「文档合同」授权 + 指纹同步）
1. [ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md)：`:66`（V9「资料与规程」，浅色顶栏）与 `:115`（V7.2「资料与配置中心」，深色隔离顶栏 `.dbt-studio-topbar`）自相矛盾；`:102`（`四条不可换的边界` #2 仍声称「本地文件写入只有 `<root>/快照/`」）与 `:67`/`:133`（owner-only `POST /deals-butler/archetype-override` 写 `定制叠加/`）自相矛盾（绕过了 `hunt-doc-fixes.contract.test.ts:94` 的负向正则）。
2. [OPERATIONS.md](../../../../docs/operations/OPERATIONS.md)：`:43` 仍残留 V6 旧标签（`规则与血缘`/`业务规则口径`/`常用资料接入`/`双视角配置舱`）；`:115` 写 `probe:firefox-link`「停在 403 forbidden」与 `:27`/`:142` 的 same-origin bootstrap 直达首屏矛盾。**防误伤提醒**：修改时必须保留 `BUG-045`（`hunt-doc-fixes.contract.test.ts:35-42`）与 `tests/probes/page-diagnostics.unit.test.ts:93-103` 的 8 条正则断言！

### 3.5 `notes/implemented/` 搬迁路径漂移与 `notes/rejected/` 空白
- [notes/implemented/AGENTS.md](../../../../notes/implemented/AGENTS.md) 明确要求：路径、名字、默认值等事实变更须同步更新（不追加变更日志、不改写决定本身与历史里程碑战果）。
- 实测存在 **21 处旧扁平路径（跨 10 篇 implemented Note）**，例如 `tools/harness.ts`、`tools/harness-inherit-policy.ts`、`tools/default-model-inherit.ts`、`tools/export-overlay.ts`、`tools/build-dist.ts`、`probes/overlay-dump-smoke.ts`、`probes/v2-page-e2e.ts`、`probes/connector-live-e2e.ts`、`probes/behavior-eval-archetype-comparison.ts`、`checks/agent-notes.ts`、`checks/contract-map.ts`、`checks/backlog.ts`，以及 `2026-12-17-xlsx-reader-boundary.md:19` 中已删的 `tests/helpers/xlsx.ts`，和 `2026-12-22-test-and-performance-architecture-v3.md:32` 中 `15` 个旧测试白名单（实际为 **22** 个）。
- **`ARCHIVED_MOVED_PATHS` 零误报干跑实测**：拿 `checks/lib/shared-markdown.ts:44-69` 现有闭集干跑全部活跃 `docs/`（排除 `VERIFICATION.md`）与 `notes/implemented/`，命中 **12 处真阳性、0 误报**；另识别出 **5 个漏列旧扁平路径**（`checks/agent-notes.ts`、`checks/backlog.ts`、`tools/harness-inherit-policy.ts`、`tools/default-model-inherit.ts`、`probes/behavior-eval-archetype-comparison.ts`），补入该闭集即可零误报全封死全部 21 处搬迁路径回潮。
- `2026-12-23-stop-recurring-bugs-v4.md` 中 `1,328 → 1,270` 与 `54 项` 属于历史交付战果，**禁止改写成当前数值**，仅可加活源指针。
- `notes/rejected/` 当前为 **0 篇**（仅 [notes/rejected/AGENTS.md](../../../../notes/rejected/AGENTS.md)）：为此新增 L2 入链门禁属 YAGNI（拒之），但在 S4 写入本仓首篇高信号 `notes/rejected/process/` 负知识 Note 并在活文档挂 1 行入链价值极高。

## 四、编辑雷区与机器锁全表

| 受锁文件 | 机器锁来源 | 变更要求 |
|---|---|---|
| `DATA-CONTRACT.md` / `EVIDENCE.md` / `ARCHITECTURE.md` / `OPERATIONS.md` | [CONTRACT-TEST-MAP.md](../../../../docs/verification/CONTRACT-TEST-MAP.md) SHA-256 指纹 + `hunt-doc-fixes` / `page-diagnostics` / `weekly-rhythm` / `dsh-version` 正则锁 | 需用户授权（文档合同），同变更重算指纹并复跑全部锁测试 |
| 任意仓内代码/文档/Note/Backlog | [current-verification.json](../../../../docs/verification/current-verification.json) `sourceDigest` | 落地收口时跑 `pnpm check:full` 并刷新 `sourceDigest` 与计数 |
| `AGENTS.md` / `deals-run/SKILL.md` | `docs-and-links.ts` + `development-charter` + `backlog-lifecycle` + `zero-approval-startup` + `page-diagnostics` | 保持不动（除非另有明确需求） |
| `E2E-ASSET-MAP.md` | `tests/probes/e2e-toolkit.unit.test.ts:575-593`（≥10 项行数校验） | 同步修掉 `:583-584` 静默跳过 `probes/e2e/` 的漏洞 |
| `BEHAVIOR-EVAL-PROTOCOL.md` | `checks/rules/behavior-eval-evidence.ts:190-204` | 必列全部 `SCENARIO_IDS` 反引号 ID，禁 `8/8` / `6 核心场景 + 2 负向控制` |
| `ROADMAP.md` | `checks/rules/docs-and-links.ts:158-174` | 保留 `活跃 backlog 中 \`待落地\` 卡为 N 张` 精确字面 |
| `checks/verify.ts` / `REQUIRED_*` / `checks/gate-negative.ts` / 新 L2 规则 | [AUTHORIZATION.md](../../../../docs/operations/AUTHORIZATION.md) 门禁合同边界 | **必须先获用户明确授权** |
