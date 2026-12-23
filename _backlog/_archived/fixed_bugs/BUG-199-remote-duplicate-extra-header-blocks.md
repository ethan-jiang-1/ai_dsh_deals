---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-199：远端 L0 重复额外列表头仍整表跳过，本地同表按 BUG-153 已忽略

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 本地↔远端同表差分：表头 内部备注,内部备注 是额外列；本地 loadTable 忽略并从 BUG-153 可读，远端 loadRemoteCache 仍整表 skipped

## 症状

同一张表表头含重复的额外列 内部备注,内部备注：远端 loadRemoteCache → configured false、sources 0、skipped「远端商机表表头重复：内部备注，已整表跳过」；本地 loadTable → read rows 1。DATA-CONTRACT.md:42 额外列会被忽略；BUG-153 已裁定本地重复额外列应忽略（等价 xlsx 可读）。远端没同步。

## 分诊与授权

- 严重级：P1 — 同一张表本地可读、远端整表跳过；远端 L0 冲突/混合账本不可用。
- 表面 / 边界：engine remote-cache 表头校验 / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-remote-extra-dup.ts（lead 复跑 exit 0）：

  远端 configured false, sources 0, skipped 远端商机表表头重复：内部备注，已整表跳过
  同表 loadTable → read rows 1

期望：远端也忽略重复额外列、读 1 行。

## 根因（假设 → 已证）

remote-cache.ts:429-435 对 parsedCsv.headers 全部判重；data.ts:199-203 已改为只判 relevantHeaders。

## 牵出的失败类

远端表头校验未同步，第 1 次｜BUG-122 + BUG-153 交叉漏网｜处置：待用户决定修复。


## 修法

loadRemoteCache 先构建标准列与映射列组成的 relevantHeaders，仅对相关列的重复表头拒收，忽略重复额外列（对齐 BUG-153）。

## 修复判据

远端商机表含两个 内部备注 额外列时仍正常读取。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-199

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-199: 远端重复额外列表头导致整表 skipped"
  },
  "green": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/intake-boundary.contract.test.ts"
  }
}
```
