---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-366：EN 模式动态横幅走服务端中文 message：undo 成功/失败与 save 失败横幅破 EN 零中文

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G：有状态 hook 在 EN 下触发 undo/save 失败，横幅出现 已撤销上次保存并恢复上一版规矩 等中文

## 症状

EN 模式下动态横幅走服务端中文 `message`（undo 成功/失败、save 失败）：`archetype-hub-view.ts:553-555` 失败用 `json?.message ?? t('studioSaveErr')`（服务端 message 是中文），`:561` undo 成功用 `json.message ?? t('studioSavedOk')`，`:520-522` save 失败同理。实测 EN undo 横幅 `已撤销上次保存并恢复上一版规矩`、has CJK true。违反 V7.2「EN 零中文」合同（Note:22、ARCHITECTURE.md:161）。

## 分诊与授权

- 严重级：P2 — 仅文案/本地化（非错误结论或状态丢失），但违反 EN 零中文门禁；静态 SSR 测试只覆盖静态文案，动态状态路径未覆盖。
- 表面 / 边界：`client/archetype-hub-view.ts` 的动态 persist banner / ④ 文案
- DSH 不变量：EN 零中文
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/test-en-undo-cjk.ts`
边界：`archetype-hub-view.ts:553-555,561,520-522`；服务端中文 message 源 `archetype-override-store.ts:864,978,997,907` — 实际输出：

```text
undo btn exists? true
EN undo banner: 已撤销上次保存并恢复上一版规矩
has CJK? true
EN error banner: 没有可撤销的历史保存记录
```

期望：EN 下显示英文（t(...) 或按 code 映射），不得出现中文。

## 根因（假设 → 已证）

动态横幅优先取服务端中文 `message`，没有按 locale 选文案。

## 牵出的失败类

服务端中文字符串直出 EN 动态状态（server message leaks CJK）｜处置：本轮仅建卡。

## 修法

EN 动态横幅不回显服务端中文 message，isEn 回退 t() 英文。

## 修复判据

回归测试 `tests/client/archetype-studio.client.test.ts`（含 BUG-366）通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts",
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/deal-canvas-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "packages/dsh-deals-companion-template/src/index.ts",
    "tests/client/session-desk.client.test.ts",
    "tests/client/archetype-studio.client.test.ts",
    "tests/client/deal-canvas.client.test.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/engine/phase2-audit-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-366' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-366 新回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-366' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "en-dynamic-banner-server-message",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
