---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-196：L1 段落中间出现 # 标题行时摘录被拼成原文不存在的字符串，整份 L1 证据降为待核实

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 L1 段落解析差分：合规 Markdown 在无空行块中间夹一行 # 标题，核对 l1 paragraph excerpt 是否为原文子串与 checker.check 结果

## 症状

L1 导出段落里若同一无空行块中间夹一行 # 小标题（合法 Markdown：正文1\n## 竞品分析\n正文2），paragraphsOf 逐行删标题后直接 join('\n')，把标题两侧文本拼成原文不存在的字符串：excerpt=客户已经启动选型，\n竞品已经进入第二期交流。checker.check → {verified:false, reason:'原文摘录在当前原文文件中找不到'}。runHealth 的 competitor、stagnation 因此从「已发现」变「待核实」，整份 L1 证据失效。

## 分诊与授权

- 严重级：P1 — 合规 Markdown 让 L1 证据全部校验失败、真实风险结论降级（证据核实错误）。
- 表面 / 边界：engine l1 paragraphs + evidence 校验 / ② 行为
- DSH 不变量：证据必须字面可校验
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-l1-midheading.ts（lead 复跑 exit 0）：

  输入段落：客户已经启动选型，\n## 竞品分析\n竞品已经进入第二期交流。
  excerpt = 客户已经启动选型，\n竞品已经进入第二期交流。
  checker.check → {verified:false, reason:'原文摘录在当前原文文件中找不到'}
  runHealth 的 competitor、stagnation 都是 待核实

期望：按原文整段（或按标题拆段）取出的摘录必须能在文件中字面找到，competitor 应 已发现。

## 根因（假设 → 已证）

l1.ts:99-104 paragraphsOf 逐行删标题后直接 join('\n')，把标题两侧文本拼在一起；evidence.ts:287 做字面 includes（EVIDENCE.md:34 要求 excerpt 字面出现）。

## 牵出的失败类

L1 段落摘录失效，第 2 次｜BUG-016 邻接残留（其修法逐行剔除标题后产生不连续摘录）｜处置：待用户决定修复。


## 修法

paragraphsOf 在块内遇到 Markdown 标题行时切段，不再丢掉标题后把上下两行拼成原文不存在的字符串。

## 修复判据

段中夹 ## 标题行的 L1 摘录均为原文连续字面子串，createEvidenceChecker 返回 verified=true。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-196

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-196: 合法 Markdown 中夹标题的摘录未通过字面校验"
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
