---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-535：focusAnchorId 不按会话隔离：会话 A 的锚点漏进无锚点会话 B 的本单台账/决策研判

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

授权：自授权（P1 修理型）；只改 client 焦点锚点存储/消费者与专属测试，不改 session-matter-core.ts、公开 schema 或共享索引。

## 抓法

只读审计 focusAnchorId 全局单槽 + 消费者 matter?.anchorId || focusAnchorId；repro 渲染 B 的 dossier 出现 A 的 BJ-2026-1201

## 症状

`focusAnchorId` 不按会话隔离：会话 A 里点过 header 锚点胶囊（setFocusAnchor）后，切到没有锚点的会话 B，B 的右栏「本单台账」/决策研判直接显示 A 的报价锚点台账。B 的 `dealsMatter.anchorId = ""` 仍渲染出 A 的 `BJ-2026-1201`（dossier HTML 含该锚点，length 4775）。

触发：A 会话设 focusAnchor → 点侧栏切到 B（`MainPanel` 在会话态 activePanelId===null 只渲染 conversation，HomeView 不挂载 → `index.ts:886-895` 的清理不跑）。消费者：`session-desk-view.ts` 与 `cockpit-dock.ts` 都用 `matter?.anchorId || fusion.focusAnchorId`。

## 分诊与授权

- 严重级：P1 — 右栏/台账是「本单」的，串到另一会话会让用户把别单报价当本单。
- 表面 / 边界：client 面板 / ② 行为（shipped client bundle + slot 组件）
- DSH 不变量：不适用
- 触及面：none
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — `node --test tests/client/focus-anchor-session-isolation.client.test.ts`
边界：shipped client bundle + header capsule / dossier / desk

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-session/repro.test.ts
# [A] session B dealsMatter.anchorId = "" | focusAnchorId = BJ-2026-1201
# [A] session B dossier contains session A quote anchor BJ-2026-1201? true | html length 4775
# ✔ A: focusAnchorId from session A makes an unanchored session B show A's dossier
```

## 预期合同及出处

ARCHITECTURE.md:66「右栏 伴读台 收起态直开 本单台账」；:61「dealsMatter … 供侧栏/头部/本单账本共用」；V9 Note（2026-12-26-v9-ux-coherence…）:32「DealsDossierTab 内置 本单台账」。右栏/台账是「本单」的，不能沿用另一个会话的 anchor。与已修 P1 BUG-480（纯本单右栏串单）同级别。

## 根因定位

`session-fusion.ts`：focusAnchorId 是模块级全局字符串，无 sessionId 归属；唯一清理在 `index.ts`（仅 HomeView 挂载时）；切换会话从不 reset。消费者 `matter?.anchorId || fusion.focusAnchorId || 'overview'`。

## 去重

已修 BUG-202/383/487（viewRequest/selected tab 保持）、BUG-480（evidenceId 串单）均不同；活跃区无同机制卡。BUG-539/BUG-540 同属 `client-state-race-and-stale-write`，但机制是证据加载与草稿事务，不并组。

## 根因

焦点锚点被存成进程级单槽。会话消费者在本单 `matter.anchorId` 为空时回退到这个全局槽，于是会话 A 的点击成为会话 B 的默认台账。会话切换不清全局槽，HomeView 清理只在回到首页时运行。

## 牵出的失败类

同机制：客户端全局单槽状态跨会话泄漏。已修 BUG-480 是右栏证据串单先例；活跃 BUG-539/540 同 mistakeClass 但不是同一全局焦点槽。处置：L1 类修——焦点归属改为会话级，会话消费者不再读取其他会话的 tagged focus。无标签的全局 `setFocusAnchor(id)` 仍供无会话调用方与既有测试使用。

## 修法

在 fusion store 保留全局 `focusAnchorId`，并增加按 sessionId 的焦点表与归属。`setFocusAnchor(anchorId, sessionId?)`：带 sessionId 写入该会话槽并标记全局归属；不带 sessionId 保持无标签全局写入。会话消费者（dossier、desk、header/hero/panel）按当前 sessionId 解析，不直接读 `fusion.focusAnchorId`。HomeView 无标签清空只清全局槽，保留各会话映射。不改 `session-matter-core.ts`。

## 修复判据

- focusAnchor 按 sessionId 存（`Record<sessionId, anchorId>`）；
- 确定性 client 守卫：A 会话点 header 胶囊 → 用 B（anchorId=''）渲染 dossier 与 desk → B 须回 overview，不得呈现 A 的报价台账；
- 邻接变体：切回 A 仍显示 A 的锚点；新挂载的 B desk 也不得继承 A；
- 互补态：无标签 `setFocusAnchor('BJ-2026-1201')` 仍对带 sessionId 的消费者可见。

## 修复落地

审查：通过 — review-anchor5, 2026-12-27, BUG-535 interrogate；lead 复跑 isolation 2/2 与邻接 63/63 退出 0。

焦点锚点改为按 sessionId 归属：`setFocusAnchor(anchorId, sessionId?)` 带会话时写入该会话槽并标记全局归属；无标签写入仍供 HomeView 与既有测试。dossier / desk / header / hero / panel 按当前 sessionId 解析，不再直接读其他会话的 tagged `focusAnchorId`。keepMounted 的 dossier `localAnchor` 与 desk `selectedAnchorId` 在会话切换时重置；无锚点会话回 overview。保留 BUG-539 证据归属与 BUG-540 草稿事务。

红：`node --test tests/client/focus-anchor-session-isolation.client.test.ts` 修复前退出 1；会话 B dossier 仍渲染 A 的 `BJ-2026-1201`，断言以 `BUG-535 session B must keep its own…` 开头。互补态无标签写入当时已通过。

绿：同一命令修复后退出 0，2/2 通过。邻接 `session-fusion` / `session-desk` / `executive-cockpit-seams` / `navigation-desk-and-rightbar` / `evidence-refresh` / `ask-draft-lifecycle` 联跑 65/65。

未验证：真实 DSH 页面、`pnpm probe:page`、安装、业务验收、全仓 `pnpm build` / `pnpm check` / `pnpm test`。官方 `node tools/build/build-plugin.ts` 被并发的 `workflow-runner.ts` TS7022 挡住；本轮用同一打包器的 client-only 路径重建了 `lib/client/index.js` 以跑 shipped-bundle 测试。

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/focus-anchor-session-isolation.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/focus-anchor-session-isolation.client.test.ts",
    "exit": 1,
    "output": "1 fail / 1 pass: session B dossier still rendered session A quote BJ-2026-1201; assertion starts BUG-535 session B must keep its own"
  },
  "green": {
    "command": "node --test tests/client/focus-anchor-session-isolation.client.test.ts",
    "exit": 0,
    "output": "2/2 pass; adjacent client tests 65/65 pass"
  },
  "guard": { "path": "tests/client/focus-anchor-session-isolation.client.test.ts" },
  "mistakeClass": "client-state-race-and-stale-write",
  "leverageLayer": "L1",
  "premiseFalsified": "全局 focusAnchorId 单槽加 HomeView 回首页清理足以隔离会话；会话切换不挂载 HomeView，无锚点会话 B 的 dossier/desk 仍读到会话 A 的全局焦点。"
}
```
