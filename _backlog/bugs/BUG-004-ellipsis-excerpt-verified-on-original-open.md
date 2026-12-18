---
status: 排查中
severity: P1
opened: 2026-12-18
source: contract
---

# BUG-004：打开原文把未通过校验的省略号摘录标成 verified 并高亮

> 严重级别：P1｜发现：2026-12-18｜状态：排查中

## 抓法

证据对照脚本：同一省略号摘录分别走 checker.check 和 checker.inspect/readOriginalEvidence，发现 verified 相反。

## 症状

信号摘录为 `友商已经进入二期…`（末尾省略号），原文件只有 `友商已经进入二期。`。风险引擎按字面校验把 `competitor` 降为 `待核实`，证据对象 `verified: false`；但 `/deals-butler/evidence` 的「打开原文」路径通过 `createEvidenceChecker.inspect` 去掉末尾 `…` 后做前缀匹配，返回 `ok: true, verified: true` 和 `highlight`。同一个证据在风险和原文抽屉里得到相反的核验结论。

`docs/design/EVIDENCE.md:34` 要求摘录按字面出现，`:43` 要求摘录找不到时 `verified: false` 并给原因。

## 分诊与授权

- 严重级：P1 — 证据信任面出现假阳性「已核对」和错误高亮，可能让人以为原文支持不存在的摘录。
- 表面 / 边界：engine/evidence（`inspect`）→ `readOriginalEvidence` → Host evidence route → 证据抽屉 / ② 行为 + 真实 route 载荷
- DSH 不变量：fail-loud（原文不一致必须显示未通过）
- 触及面：现有文档写明的证据核验行为
- 授权：自授权（P1/P2 修理型；本轮只报不修）

## 复现

复现状态：稳定 — 临时引擎脚本 + route ID 路径

```sh
node /tmp/engine-core-probe/ellipsis-false-verify.ts
node /tmp/health-l1-xlsx-probe/case-ellipsis-snapshot-route.ts
```

关键观测：

```text
health state: 待核实
evidence stored: {"verified":false,...,"reason":"原文摘录在当前原文文件中找不到"}
checker.check: {"verified":false,...}
checker.inspect: {"verified":true,"start":0,"end":8}
evidence drawer: {"ok":true,"verified":true,"highlight":{"start":0,"end":8}}
snapshot evidence: ev_1db8affc3025413940d8 verified false
through evidence id: true true {"start":0,"end":6}
```

边界：`inspect` 返回与 Host route 的真实返回；没有在真实浏览器点开（但抽屉直接消费该响应）。`documentEvidence` 对 700 字系统截断会用 `…` 标记，这条路径本身可能合理；缺陷在于用户自己提供、字面不存在的省略号也被当成系统截断。

## 根因（已证）

`readSourceFile`/`createEvidenceChecker.inspect` 对任何以 `…` 结尾的摘录都去掉末字符做前缀匹配；`readOriginalEvidence` 调用 `inspect` 并忽略快照证据上已有的 `verified: false`，所以原文预览把未通过校验的证据重新算成通过。

## 牵出的失败类

同一机制第 1 次：系统截断和用户字面摘录共用一个前缀匹配规则，`check`（健康）与 `inspect`（打开原文）对同一摘录得出相反结论。

## 修法（初步）

只对系统明确截断的摘录允许前缀匹配（例如带可信截断标记或来自 `documentEvidence` 的 clip 元数据），用户提供的字面摘录必须精确匹配；原文预览复用证据自身的核验状态，不另算一套。
