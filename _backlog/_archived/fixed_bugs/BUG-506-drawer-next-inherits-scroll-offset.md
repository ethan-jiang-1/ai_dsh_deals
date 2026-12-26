---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-506：「下一单」继承上一单滚动偏移：scrollTop 165 → 新单落到底部 32

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

抽屉 1440×700 scrollTop 165 点 v8-drawer-next → 岚山港 scrollTop 32（新单最大值）

## 症状

「下一单」继承上一单的滚动偏移：1440×700 抽屉滚到 scrollTop 165 后点 `v8-drawer-next` → 标题切到岚山港设备数字孪生，scrollTop 变成 32（新单 scrollHeight 654 / clientHeight 622 的最大值，即直接落在底部），而不是新单顶部。

## 复现

```sh
# /tmp/deals-hunt-e2e-browser/runs/manual-zh-20261226170050/findings.json
# scroll-flip-700: beforeFlip 165 → afterFlip {title:"岚山港设备数字孪生", scrollTop:32}
```

## 预期合同及出处

切换单子时 drawer 应回到顶部（新单上下文从头阅读）。

## 根因（已证）

`deal-brief-drawer.ts:362-370` 的 deal.id 重置 effect 不重置 scrollTop。

## 去重

无同题归档卡。


## 修法

`deal-brief-drawer.ts` 的 deal.id effect 增 `briefScrollRef.current=0; bodyRef.current.scrollTop=0`，并保留原 view/reset 逻辑。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——deal 身份切换是独立滚动上下文，必须从顶部开始。

## 修复判据

抽屉 scrollTop 165 后点 v8-drawer-next → 新单 scrollTop=0、标题正确；prev/next 后 briefScrollRef 也归零。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：新增 next deal 重置 scroll 回归通过；真 Chrome scrollTop 165→0；W4 client 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "tests/client/wave2-v8-modal-and-board.client.test.ts"
  ],
  "red": {
    "command": "node probes/e2e/runner.ts --scenario US-V8-02 --out /tmp/deals-hunt-e2e-browser/runs/manual-zh",
    "exit": 1,
    "output": "旧 scroll-flip-700: beforeFlip 165 → afterFlip scrollTop 32（新单最大滚动）"
  },
  "green": {
    "command": "node --test tests/client/wave2-v8-modal-and-board.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/wave2-v8-modal-and-board.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设下一单会自然从顶部开始；实测上一单 scrollTop 165 后点 next → 新单岚山港 scrollTop 32（继承/落到底部），已在 deal.id 改变 effect 重置为 0。"
}
```
