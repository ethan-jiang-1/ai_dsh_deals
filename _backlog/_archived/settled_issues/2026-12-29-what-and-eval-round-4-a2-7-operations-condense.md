---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-7：压缩 docs/operations/OPERATIONS.md 运行手册

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2：控制面字节净减 ≥35%）。改 `docs/operations/OPERATIONS.md`；不改其他产品/门禁/依赖。

**问题与期望结果：** `docs/operations/OPERATIONS.md`（30,912B / 170 行）是控制面最大的单一文件之一，重复了 README/DATA-CONTRACT/VERIFICATION 的细节与旧 UI 战史（V8.2 等长段落）；测试只依赖其中的 8 个 `##` 标题 anchor 与少量词（forbidden/Host/Origin、probe:page --url、Firefox、same-origin bootstrap、不要替用户弹出浏览器、由用户自己选择、probe:firefox-link、deals_analyze_deal、missing-quotes/imperfect-reality、三条周节奏时间等）。期望：压成简洁运行手册（保留真实操作、链接、安全边界和全部测试锚点/词），字节大降但语义事实不丢。

**当前情况：** 旧 30,912B → 新 **13,490B（-17,422B，-56.36%）**；保留 `## 安装到 DSH`、`### 首页三问`、`## 每天怎么用`、`## 数据准备与 L0 / L1 / L2`、`## 每周节奏`、`## 验证与开发`、`## 常见问题`、`## 隐私、权限与边界`、`## 卸载与回退` 等 headings 与契约 anchor。读 OPERATIONS 的 7 个测试文件 49/49 绿。

**未决问题：** 无。

**下一步：** verify/test + 双轴 + 收口。

## 已知与未决

- 研究依据：第四轮计划 A2；Round 2 卷三 §2（控制面 248 KiB）。
- 不重复：A2-6 删活跃索引重复归档回顾；本卡压 OPERATIONS 正文。
- 负知识：不删 headings（contract-map anchors 指向它们）；不丢测试所依赖词；不删 `tools/harness` 零审批启动指引；旧 `0.3.0-rc.4` 版本串按 dsh-version 测试回避。

## 方案与取舍

- **Behavioral What：** Current：OPERATIONS 30.9K 重复长段落；Desired：12.3K 简洁运行手册，所有入口/边界/测试锚点保留。
- **Pre-Agreed Seam：** 文档文本；无代码接口。
- **Out of Scope：** 不改 README、DATA-CONTRACT、VERIFICATION、代码；不改测试；不动 links。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 9 个 anchor 标题保留（contract-map OP-01..06 可解析）；8 个测试词集保留 |
| 状态 | 运行手册各节事实（安装/数据目录/周节奏/隐私/卸载）保留，旧长 UI 描述删 |
| 边界 | OPERATIONS 30,912→13,490B；控制面（A2-6 提交 215,690→现 198,446，45 唯一文件；-17,244，-7.99%；累计 247,159→198,446，-48,713，-19.71%） |
| 多出口 | link checker / contract-map / weekly/page/tool 测试均直接验证 |
| 信任边界 | 文档无运行时/安全削弱；owner-only/schedule/只读写边界仍写明 |
| 漂移 | 读 OPERATIONS 的 7 个 contract test 49/49 作为行为锚；以后若删词/标题会红 |

## 真实面

真实面：`pnpm verify`、`node --test` 的 7 个 OPERATIONS 相关测试（49/49）、`pnpm test`、`pnpm check:full`、控制面字节计量。

## 验收标准

1. **AC-1 · 文本事实/锚点保留**：`docs/operations/OPERATIONS.md` 含 9 个原 `##`/`###` anchor 标题；7 个读它的测试文件 49/49 绿；`pnpm verify` 链接/anchor 全绿。
2. **AC-2 · 计量**：OPERATIONS 30,912→13,490B（-17,422）；同口径 45 唯一文件控制面 215,690→198,446B（-17,244，-7.99%）；累计 247,159→198,446（-48,713，-19.71%）。
3. **AC-3 · 门禁不回退**：`pnpm test` 1363/1363、`verify` ok、`gate:negative` 106、`check:full` exit 0。

## 落地记录

开工：2026-12-29。改动：`docs/operations/OPERATIONS.md` + 卡片/索引。

- **基线：** `wc -c` OPERATIONS 30,912；控制面 45 files 215,879（累计 baseline 247,159）。
- **实现：** 重写为 13,490B 的简洁 runbook；保留所有 anchor 标题与测试依赖词；压缩旧 UI 战史/重复命令；保留安全边界、周节奏 this_session/时间、数据目录优先级、工具表（含 deals_analyze_deal）、same-origin bootstrap/Firefox/forbidden、page states 四 fixture 等。
- **中途修正：** 初稿漏 `### 首页三问` → contract-map OP-02 anchor 红，已补；Review P1 补回 `DTSTART;TZID=Asia/Shanghai:…` 两行 rrule 与 Host `dataDir` 优先级/双读取面；P2 补 unsafe-root 全列表/`$HOME` 父目录、bootstrap 条件、L1 `.markdown`、首屏/`wf` 命令、owner-only GET/HEAD 共享主机警示、Layer B 逐户授权等。7 文件 49 个相关测试全过。
- **绿：** 7 个 OPERATIONS 相关测试文件（weekly-rhythm、page-diagnostics、tool-boundary-edge、doc-and-link-regressions、dsh-version、contract-map、docs-and-links-sync）`node --test` **49/49**（本仓 node 计数；审阅者按其他口径数到 51，卡以实跑命令 49 为准）；`pnpm typecheck` 0；`pnpm test` **1363/1363**；`pnpm verify` ok；`pnpm gate:negative` 106/35.9s；`DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full` exit 0（tests 30.75s；首次在 loadavg ~12 下 interaction-invariants 10s 超时，load 6.7 后重跑过 → load flake）。
- **审查驱动修复：** 初轮 Standards P1：补回三条 `DTSTART;TZID=Asia/Shanghai:…` 两行 rrule 与 Host `dataDir` 优先/镜像双读取面；P2 补 unsafe-root 全列表/`$HOME` 父目录、bootstrap 条件、默认中文归属、L1 `.markdown`、四态首屏描述、`wf` 拆行、owner-only GET/HEAD 共享主机警示、Layer B 逐户授权；Spec P1 数字复算（43-file 口径修正为 45 唯一文件并包含本卡新行）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-7-spec-review` ∥ Standards `a2-7-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD -- docs/operations/OPERATIONS.md`；7 个 OPERATIONS 相关测试文件 `node --test`；`pnpm verify`；`pnpm test`；`pnpm gate:negative`；`pnpm check:full`；`node /tmp/control-plane.ts`（45 唯一文件）。
- **结果：** 初轮 2 P1（rrule 不可执行、Host 数据目录读取面丢失；数字不复现）→ 全修；二轮 **PASS**（0 P0/P1）。
- **发现：** ① 9 anchors + 49/49 测试词保留；② OPERATIONS 30,912→13,490B；控制面 A2-6 提交 215,690→198,446（-17,244，-7.99%），累计 247,159→198,446（-48,713，-19.71%）；③ 首次 check:full interaction-invariants flake，重跑过；④ 保留共享主机/owner-only GET/HEAD/Layer B 安全提示；⑤ 测试计数 49（我们命令）vs 审阅 51 的口径差已记录。
- **未覆盖：** 控制面 35% 目标仍未达（累计 -19.71%）；真实模型未跑。

审查：通过 — Spec (a2-7-spec-review) ∥ Standards (a2-7-standards-review) / 2026-12-29 / A2-7 OPERATIONS condense.

```json issue-evidence
{
  "changes": [
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 文本事实/锚点保留：9 个 anchor 标题；7 个相关测试 49/49；verify 链接/anchor 绿", "result": "pass", "evidence": "node --test 7 files 49/49；contract-map 11/11；verify ok；rrule/数据目录/Host GET/HEAD 等事实已复核" },
    { "criterion": "AC-2 计量：OPERATIONS 30,912→13,490B；控制面 215,690→198,446B（-7.99%，累计 -19.71%）", "result": "pass", "evidence": "wc -c；node /tmp/control-plane.ts 45-file 去重计量" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0", "result": "pass", "evidence": "typecheck 0；test 1363/1363；verify ok；gate 106/35.9s；check:full exit0（第二次；首次 load flake）" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=120000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "控制面 35% 总目标未达（累计 -19.71%，后续 A2 继续）",
    "首次 check:full 因 interaction-invariants 10s 超时失败，load 降后重跑过",
    "审查者口径 51 vs 本仓 node --test 实跑 49 的测试计数差已记录"
  ]
}
```

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
