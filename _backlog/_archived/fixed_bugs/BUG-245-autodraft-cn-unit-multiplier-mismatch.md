---
status: 已修
severity: P0
opened: 2026-12-23
source: contract
---

# BUG-245：autoDraftColumnMapping把亿元/千元/百万元按元或万元静默缩放

> 严重级别：P0｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane F（RE-31 Ch.04/Ch.02 解析器与连接器映射四向差分 Fuzz）

## 症状
`autoDraftColumnMapping` 与 `dryRunMappingRows` 只用 `includes('万')` 二分 `wan` / `yuan`，把 `金额（亿元）`、`金额（千元）` 静默判为 `yuan`（分别错算 100,000,000× / 1,000×），把 `金额（百万元）`、`金额（十万元）`、`金额（千万元）` 静默判为 `wan`（100× / 10× / 1,000×），且 `dryRun.ok === true` 直接落库。

## 分诊与授权
- 严重级：P0 — 主路径金额静默错算 10× 至 10^8× 且干跑守卫放行
- 表面 / 边界：数据合同/引擎（`connector-mapping.ts` + `data.ts`） / ② 行为
- DSH 不变量：fail-loud
- 触及面：数据合同 / 金额缩放安全边界
- 授权：用户 2026-12-23 明确授权推进全部 67 张活跃缺陷修复（「你来推动所有bug全部解决」）。

## 复现
复现状态：稳定 — `node /tmp/round4-lane-f/05-deep-verify.ts`（第 5 节）
边界：`packages/dsh-deals-butler/src/engine/connector-mapping.ts:261-263, 293-294` — 实际输出：
```text
[MAP 金额（亿元） val=1] unit=yuan dryRun.ok=true loadStatus=read storedYuan=1.00
[MAP 金额（千元） val=500] unit=yuan dryRun.ok=true loadStatus=read storedYuan=500.00
[MAP 金额（百万元） val=10] unit=wan dryRun.ok=true loadStatus=read storedYuan=100000.00
[MAP 金额（十万元） val=10] unit=wan dryRun.ok=true loadStatus=read storedYuan=100000.00
[MAP 金额（千万元） val=10] unit=wan dryRun.ok=true loadStatus=read storedYuan=100000.00
```

## 根因（假设 → 已证）
`autoDraftColumnMapping` 用 `matched.includes('万') ? 'wan' : 'yuan'`，`dryRunMappingRows` 同样把含「万」当万元、含「元」不含「万」当元，未识别 `亿`/`千`/`百万`/`十万`/`千万` 量级前缀。

## 牵出的失败类
单位前缀识别缺口（与 BUG-128/209 同属映射自动推断 fail-open 类）｜处置：本轮仅建卡，待修阶段改为显式量级白名单并拒绝不支持量级。

## 修法

Added UNSUPPORTED_UNIT_MULTIPLIER_RE covering 亿/亿元/千/千元/百万/百万元/十万/十万元/千万/千万元/万亿/百元/十元; autoDraftColumnMapping excludes them, dryRunMappingRows blocks with UNSUPPORTED_UNIT_MULTIPLIER (severity block, ok=false), and data.ts/remote-cache.ts block them on load.

## 修复判据

- autoDraftColumnMapping excludes unsupported Chinese scale multiplier amount headers
- dryRunMappingRows blocks explicitly mapped unsupported multiplier headers with ok=false and code UNSUPPORTED_UNIT_MULTIPLIER
- loadTable and loadRemoteCache block UNSUPPORTED_UNIT_MULTIPLIER alerts
- bare/CNY 元 and 万元 headers continue to auto-map and parse normally

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-245: unsupported Chinese scale multipliers are excluded by autoDraft and blocked by dryRunMappingRows (0.862167ms)\n  AssertionError [ERR_ASSERTION]: BUG-245: 金额（亿） must not auto-map\n  \n  '金额（亿）' !== null"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 1,
    "output": "✖ BUG-245: unsupported Chinese scale multipliers are excluded by autoDraft and blocked by dryRunMappingRows (0.862167ms)\n  AssertionError [ERR_ASSERTION]: BUG-245: 金额（亿） must not auto-map\n  \n  '金额（亿）' !== null"
  },
  "green": {
    "command": "node --test tests/engine/connector-mapping.contract.test.ts tests/engine/data-contract-edge.contract.test.ts tests/engine/intake-boundary.contract.test.ts tests/engine/xlsx.test.ts tests/engine/csv.test.ts tests/engine/l1.test.ts tests/engine/remote-cache-and-provenance.contract.test.ts tests/engine/rules.test.ts tests/engine/health.test.ts tests/engine/overview.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  }
}
```
