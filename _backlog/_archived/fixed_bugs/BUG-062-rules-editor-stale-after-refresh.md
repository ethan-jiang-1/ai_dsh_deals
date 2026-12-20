---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-062：规则编辑器的 editedRef 一旦置真永不复位（即使改回原值）：刷新后输入仍停在旧口径，预览/导出静默用旧值覆盖刚刚加载的新规则

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/状态机 + RE-31 差分：用 React hook 运行时/SSR 挂载客户端组件，复现 repro-rules-editor-stale-after-refresh.ts（exit 1 = 复现）；同事实 engine 输出为 oracle

## 症状

CustomizationStudio 的 editedRef 在第一次 onChange 置 true，useEffect 中 if (!editedRef.current) 才从 loadedThreshold/loadedFloor/loadedTarget 重新同步。即使把输入改回与已加载值相同（63→62.5），editedRef 仍为 true；随后 规则.json 被外部改到 7000 并点「重新读取」，输入仍是 62.5，threshold preview/导出的 rulesOverrides 仍带 6250（useMemo 的 edits 用旧输入值），且界面上没有 dirty/stale 提示。对照：新挂载（无编辑历史）会显示 75。

预期：编辑器在用户没有未保存修改（文本等于加载值）时，刷新应跟随新的 effectiveRules；若保留用户编辑，应显式标记「未保存修改 / 相对新口径已过期」，而不是静默用旧的 6250 覆盖刚加载的 7000。

## 分诊与授权

- 严重级：P2 — 规则编辑器 editedRef 永不复位；编辑过再把值改回原值后刷新，输入/预览/导出仍用旧 62.5 覆盖新 70，且没有 dirty/stale 提示。
- 表面 / 边界：客户端面板 / 首页三问交互状态 / ③ 行为（React 组件/状态机脚本）
- DSH 不变量：不适用（本轮是 UI 状态与渲染投影）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-rules-editor-stale-after-refresh.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/operations/OPERATIONS.md#首页三问 — 「规则与血缘」只保留业务级…支持精确小数百分比回填、增量保留原 规则.json 自定义字段与一键复制/下载
- docs/verification/VERIFICATION.md:69 — 改 63.5% 输出 6350 bps…恢复生效值后正常…写盘修改 规则.json 后刷新输入变为 70、预览保留新值
- docs/design/ARCHITECTURE.md#同一事实一个-owner — 同一事实只在一个 engine helper 里推导；规则默认值与合并校验 owner 是 rules-core

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/client/customization-view.ts:24-35 — editedRef 只在 onChange 置 true、只在 handleReset 置 false；文本改回加载值也不会清掉，refresh 时 useEffect 不同步
- packages/dsh-deals-butler/src/client/customization-view.ts:37-63, 172-194 — ruleValidation.edits 由旧输入计算，exportedRulesJson / mergedPreview / thresholdPreview 都用它

自证伪：
- 脚本先证明无编辑历史的刷新会更新（fresh mount dataC 显示 75），有编辑历史（即使改回原值）则停在 62.5。
- 确认 UI 没有任何 dirty/unsaved 提示：只有 ruleValidation.errors（此时没有错误）。
- 确认不是「用户有意的未保存编辑」的情形：输入已经回到旧的加载值 62.5，用户没有待实施修改；是 editedRef 把该状态误锁死。
- 确认不是已归档 BUG 或 peer BUG-039/040（合同文档）的重复；本条是 client state latch。

未验证边界：未在真实 harness 里完成 规则.json 外部改写+点击刷新；hook 复现已走同一组 props 刷新/编辑事件。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同与同一事实 owner 修该状态/投影（例如复用 engine 输入边界或同一 evidence 源），并用状态机回归覆盖刷新、同 id 输入变化、往返编辑等相邻情形。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接与负控不回归；补永久守卫（见修法）。

## 复现文件

- [repro-rules-editor-stale-after-refresh.ts](../../../tests/repro/BUG-062/repro-rules-editor-stale-after-refresh.ts)
- [harness.ts](../../../tests/repro/BUG-062/harness.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（先 build client，再红→绿复跑；全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-062\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-062"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-062\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/hunt-client-fixes.client.test.ts"
  }
}
```
