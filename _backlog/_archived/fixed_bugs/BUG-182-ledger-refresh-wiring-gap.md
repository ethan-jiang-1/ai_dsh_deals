---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-182：BUG-132 的页面回归守卫未接入 check:runtime/CI

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

独立复核 2026-12-22：BUG-132 已归档、probe 存在，但 package.json 的 check:runtime 无消费者，只有人工可跑

## 症状

`pnpm check:runtime` 与 CI 的 `pnpm check:full` 不运行 `probes/ledger-quick-refresh.ts`；BUG-132 的页面回归守卫只在人工运行 probe 时存在。删除或回归 `src/client` 的 ledger quick refresh 修复，当前自动门禁不会拦住。

## 分诊与授权

- 严重级：P2 — 已修 bug 的回归守卫未接门禁，回归可静默。
- 表面 / 边界：工具与门禁（`package.json` scripts / `check:runtime` / CI）；页面回归 probe。
- DSH 不变量：已声称的守卫必须被自动门禁消费。
- 触及面：`package.json`、`tests/checks/ledger-refresh-wiring.contract.test.ts`、`probes/README.md`
- 授权：用户 2026-12-22 直派「BUG按流程来修掉」；P2 及新增门禁接线按任务授权。

## 复现

红线 1：`node -e "const p=require('./package.json'); console.log(p.scripts['check:runtime'])"` 不含 `probe:ledger-refresh`。
红线 2：`probes/ledger-quick-refresh.ts` 没有 `package.json` 消费者；删掉它不会让当前门禁变红。

## 根因

BUG-132 修复补了 probe 本体，但未把它注册为 `package.json` script，也未串入 `check:runtime`。

## 修法

新增 `probe:ledger-refresh` script，串入 `check:runtime`，在 `probes/README.md` 写明，并补 pin 合约测试（`check:runtime` 必须含该 probe）。

## 牵出的失败类

“只写手动 probe、不接门禁”的守卫空转。

## 修复判据

- 正例：`package.json` 的 `check:runtime` 含 `pnpm probe:ledger-refresh`；`scripts['probe:ledger-refresh']` 指向 `probes/ledger-quick-refresh.ts`。
- 负例：删掉 `probe:ledger-refresh` 接线或改 script 名字，`node --test tests/checks/ledger-refresh-wiring.contract.test.ts` 必须红。
- 行为：`node probes/ledger-quick-refresh.ts` exit 0；`pnpm check:full` 真实运行到它。

## 修复落地

- **变更：** `package.json` 新增 `probe:ledger-refresh` 并串入 `check:runtime`；`probes/README.md` 记录该页面守卫；新增 `tests/checks/ledger-refresh-wiring.contract.test.ts` 钉死接线。
- **红：** `node --test tests/checks/ledger-refresh-wiring.contract.test.ts tests/checks/verification-current.contract.test.ts tests/probes/dist-diagnostics.unit.test.ts` exit 1（4 fail；本卡：check:runtime 未含 `probe:ledger-refresh`、README 未记录）。
- **绿：** 同命令 exit 0（4 pass）；`pnpm probe:ledger-refresh` exit 0。
审查：通过 — 实现者自审 + 自动化单测与 probe 实跑，2026-12-22；机械门禁接线，无公共行为变更。
- **未验证：** 真实模型会话与人工视觉不在该 probe 的证明范围。

去向：none

```json fix-evidence
{
  "changes": [
    "package.json",
    "probes/README.md",
    "tests/checks/ledger-refresh-wiring.contract.test.ts"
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
    "path": "tests/checks/ledger-refresh-wiring.contract.test.ts"
  }
}
```
