---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-484：EN 新文案泄漏中文全角冒号 U+FF1A（ArchetypeHub ×2、原文读取失败、evidence-workbench）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

EN 字典 SSR 出 <span>ID：</span> 与 Linked review steps：；EN 断网原文错误为 Could not read the original：Failed to fetch

## 症状

EN 模式新增文案泄漏中文全角冒号 U+FF1A（现有 CJK 扫描只查 `[\u4e00-\u9fff]` 漏过）：ArchetypeHub 的 `<span>ID：</span>` 与 `Linked review steps：`（archetype-hub-view.ts:774,910）；原文读取失败行 `Could not read the original：Failed to fetch`（deal-brief-drawer.ts:754）、`evidence-workbench.ts:132` 同型。EN 界面出现中文标点。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-en-punct.mts
# punctuation leaks 2
# ...<span>ID：</span><code>01-fixed-delivery
# ...Linked review steps：</span>...
node /tmp/deals-hunt-adversarial-ux/probe.ts en-error
# .dbt-original-error innerText → Could not read the original：Failed to fetch
```

## 预期合同及出处

V9 AC-7:74 EN 零中文；全角冒号应随 locale 使用 ':'，EN 门禁需覆盖 CJK 标点。

## 根因（已证）

`archetype-hub-view.ts:774,910` `${t(...)}：`；`deal-brief-drawer.ts:754` `${t('originalFailed')}：...`；`evidence-workbench.ts:132` 同型。

## 去重

无同题（BUG-455/456 是别的 EN 面泄漏，非 U+FF1A）。


## 修法

ArchetypeHub 的 archCanonicalIdLabel/archBoundWorkflowsHeading、deal-brief-drawer 的 originalFailed、evidence-workbench 的 originalFailed/reasoning/rulesSource/unknowns 冒号按 `isEn ? ': ' : '：'` 输出。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-i18n-and-boss-jargon｜处置：L1 类修——EN 文案的标点与汉字同属 locale 门禁，统一走 isEn。

## 修复判据

EN ArchetypeHub SSR 无 U+FF1A；EN original error、evidence-workbench 冒号均为 ASCII；zh 仍用全角冒号。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：484 knownBug 转普通 test 通过；W4 client 套件 30/30。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/deal-brief-drawer.ts",
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 1,
    "output": "旧 EN ArchetypeHub leaked fullwidth colon U+FF1A 2 time(s) into EN copy"
  },
  "green": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/e2e-hunt-known-bugs.client.test.ts"
  },
  "mistakeClass": "client-i18n-and-boss-jargon",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 CJK 扫描只查汉字的门禁能抓到 EN 中文标点；实测 ArchetypeHub「ID：」「Linked review steps：」、原文读取失败「original：」、evidence-workbench 的冒号 U+FF1A 漏过，已按 locale 条件改为 ASCII。"
}
```
