---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-539：同 asOf 刷新后单子抽屉原文视图把旧证据正文挂到新证据标题下（fetch 不重跑）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

授权：用户指派 BUG-539 修理型工作；只改 client 证据加载、相关组件与专属测试，不改公开 schema、合同或共享索引。

## 抓法

只读审计 deal-brief-drawer.ts:435-465 fetch deps 缺证据身份；repro 同 asOf 新 evidenceId 后 tabs 新、payload 仍旧 OLD-EVIDENCE-CONTENT

## 症状

同 `asOf` 刷新后，单子抽屉的原文视图把旧证据正文挂到新证据标题下（fetch 不重跑）：

- mount DealBriefDrawer（OPP-1101，asOf 2026-12-17）→ 点「看原文」→ fetch 返回 `OLD-EVIDENCE-CONTENT`；
- `setProps` 同一 asOf、同 deal.id、evidenceId 已变的新 data（新 ev_new_* 列表，excerpt NEW-EVIDENCE…）；
- 原文视图 tabs 已是 ev_new_*，`OriginalContent.result.text` 仍是 `OLD-EVIDENCE-CONTENT`；fetch 仍只有 1 次（旧 id），无 stale 提示。
- 次生症状（代码路径推得）：若刷新后 evidences 变空，`activeOriginalEv=null` 回 brief，但 originalEvId 仍非 null → 第一次 Esc 只 setOriginalEvId(null)（画面无变化），要按两次才关抽屉。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node --test /tmp/deals-hunt2-client/repro.test.ts   # F1 fail
# [F1] fetchCalls=1 lastUrl=/deals-butler/evidence?id=ev_2bfa435fd60e42e47c2c&asOf=2026-12-17&quarter=2026Q4
# [F1] active evidence tabs after refresh= ["ev_new_2bfa435fd", ...]
# [F1] OriginalContent result.text= "OLD-EVIDENCE-CONTENT"
```

## 预期合同及出处

ARCHITECTURE.md:59「证据原文按 evidenceId 从当前快照证据集解析」；:66「单子抽屉采用原地二级原文视图」；同失败类已修 BUG-060（P1「同 id 状态与新数据混合」）。

## 根因定位

`deal-brief-drawer.ts:435-465` fetch effect 只依赖 `[originalEvId, data.asOf, data.quarter]`；`:707-709` `activeOriginalEv = 找不到旧 id ?? sortedEvidences[0]`；`:466-484` focus effect。originalEvId 只在 deal.id 变化时清（423-433），同 deal.id 刷新不清，deps 也没有 data.ledgerSignature/证据身份 → 旧 payload 配新标题。相邻同型面：session-desk-view.ts 的 InlineEvidenceViewer fetch effect 同 deps。

## 去重

不是 BUG-060（只修 sandbox draft）、不是 BUG-505/506（scroll）或 507-511（EN）、不是 BUG-504（ledgerSignature 文档）；无活跃卡。

## 修复判据

- tests/client hookRuntime 用例：同 asOf 新 evidenceId 后要么重新 fetch 新 id，要么显式 stale 且不显示旧 result；
- 加「result.evidenceId === activeOriginalEv.evidenceId」不变量；fetch effect 依赖 ledgerSignature/证据身份，并在 originalEvId 不在列表时清掉或重选。

## 根因

抽屉显示身份采用当前列表回退，网络请求身份却保留旧选中 ID，且时间参数不代表快照版本；desk 同样把请求结果与选择分开保存。二次熔断统计：`client-state-race-and-stale-write` 12 次、`evidence-provenance-and-scope` 7 次、`signature-and-cache-freshness` 7 次。共同隐含前提是「相同日期及组件状态足以标识证据版本」。可证伪观察：同日同单替换 evidence ID 后，原组件实际显示新文件名和旧正文（见红证）；同 ID 但新版本的 desk 同样失败。

独立审查补证：desk 的 `evidenceSelection` 原先只绑定 snapshot，不绑定 `props.sessionId` 或当前 audit/canvas 来源。同 snapshot、同 `callId=same` 的 s1/s2 在同一 mount 上切换 `sessionId` 后，仍显示 s1 的 `first.md` 与 `scope:session`。Host session evidence registry 按 `dataDir+evidenceId` 分桶，这是 UI 归属/误显示，不是宿主 ACL 泄露。

## 牵出的失败类

异步数据身份与版本漂移，类修；邻接 session-desk 的会话范围和快照范围仍保持原路由合同。BUG-540 是独立的草稿生命周期，不并组。

## 修法

L1：两个真实组件共享按证据 ID、日期、范围、快照对象版本及所有者绑定的加载状态；渲染时检查身份而非等待 effect 清理，响应完成还检查有效期及服务端返回的 evidenceId。抽屉以同一选中证据驱动标题与请求；空列表退回详情，切单不沿用旧选择。desk 对刷新前选中的旧 item 关闭视图而不把它嫁接到新快照；选择与 `InlineEvidenceViewer` 响应再按 `sessionId` + 当前 audit/canvas/snapshot 来源身份同步绑定，owner 不得为 `undefined`。兼容 BUG-540 草稿事务与既有 session scope 路由；不修改 Host schema。

## 修复落地（2026-12-27）

审查：通过 — review-evidence3，2026-12-27；本卡点名表面 no verified P0/P1。专属 8/8、session-desk 11/11、ask-draft 24/24。P2 不阻塞：evidence-workbench 同 id 同 asOf 换文件名不重取且不校验 payload.evidenceId；toolview mismatch payload 仍渲染；lib/client bundle 未重建。尚未归档。

本轮针对独立审查 P1：同 snapshot、同 callId 切换 `props.sessionId` 后不得继续显示旧会话证据标题/正文。红测在真实 mount 上失败，失败信号为切到 s2 后 viewer 仍持有 `first.md` / `FIRST EXCERPT` / `scope:session`。L1 将选择与响应绑定到 `sessionId` 与当前 audit/canvas/snapshot 来源，渲染窗口即丢弃旧选择，迟到响应不得回写。`InlineEvidenceViewer` 的 desk owner 改为来源键，不再传 `undefined`。保留既有 `payload.evidenceId !== id` fail-closed 与 BUG-540 草稿改动。`tests/client/session-desk.client.test.ts` 的 BUG-286 mock 补上 `evidenceId`，与已落地的 fail-closed 合同对齐。

未验证：真实 DSH 页面、安装、业务验收、全仓 `pnpm build`/`pnpm check`、页面探针。Host 仍按 `dataDir+evidenceId` 解析 session 证据；本轮只修 UI 归属，不把误显示写成宿主 ACL 泄露。

```json fix-evidence
{
  "changes": ["packages/dsh-deals-butler/src/client/evidence-load.ts", "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts", "packages/dsh-deals-butler/src/client/session-desk-view.ts", "tests/client/evidence-refresh.client.test.ts", "tests/client/session-desk.client.test.ts"],
  "red": { "command": "node --test tests/client/evidence-refresh.client.test.ts", "exit": 1, "output": "2 failures: after switching sessionId with the same snapshot and callId, desk still showed first.md / FIRST EXCERPT / scope:session for both audit and canvas" },
  "green": { "command": "node --test tests/client/evidence-refresh.client.test.ts", "exit": 0, "output": "8/8 pass; adjacent node --test tests/client/session-desk.client.test.ts 11/11 pass; pnpm typecheck exit 0" },
  "guard": { "path": "tests/client/evidence-refresh.client.test.ts" },
  "mistakeClass": "client-state-race-and-stale-write",
  "leverageLayer": "L1",
  "premiseFalsified": "相同日期及组件状态足以标识证据版本；同日同单替换 evidence ID 或同 snapshot 切 sessionId 后，原组件实际显示新标题和旧正文。"
}
```
