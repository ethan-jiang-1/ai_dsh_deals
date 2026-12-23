---
status: 已修
severity: P1
opened: 2026-12-23
source: contract
---

# BUG-298：xlsx的readZip不校验本地文件头加密位与CRC32，静默读取篡改ZIP

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04 ZIP 本地头与 CRC32 篡改 Fuzz）

## 症状
构造本地文件头标记为加密且 CRC32 错误的 `.xlsx`，`readZip` 静默放行并正常返回单元格值（注：`inflateRawSync` 已设置 `maxOutputLength`，不存在解压炸弹 DoS）。

## 分诊与授权
- 严重级：P1 — ZIP 完整性校验与加密拒绝被局部头不一致绕过
- 表面 / 边界：数据合同/引擎（`xlsx.ts:126-148`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / XLSX 解析
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/06-extra-repros.ts`（第 6 节）
边界：`packages/dsh-deals-butler/src/engine/xlsx.ts:126-148` — 实际输出：
```text
local encrypted + bad CRC: [{"rowNumber":2,"values":["OPP-1","100"]}]
```

## 根因（假设 → 已证）
`readEntry` 只从本地头读取 `nameLength` 与 `extraLength`，跳过了 flags、compression method、CRC32 与大小一致性比对，也未对解压后内容校验 CRC32。

## 牵出的失败类
ZIP 解析未校验完整性与双头一致性｜处置：本轮仅建卡。

## 修法

Stored central directory CRC32 in readZip, validated local file header encryption bit, compression method match, and (when bit 3 data descriptor is unset) CRC32/size parity in readEntry, and verified zlib.crc32(data) against central directory CRC32 after decompression.

## 修复判据

- Local file header encryption bit (0x1) is rejected
- Local/central compression method mismatch is rejected
- Local/central CRC32 mismatch and payload CRC32 mismatch are rejected

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "tests/engine/xlsx.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-298: readZip rejects tampered local file header encryption flag, method mismatch, and bad CRC32 (0.170584ms)\n  AssertionError [ERR_ASSERTION]: Missing expected exception.\n      at TestContext.<anonymous> (file:///Users/bowhead/ai_dsh_deals/tests/engine/xlsx.test.ts:275:10)\n      at Test.runInAsyncScope (node:internal/test_runner/test:882:14)"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/xlsx.test.ts"
  }
}
```
