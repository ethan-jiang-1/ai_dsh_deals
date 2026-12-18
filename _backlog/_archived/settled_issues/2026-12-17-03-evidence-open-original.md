---
status: 已结
opened: 2026-12-17
---

# 证据从面板点开真实原文

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [证据原文按 ID 从只读 Host 路由提供](../../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md) · [EVIDENCE.md](../../../docs/design/EVIDENCE.md)

**问题与期望结果：** 信任机制要求每条结论的证据能点开回到原文：表格哪一行、邮件第几段、纪要哪一句。当前三问首页会展示出处坐标与摘录，摘要可展开，但还不能从面板直接打开原件。老板需要能核对，而不是只能相信摘录。
**当前情况：** 引擎的证据结构包含 `file / locator / excerpt / verified`；原始文本的摘录已校验存在。Host 路由只返回摘要与摘录。DSH 有 workspaceFiles、Session 文件打开等能力，但 root-scoped 面板没有自然的 session 上下文；这与 [首页工作区绑定](2026-12-17-02-home-workspace-binding.md) 是同一个根问题。
**未决问题：** 是在面板内嵌预览、跳转到文件面板，还是打开对应会话？权限与来源校验怎么兜底？证据摘要是否足够，还是必须完整显示原句？飞书/邮箱接入后如何处理远程原文？
**决策（2026-12-17 owner 授权范围内）：** 采用 owner-only 只读 Host 路由 `/deals-butler/evidence`：首页快照里的每条证据带不透明 `evidenceId`；路由只接受 `id`（可带 `asOf`/`quarter`），重算同一份首页快照并从当前证据集中解析，不接受路径或 `dataDir`，不提供会话/工作区文件访问。证据抽屉内原地打开只读预览：文档显示全文并高亮已核对摘录，表格显示原表该行，快照显示对应条目；保留摘录与定位，读取失败写清原因，不跳走当前简报上下文。证据打开按点击发生，不自动记录点击率（07 决定）；真实飞书/邮箱原文不在本卡。
**下一步：** 为首页快照证据加 `evidenceId`，实现只读证据路由与证据原文读取（文档/表格行/快照条目），在证据抽屉加「打开原文」的原地只读预览；补引擎/宿主/组件测试与隔离 harness 页面探针，更新 EVIDENCE/ARCHITECTURE/OPERATIONS、Agent Note 与 UI/UX 设计演进，收口归档。

**界面记录：** 本卡的界面变化按序号 03 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 只读边界见 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)；首页现状见 [首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。

## 方案与取舍

- **按证据 ID 提供原文，不接受路径参数。** 路由从当前 dataDir 重算首页快照，在当前证据集中按 `evidenceId` 查找，再读取该证据来源；URL 里传文件路径或 dataDir 一律不接受。这样浏览器无法借路由读任意文件，证据集也在同一只读引擎内确定。
- **原地预览，不跳文件面板或会话。** 首页是 root-scoped `main` 面板，没有天然会话文件上下文；用会话/右侧栏会需要 session id 或跳走。原地展开保持当前问题、页面滚动和抽屉上下文；不嵌 iframe/HTML，不写浏览器本地文件。
- **文档全文 + 摘录高亮，表格按行、快照按条目。** 文档复用原文校验的路径 containment 与大小限制；表格行来自原表记录（保留表头/值）；快照只显示对应条目。超过大小或不可读时不假装成功，返回原因并保留摘录与定位。
- **不做通用文件 API。** 路由只服务首页快照里已经出现的证据；不接任意路径、不列目录、不写文件、不做远程拉取。Web/邮箱等远程原文归 05，xlsx 原始工作簿原文随 04 的支持范围扩展。
- **只读与隐私。** 路由 owner-only、exact、只读 GET/HEAD（由 DSH resource 提供）；证据 ID 不是权限令牌，权限仍由 Host owner 校验；点击不落点击率。

## 验收标准

- 首页快照中的证据项带稳定的不透明 `evidenceId`；Host 只读路由按 `id` 返回文档全文（含已核对摘录高亮）、表格原行或快照条目；只接受 `id`/`asOf`/`quarter`，不接受文件路径或 dataDir。
- 路由 owner-only、只读、exact；非 owner 403，缺/非法 id 400，当前快照没有该证据 404，来源不可读/不在数据目录/找不到定位行有明确错误，不伪装成功。
- 证据抽屉为带 `evidenceId` 的证据显示「打开原文」；打开为原地只读预览，保留摘录、定位与返回/收起上下文；不跳转、不嵌入不可信 HTML、不出现写入/采纳动作。
- 引擎、Host 与客户端测试覆盖 `evidenceId` 稳定、三类来源读取、错误与权限；`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（打开一条真实原文并断言）通过。
- 03 的界面变化按序号追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；EVIDENCE/ARCHITECTURE/OPERATIONS 与 Agent Note 同步。
- 没有新增写入面、对外动作、数据目录路径参数、会话内面板或直接追问入口；xlsx 原文支持与远程来源不在本卡。

## 落地记录

**开工：** 2026-12-17（02 已交付，单一公司目录 + `DEALS_DATA_DIR` 生效）。范围：首页证据 ID、只读证据路由、文档/表格行/快照条目读取、证据抽屉原地预览与页面探针；不动 04 的 xlsx、05 的远程来源、07 的点击记录。

**红：** 先加 `tests/engine/home.test.ts` 的 `evidenceId`/`findEvidenceById`、`tests/host/host-route.test.ts` 的 `/deals-butler/evidence` 权限/三类来源/错误、`tests/client/view-render.test.ts` 的打开按钮与 `OriginalContent`；旧实现缺这些导出/路由/组件（home 导入失败、host 报 missing `/deals-butler/evidence`、client 缺 `OriginalContent`/打开按钮），相应测试失败后实现。

**变更：** `src/engine/home.ts` 给首页快照证据附加稳定 `evidenceId` 并导出 `findEvidenceById`；`src/engine/evidence.ts` 抽出 `readSourceFile` 与 `inspect`（复用路径 containment、符号链接与大小限制，支持截断摘录的匹配）；新增 `src/engine/evidence-view.ts` 读取文档全文、表格原行与快照条目；`src/host/index.ts` 新增 owner-only 只读 `/deals-butler/evidence`（只接受 `id`/`asOf`/`quarter`，重算快照并解析当前证据集）；`src/client/index.ts` 在证据抽屉加原地「打开原文」/「收起原文」预览（文档高亮、表格行、快照条目、错误原因）；`probes/page-smoke.ts` 实际点击并断言原文；测试、EVIDENCE/ARCHITECTURE/OPERATIONS/README/probes 文档、Agent Note 与 UI 记录同步。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| 首页快照证据带稳定 `evidenceId`；路由按 id 返回文档全文/表格行/快照条目，只接受 id/asOf/quarter | pass | `tests/engine/home.test.ts` 的稳定性/查找测试；`tests/host/host-route.test.ts` 的 document/table/snapshot 响应；路由代码不接受路径/dataDir |
| 路由 owner-only、只读、exact；非 owner 403，缺/非法 id 400，未知/缺来源有明确错误 | pass | `tests/host/host-route.test.ts` 的 403/400/404 与缺文件 `EVIDENCE_SOURCE_UNAVAILABLE`；Host 注册 exact/read-only |
| 证据抽屉显示「打开原文」，原地只读预览并保留摘录/定位/上下文；不写入/不嵌入 HTML | pass | `tests/client/view-render.test.ts` 的按钮与 `OriginalContent`；`pnpm probe:page` 点击打开原文并断言原文独有句子出现，再收起 |
| 引擎/Host/客户端测试覆盖三类来源、错误与权限；check/probe:harness/probe:page 通过 | pass | 下方 gates；页面探针输出与 [03-evidence-original.png](../research/ux-ui-v1-prototype/screenshots/03-evidence-original.png) |
| 03 的 UI 记录追加设计演进；EVIDENCE/ARCHITECTURE/OPERATIONS 与 Note 同步 | pass | [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 03 实现记录；[证据路由 Note](../../../notes/implemented/architecture/2026-12-17-evidence-open-by-route.md)；文档同步 |
| 没有新增写入面、路径参数、会话内面板或追问入口；xlsx/远程来源不在本卡 | pass | 新路由只读、按当前证据集解析；未改 04/05/07 范围 |

**验证命令：** `node --test tests/engine/home.test.ts`、`node --test tests/host/host-route.test.ts`、`node --test tests/client/view-render.test.ts`、`pnpm test`（72/72）、`pnpm check`、`pnpm probe:harness`、`PAGE_SMOKE_SCREENSHOT_DIR=… pnpm probe:page` 均 exit 0。

审查：通过 — 自审（2026-12-17；范围：证据 ID 派生与当前证据集解析、owner 校验、无路径参数、来源 containment/大小限制、错误码、客户端原地预览和只读/不记录点击边界）。

**未验证边界：** 浅色/窄屏/键盘焦点与真人可用性；真实业务数据与真实模型会话；xlsx 原工作簿、PDF/Word、飞书/邮件远程原文；未从会话/工作区文件服务打开（本实现有意按宿主只读路由和当前快照证据集读取）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "packages/dsh-deals-butler/src/engine/evidence-view.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/host/AGENTS.md",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/page-smoke.ts",
    "tests/engine/home.test.ts",
    "tests/host/host-route.test.ts",
    "tests/client/view-render.test.ts",
    "tests/tools/tooling.test.ts",
    "docs/design/EVIDENCE.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "README.md",
    "packages/dsh-deals-butler/README.md",
    "probes/README.md",
    "notes/implemented/architecture/2026-12-17-evidence-open-by-route.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/README.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/03-evidence-original.png"
  ],
  "criteria": [
    { "criterion": "首页快照证据带稳定 evidenceId；路由按 id 返回文档全文/表格行/快照条目，只接受 id/asOf/quarter", "result": "pass", "evidence": "tests/engine/home.test.ts 与 tests/host/host-route.test.ts 的三类来源与 ID 测试" },
    { "criterion": "路由 owner-only、只读、exact；非 owner 403，缺/非法 id 400，未知/缺来源有明确错误", "result": "pass", "evidence": "tests/host/host-route.test.ts 权限/错误/缺文件测试；Host 路由注册为 exact 只读 resource" },
    { "criterion": "证据抽屉显示打开原文，原地只读预览并保留摘录/定位/上下文；不写入/不嵌入 HTML", "result": "pass", "evidence": "tests/client/view-render.test.ts 的按钮与 OriginalContent；pnpm probe:page 实际打开并收起原文" },
    { "criterion": "引擎/Host/客户端测试覆盖三类来源、错误与权限；check/probe:harness/probe:page 通过", "result": "pass", "evidence": "gates 与 03-evidence-original.png" },
    { "criterion": "03 的 UI 记录追加设计演进；EVIDENCE/ARCHITECTURE/OPERATIONS 与 Note 同步", "result": "pass", "evidence": "UI/UX 设计演进 03 实现记录；2026-12-17-evidence-open-by-route.md；文档同步" },
    { "criterion": "没有新增写入面、路径参数、会话内面板或追问入口；xlsx/远程来源不在本卡", "result": "pass", "evidence": "新路由只读并按当前证据集解析；未改 04/05/07 范围" }
  ],
  "gates": [
    { "command": "node --test tests/engine/home.test.ts", "exit": 0 },
    { "command": "node --test tests/host/host-route.test.ts", "exit": 0 },
    { "command": "node --test tests/client/view-render.test.ts", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "PAGE_SMOKE_SCREENSHOT_DIR=_backlog/_archived/research/ux-ui-v1-prototype/screenshots pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "浅色主题、窄屏、真实键盘焦点与真人可用性",
    "真实业务数据与真实模型会话",
    "xlsx 原工作簿、PDF/Word、飞书/邮件远程原文",
    "从会话/工作区文件服务打开原文（本实现有意不用）"
  ]
}
```

## 关闭条件

实现、测试、页面探针与文档同步完成；03 的 UI 记录追加；Agent Note 记录证据路由的取舍；没有未说明的 04/05/07 交叉。
