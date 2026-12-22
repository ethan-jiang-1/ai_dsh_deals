---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-184：TGZ 无内部 AGENTS 缺自动断言

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

独立复核 2026-12-22：手工 npm pack 确认 51 files/AGENTS=[]，但 dist-smoke 没有负向断言

## 症状

当前 `npm pack` 产物确实 51 files、无内部 `AGENTS.md`，但 `probes/dist-smoke.ts` 只检查安装副本必须存在哪些文件，未断言 `presets/AGENTS.md` 与 `presets/deals/skills/AGENTS.md` 不存在。未来 `files`/排除规则回归时，带内部指令的 tarball 仍会被 clean-profile smoke 放过。

## 分诊与授权

- 严重级：P2 — 分发内容回归没有自动断言，独立复核目前只能手工重新 pack 验证。
- 表面 / 边界：发布暂存与 TGZ 安装（`probes/dist-smoke.ts`）；包 `files` negation。
- DSH 不变量：包的对外内容必须与声明的 files 契约一致，内部 AGENTS 不随包分发。
- 触及面：`probes/dist-smoke.ts`、新增 `probes/dist-diagnostics.ts`（或同类 helper）、`tests/probes/dist-diagnostics.unit.test.ts`
- 授权：用户 2026-12-22 直派「BUG按流程来修掉」；P2 及自动断言修复按任务授权。

## 复现

红线：`grep -n "AGENTS" probes/dist-smoke.ts` 为空；`pnpm probe:dist` 通过但没有任何“内部 AGENTS 不在包内”的断言。手工看到当前 `npm pack --dry-run` 51 files、AGENTS=0，说明是缺守卫而非当前内容错误。

## 根因

分发 smoke 只做文件存在性正断言，没有对两个内部 AGENTS 路径做负断言/递归扫描；包清单的 negation 与实际 pack 结果没有自动对拍。

## 修法

增加可单测的 helper，在安装副本/TGZ 解包树中查找 `presets/AGENTS.md` 和 `presets/deals/skills/AGENTS.md`（或任意内部 AGENTS 路径）；`probes/dist-smoke.ts` 调用它在发现时 fail。单测用临时目录制造“有/无 AGENTS”正反例；`pnpm probe:dist` 重跑。

## 牵出的失败类

分发门禁只验“必须有”不验“绝不能有”，负向契约靠人工。

## 修复判据

- 正例：真实 clean-profile TGZ 安装后 helper 返回空/通过。
- 负例：临时安装树放入 `presets/AGENTS.md`，helper 必须报告并拒绝。
- 门禁：`pnpm probe:dist` exit 0，且新单测通过。

## 修复落地

- **变更：** 新增 `probes/dist-diagnostics.ts` 的 `findInternalAgentDocs()`；`probes/dist-smoke.ts` 在 TGZ clean-profile 安装副本上调用它并对内部 AGENTS 文档 fail；`probes/README.md` 记录；新增 `tests/probes/dist-diagnostics.unit.test.ts`。
- **红：** 同卡组红命令 exit 1（4 fail；本卡因 `dist-diagnostics.ts` 不存在）；手工 `grep AGENTS probes/dist-smoke.ts` 为空。
- **绿：** 同命令 exit 0（4 pass）；`pnpm probe:dist` exit 0（TGZ 安装副本无内部 AGENTS）。
审查：通过 — 实现者自审 + 自动化单测与 dist-smoke 实跑，2026-12-22；分发负向断言，无公共行为变更。
- 未验证：真实发布渠道/远端 registry 不在本仓范围。

去向：none

```json fix-evidence
{
  "changes": [
    "probes/dist-diagnostics.ts",
    "probes/dist-smoke.ts",
    "probes/README.md",
    "tests/probes/dist-diagnostics.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/checks/ledger-refresh-wiring.contract.test.ts tests/checks/verification-current.contract.test.ts tests/probes/dist-diagnostics.unit.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test tests/checks/ledger-refresh-wiring.contract.test.ts tests/checks/verification-current.contract.test.ts tests/probes/dist-diagnostics.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/dist-diagnostics.unit.test.ts"
  }
}
```
