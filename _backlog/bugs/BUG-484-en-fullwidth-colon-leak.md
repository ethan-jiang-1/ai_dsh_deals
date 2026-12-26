---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-484：EN 新文案泄漏中文全角冒号 U+FF1A（ArchetypeHub ×2、原文读取失败、evidence-workbench）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`archetype-hub-view.ts:774,910` `${t(...)}：`；`deal-brief-drawer.ts:754` `${t('originalFailed')}：...`；`evidence-workbench.ts:132` 同型。

## 去重

无同题（BUG-455/456 是别的 EN 面泄漏，非 U+FF1A）。
