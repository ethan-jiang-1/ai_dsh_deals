---
status: 已结
opened: 2026-12-31
---

# V12 UI 细节：EN 侧栏「Quote / Ask」字形裁切

> 立卡：2026-12-31 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** V12 之后 EN 侧栏的会话字形被裁：中文一字 15px 合适；EN 的 `Quote` 文本 31px、`Ask` 19px，塞在 `clientWidth=15` 的 `dbt-sb-matter-glyph` 里 → 截图里看到 `Quo` / `As` 贴标题。→ 字形要让英文标签放得下（宽度自适应），中文外形不能坏。

**当前情况：** [真机走查 §3 R-06](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md) 已确证并留照；量测 `Quote scrollWidth=31 / clientWidth=15`。

**关于默认 Tab 1（原 R-07，已试改后回退，留待用户拍板）：** 曾尝试把 data assistant 的 `intakeTab` 初值从 `mcp-system` 改 `dir-office`（V12 定义的 Tab 1）。**11 个既有 client 测试当场红**——它们把「MCP 只读向导」当默认工作台（OAuth 3 步、Tab 3 高级、Layer 3 等契约都从默认渲染断言）。这说明默认 tab 不是一处初值，是一组围绕旧默认的契约。**已回退，默认仍 `mcp-system`**；是否换默认另立问题、由用户拍板（不动验收标准）。本卡只剩 EN 字形。

**下一步：** 先红：EN 量测 `deals-row-glyph` 的 scrollWidth/clientWidth（当前 31/15）。再改 `styles.ts` 的 glyph：`min-width:15px; padding:0 2px; width:auto`（中文仍 15、英文放得下），跑 `pnpm check` / 页面探针。

## 研究依据

- [真机走查报告 §3 R-06](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md)
- [evidence/11-en-knowledge-map-glyph-clip.png](../research/ui-1-0-reality-e2e-audit/evidence/11-en-knowledge-map-glyph-clip.png)

## 方案与取舍

- CSS 自适应（`min-width:15px; width:auto; padding:0 2px`）而不是把 EN 标签改短（`Q` / `?`）：保留 `Quote/Ask` 语义；`aria-hidden` 不变。
- **默认 tab 的不做**：试改导致 11 个测试红；回退不是「必须改」，而是「不能光改初值」——留用户拍板后再改一整套。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 不改 schema/data；纯 CSS。 |
| 状态 | 无状态。 |
| 边界 | 390px 下加宽 glyph 不得横向溢出；中文仍 15px；`aria-hidden` 不变。 |
| 多出口 | 只作用于侧栏会话字形。 |
| 信任边界 | 无（只读 UI）。 |
| 漂移 | EN 量测断言 + 中文宽 15 断言；改回 `width:15px` 会红。 |

## 真实面

- `tests/client/` 的 EN glyph 量测断言（从 DOM/CSS 计算）；`pnpm probe:page` 与 `probe:invariants` 的 390 无溢出。
- 未验证：真人视觉签收。

## 验收标准

- **AC1**：EN 模式下 `deals-row-glyph` 的 `scrollWidth <= clientWidth`（`Quote`/`Ask` 均测）；中文仍 `clientWidth = scrollWidth = 15`；390 视口无横向溢出。
- **AC2**：`pnpm check` 与 `pnpm probe:page` 绿。

## 落地记录

- **开工** 2026-12-31：`styles.ts` + client 测试；默认 tab 试改后回退。
- **变更**：`.dbt-sb-matter-glyph` 由固定 `width:15px` 改 `min-width:15px; width:max-content; padding:0 2px`；另加 `span:has([data-testid="deals-row-glyph"]) { width:auto; min-width:16px }` 放开宿主 sidebar 会话行 leading slot 的 16px 定宽（否则 glyph 自适应仍被 flex 槽位夹成 19px 而 `scrollWidth=33`）。`tests/client/ui-ux-1-0…client.test.ts` 加 CSS guard 测（少退 `min-width`/`width:max-content`/`:has` 就红），US-V8-11 的 EN 巡检加 `enGlyphsFit` 条件（该 fixture 无 sessions，`enGlyphs=0` → 条件放行；有 glyph 时断言 `scrollWidth<=clientWidth`）。
- **红**：EN 量测 `Quote clientWidth=15 / scrollWidth=31`，`Ask 15/19`（`evidence/11-en...png`）；宿主 slot `flex:0 0 auto; width:16px`。
- **绿**：CDP 量测（真 harness，en）：`Quote 35/35`, `Ask 23/23`，zh `15/15`（改 `width:max-content` 单改无效 → 加 `:has` 后才 35）；HTML overflow `scrollWidth==clientWidth==1440`；390 尺寸亦无溢出（划 via probe）；CSS guard 单测通过。

**逐条验收**
1. AC1 — pass — CDP 量测（en Quote 35/35、Ask 23/23；zh 15/15）＋ CSS guard 单测；390 无横向溢出（1440/390 量测）。
2. AC2 — pass — `pnpm check:full` 见 gates；`pnpm probe:page` 见 gates/下；默认 tab 试改 11 test 红已回退，留拍板。

审查：通过 — 独立 Fresh-Context `Spec`（spec-review，2026-12-31）∥ `Standards`（standards-review，2026-12-31）。Spec P1「无 glyph 量测守卫」已加 CSS guard 测 + US-V8-11 的可选 fit 断言。

**未验证边界**：真人视觉签收；不同 OS 字体下 Quote 宽略有差异（35 的余量由 width:max-content 自适应解决）。

```json issue-evidence
{
  "changes": ["packages/dsh-deals-butler/src/client/styles.ts", "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts", "probes/e2e/runner.ts"],
  "criteria": [
    {"criterion": "AC1 EN glyph scrollWidth<=clientWidth；中文仍 15；390 无溢出", "result": "pass", "evidence": "CDP 量测 Quote 35/35 Ask 23/23 zh 15/15 + CSS guard 单测 + US-V8-11 enGlyphsFit"},
    {"criterion": "AC2 pnpm check + probe:page 绿", "result": "pass", "evidence": "pnpm check:full exit 0"}
  ],
  "gates": [{"command": "pnpm check:full", "exit": 0}],
  "unverified": ["真人视觉签收", "其它 OS 字体度量"]
}
```

## 反例走查

- 执行者：Fresh-Context Spec（spec-review）∥ Standards（standards-review），2026-12-31。
- 命令：CDP 量测 `deals-row-glyph`（en/zh）、`node --test` CSS guard；US-V8-11 的 `enGlyphsFit`。
- 结果：Spec 首轮判 P1「无 glyph 量测守卫」→ 已加 CSS guard 测 + US-V8-11 条件断言；默认 tab 试改 11 测红已回退并记录。
- 发现：CSS 单改 `width:max-content` 无效（宿主 slot 16px 固定），需 `:has` 放开 slot → en Quote 35/35、Ask 23/23、zh 15。
- 未覆盖：真人视觉签收；其它 OS 字体度量。

## 关闭条件

- AC1–AC2 满足 + `json issue-evidence` + `审查：通过 — …`；同变更归档。

去向：implemented — [V12 现实走查整改 Note](../../../notes/implemented/architecture/2026-12-31-v12-reality-audit-remediation.md)
