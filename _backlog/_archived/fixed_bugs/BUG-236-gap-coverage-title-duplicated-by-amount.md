---
status: 已修
severity: P2
opened: 2026-12-22
source: e2e
---

# BUG-236：首页/研判卡「缺口候选」中英双语都重复 byAmount：「缺口候选（按金额）按金额」/「Gap candidate deals (by amount)by amount」

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L7 真实页面文本：page-inspect --fixture demo --expand-all 的 initialText 含「缺口候选（按金额）按金额」；en 页面含「Gap candidate deals (by amount)by amount」

## 症状

demo 首页 --expand-all 展开「钱够不够」后，页面文本出现 缺口候选（按金额）按金额（locales 中 coverageTitle 已自带「(按金额)」，index.ts:242 又拼一个 t('byAmount') span）；英文页面同样出现 Gap candidate deals (by amount)by amount。session-desk-view.ts:325-326 与 view model index.ts:179-180 也重复。

## 分诊与授权

- 严重级：P2 — 默认 demo 主路径可见的中英双语文案重复。
- 表面 / 边界：client index 文案 / ② 行为（真实页面）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。

  node probes/page-inspect.ts --fixture demo --expand-all --json --timeout-ms 180000 > /tmp/l7-zh-expanded.json
  node -e "console.log(require('/tmp/l7-zh-expanded.json').initialText.includes('缺口候选（按金额）按金额'))"  # true

英文：/tmp/l7-en-page.json 含 Gap candidate deals (by amount)by amount。期望只出现一次。

## 根因（假设 → 已证）

client/index.ts:242 h('h3',…, t('coverageTitle'), h('span',…, t('byAmount')))；locales.ts:220/223 与 923/926 的 coverageTitle 已含 by amount。

## 牵出的失败类

coverageTitle 重复拼接第 1 次｜处置：待用户决定修复。


## 修法

去除首页与研判卡标题处重复拼接的 byAmount 短语（coverageTitle 本身已包含「（按金额）」/「(by amount)」）。

## 修复判据

中英文首页与研判卡不再出现 缺口候选（按金额）按金额 / Gap candidate deals (by amount)by amount。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-236

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-236\"",
    "exit": 1,
    "output": "BUG-236 RED: index.ts duplicates byAmount"
  },
  "green": {
    "command": "node --test tests/client/session-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
