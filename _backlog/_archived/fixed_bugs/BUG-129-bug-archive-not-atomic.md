---
status: 已修
severity: P1
opened: 2026-12-22
source: toolchain
---

# BUG-129：bug:archive 非原子：归档后 backlog:verify 失败时已把已修卡移出活跃区

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 门禁元验证：对 tools/bugs.ts 的 archive 命令做故障注入（已修卡缺 ## 根因），观察失败后跟踪文件状态。

## 症状

`pnpm bug:archive BUG-NNN` 在归档后校验失败时，会先把已修卡 `git mv` 到 `_backlog/_archived/fixed_bugs/`、写归档索引并重写活跃 `_backlog/bugs/README.md`，然后才运行 `verifyBacklog()` 并抛 `归档后 backlog:verify 失败：…`。于是命令 exit 1，但树已经处于半归档状态：活跃卡消失、活跃索引删行、`pnpm verify` 红；再次运行 archive 报「活跃区 … 中未找到 BUG-NNN」，只能手工 `git mv` 回滚。

复现 fixture 在临时副本里建一张已修卡（有 fix-evidence 与 审查，但缺 `## 根因`），`verifyBacklog` 基线为 0 problems；归档前唯一问题就是缺这个必需节。

## 分诊与授权

- 严重级：P1 — 缺陷通道主路径的原子性承诺被破坏：一次预期内的校验失败会把跟踪文件改坏、verify 直接变红，且不能重跑恢复。
- 表面 / 边界：toolchain / 缺陷通道 CLI（`tools/bugs.ts` archive）
- DSH 不变量：不适用（工具链门禁）
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-archive-not-atomic.ts`（exit 1 = 缺陷复现）。

合同依据：tools/README.md:13「`archive` 原子归档（校验无残留 `knownBug()`、`git mv`、更新双索引并校验 backlog）」；notes/implemented/testing/2026-12-22-test-and-performance-architecture-v3.md 称 `pnpm bug:archive <BUG-ID>` 是「原子收口命令」。

代码：tools/bugs.ts `archiveBugUnlocked()`（写入步骤在最后 `verifyBacklog()` 之前，无备份/回滚）。

## 根因（假设 → 已证）

已证 — 先 `moveCardFile` / `appendArchiveReadme` / `refreshBugIndex`，最后才 `verifyBacklog()`；失败时抛错但无回滚。repro 输出：`archiveBug exited 1 (归档后 backlog:verify 失败：)` 且 `active copy gone=true`。

## 修法

archiveBug 事务化：备份卡片与活跃/归档索引，post-verify 失败时逆序回滚卡片移动与两份 README 后重抛原错误。

## 牵出的失败类

同「命令失败后已改跟踪文件、无回滚」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」），用户 2026-12-22 已授权修复，按类修。

## 修复判据

- 复现脚本 exit 0（校验失败时活跃卡、索引与归档区的一切实质内容保持原样）；同一判据在修前 exit 1。
- 负控/邻接：成功归档行为不变；缺节卡的命令仍报错但可重试。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/bugs.ts",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-archive-not-atomic.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-archive-not-atomic.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
