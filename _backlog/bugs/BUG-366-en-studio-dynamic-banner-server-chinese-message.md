---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-366：EN 模式动态横幅走服务端中文 message：undo 成功/失败与 save 失败横幅破 EN 零中文

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane G：有状态 hook 在 EN 下触发 undo/save 失败，横幅出现 已撤销上次保存并恢复上一版规矩 等中文

## 症状

EN 模式下动态横幅走服务端中文 `message`（undo 成功/失败、save 失败）：`archetype-hub-view.ts:553-555` 失败用 `json?.message ?? t('studioSaveErr')`（服务端 message 是中文），`:561` undo 成功用 `json.message ?? t('studioSavedOk')`，`:520-522` save 失败同理。实测 EN undo 横幅 `已撤销上次保存并恢复上一版规矩`、has CJK true。违反 V7.2「EN 零中文」合同（Note:22、ARCHITECTURE.md:161）。

## 分诊与授权

- 严重级：P2 — 仅文案/本地化（非错误结论或状态丢失），但违反 EN 零中文门禁；静态 SSR 测试只覆盖静态文案，动态状态路径未覆盖。
- 表面 / 边界：`client/archetype-hub-view.ts` 的动态 persist banner / ④ 文案
- DSH 不变量：EN 零中文
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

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
