---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-317：历史快照沿用 64 KiB 单文件上限：一次合法大保存后下一次保存/重置 500，只有 undo 能解锁

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane C：saveArchetypeOverride 经正规入口保存 300 个 costAdjuster（economics 64,642B, ok:true）后再微小 save/reset 均抛 64 KiB 上限 → Host 500；engine 与 route 两层复现

## 症状

经正规 `saveArchetypeOverride()` 得到 `ok:true` 的合法状态（300 个 costAdjuster，`economics.override.json` 64,642B）之后，**下一次任何微小保存**都抛 `配置文件超过 64 KiB 安全上限`（Host 路由返回 500 `OVERRIDE_WRITE_FAILED`），`resetArchetypeOverride()` 也一样；只有 `undo` 能解锁。原因是 `pushHistorySnapshot()` 把 priorFiles 三个文件的完整内容装进一个快照 JSON 再交给 `atomicWriteUtf8()`，而后者对**所有**写入（含 `.history/` 快照）都套了 `MAX_STUDIO_OVERRIDE_FILE_BYTES = 65_536`。另：手写 107KB 的 Layer 1 文件（loader 上限 5 MiB，warnings 0、600 个 adjuster 全载入）后，任何 studio 小保存也被 `VALIDATION_FAILED` 拒。

## 分诊与授权

- 严重级：P1 — 合法保存把工作室唯一的保存与重置通道永久卡成 500（主路径被状态卡死）；DATA-CONTRACT:265 规定 Layer 1 文件上限是 5 MiB，64 KiB 只是**流式请求体**上限（owner Note:17），不是 history 快照上限（Note:18「有界保留最近 10 份」）。
- 表面 / 边界：`engine/archetype-override-store.ts` × `host/index.ts` POST 路由 / ② 行为
- DSH 不变量：fail-loud 但不得把合法状态锁死
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c2-history-snapshot-64k.ts`（engine）；`node /tmp/bughunt-r5/lane-c/c2c-host-500.ts`（Host）
边界：`archetype-override-store.ts:190-193`（atomicWriteUtf8 的 64 KiB 上限）、`:285-294`（pushHistorySnapshot）、`:858`/`:990`（save/reset 先 pushHistorySnapshot，只 catch SymlinkRejectedError）、`host/index.ts:602-604`（异常 → 500）— 实际输出：

```text
n 300 ok, file bytes 64642
NEXT small save -> "THREW: 配置文件超过 64 KiB 安全上限"
RESET -> "THREW: 配置文件超过 64 KiB 安全上限"
UNDO -> {"ok":true, ...}
first (large but valid) save -> 200 true savedFiles= [ 'economics.override.json' ]
next tiny save -> 500 {"ok":false,"code":"OVERRIDE_WRITE_FAILED","message":"保存审单规矩失败，未改动业务账本。"}
```

期望：快照写入不应受单文件 64 KiB 上限约束（或按前态合理分块/放宽）；`save`/`reset` 不应在合法状态上抛 500。

## 根因（假设 → 已证）

`atomicWriteUtf8`（`:190-193`）的 64 KiB 上限本意是 studio 单文件，但 `pushHistorySnapshot`（`:285-294`）把完整 priorFiles 打包的快照也走同一函数，超过 65,536B 即 throw；`save`/`reset` 先 `pushHistorySnapshot`（`:858`/`:990`）且只 catch `SymlinkRejectedError`（`:869-874`），异常逃逸到 Host 变 500。`validateEconomicsPayload` 的合并输出校验也复用了 64 KiB 上限（c2b）。

## 牵出的失败类

历史快照与配置正文共用同一大小上限，写入后永久卡死（snapshot limit lockout）｜处置：本轮仅建卡。
