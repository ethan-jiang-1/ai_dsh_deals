# @local/dsh-deals-companion-template（Layer 2 伴生 Bundle 模板）

这是一个**零外部运行时依赖、私有非发布**的 Layer 2 伴生 Bundle 模板，演示如何在**零修改 `packages/dsh-deals-butler/presets/deals.patch.yml`** 的前提下扩展生意管家：

- `cordis.patch.yml` 只挂载 1 条 Host 行（`deals-companion-template`），绝不覆盖 `preset-deals`；
- `src/index.ts` 通过 `inject = ['dealsArchetypes']` 注册：
  1. 镜像 `archetypes/02-trade-epc/{economics.override.json,SKILL.override.md,workflows.override.json}`；
  2. 自定义轻流程 `archetypes/_shared/workflows/wf-companion-epc-margin-guard/`；
  3. 经 Host `dealsArchetypes.evaluateBaseDeal()` 单一网关转发的 trade-epc 自定义算子（模板**不复制**算账代码；同口径由 Host 单一事实源负责，避免 BUG-255 → BUG-372 的复制漂移复发）；
- 卸载或 `ctx.effect` 清理时调用返回的 disposer，干净回退到 Layer 0（+ 工作区 Layer 1 纯数据叠加）。
