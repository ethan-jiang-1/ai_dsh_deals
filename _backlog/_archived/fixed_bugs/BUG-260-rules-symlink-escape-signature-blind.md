---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-260：loadRules跟随越界符号链接读规则，且ledgerSignature对修改盲视

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane B（RE-31 Ch.02 沙箱边界与指纹一致性差分）

## 症状
`<dataDir>/规则.json` 为指向数据目录外的符号链接时，`loadRules` 越界读取并生效（`source.status = "read"`），而 `computeLedgerSignature` 拒绝哈希越界符号链接，导致外部规则改变 `overview`/`health`/`quote` 计算结果时账本指纹完全不变。

## 分诊与授权
- 严重级：P1 — 违背硬约束 7（数据/文件沙箱）且导致账本指纹失真
- 表面 / 边界：数据合同/引擎（`rules.ts:12-30` vs `ledger-signature.ts:64-78`） / ② 行为
- DSH 不变量：host read-only / 沙箱边界
- 触及面：数据沙箱 / 账本指纹
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — 见下方内联脚本（Lane B 实跑）
边界：`packages/dsh-deals-butler/src/engine/rules.ts:12-30` — 实际输出：
```text
REPRO2: {"status":"read","bps1":1000,"bps2":9000,"sig1":"1f1ea31f0da5d906","sig2":"1f1ea31f0da5d906"}
```

## 根因（假设 → 已证）
`loadRules` 直接调用 `readFile(join(rootDir, RULES_FILE), 'utf8')`，缺少其余读取器统一使用的 `realpath` + `isPathInside` + 普通文件 + 大小上限校验。

## 牵出的失败类
沙箱读入口遗漏校验（对比 `data.ts`/`ledger-signature.ts`）｜处置：本轮仅建卡。

## 修法

Confined loadRules to rootDir using lstat + realpath + isPathInside, regular-file check, and 5 MiB size limit (both stat and buffer length); rejected files return source.status=error with warning and keep DEFAULT_RULES active.

## 修复判据

- Symlinks escaping rootDir are rejected with source.status=error and warnings
- Non-regular files and files > 5 MiB are rejected cleanly
- DEFAULT_RULES stay in effect when 规则.json is rejected

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "tests/engine/rules.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-260: loadRules rejects symlinks escaping rootDir and oversized files cleanly (7.0105ms)\n  AssertionError [ERR_ASSERTION]: BUG-260: escaping symlink must be rejected\n  \n  'read' !== 'error'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/rules.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "tests/engine/rules.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-260: loadRules rejects symlinks escaping rootDir and oversized files cleanly (7.0105ms)\n  AssertionError [ERR_ASSERTION]: BUG-260: escaping symlink must be rejected\n  \n  'read' !== 'error'"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/rules.test.ts"
  }
}
```
