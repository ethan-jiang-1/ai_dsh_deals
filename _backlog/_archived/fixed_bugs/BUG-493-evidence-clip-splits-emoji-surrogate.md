---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-493：clip() 按 UTF-16 截 700 切断 emoji 代理对，证据高亮出现孤立 \ud83d

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-surrogate2：699a+😀 的 document 证据 excerpt isWellFormed false，verified:true highlight start73 end773

## 症状

`clip()` 按 UTF-16 码元截 700 会切断 emoji 代理对：699 个 a + 😀 的 L1 段落被系统截成 document 证据后，`documentEvidence.excerpt` 结尾是孤立 `\ud83d`（isWellFormed()===false）；`/deals-butler/evidence` 返回 verified:true，`highlight {start:73,end:773}`，`text.slice(73,773)` 正好 700 且以孤立的 `\ud83d` 结束，展示时末尾替换符。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-surrogate2.ts
# excerpt isWellFormed false tail "aa\ud83d…"
# verified true highlight {"start":73,"end":773}
# slice isWellFormed false sliceLen 700
```

## 预期合同及出处

EVIDENCE.md:44 系统截断摘录（以 … 结尾）允许前缀定位并高亮；DATA-CONTRACT.md:66「原文摘录按字面找到」。截断应走码点而不是码元。

## 根因（已证）

`engine/evidence.ts:83-85` `text.slice(0, max)`；对应前缀比较 `evidence.ts:339-345` 是 UTF-16 includes。

## 去重

archive 无 surrogate/emoji/isWellFormed/代理项。


## 修法

`evidence.ts` 导出 `clipUtf16Safe`：超过上限时若末位是高位代理（D800–DBFF）则回退 1 码元再补 `…`；`presentation-meta.ts` 的 160 字 chip 截断复用该 helper（保留 raw.length≤160 原样返回，避免丢掉合法末字符）；`documentEvidence` 仍走原 clip 包装。

## 牵出的失败类

同机制再次发生｜mistakeClass: evidence-provenance-and-scope｜处置：L1 类修——所有摘录截断走同一个 UTF-16 边界安全 helper。

## 修复判据

699a+😀 的 document excerpt well-formed 且为 699a+…；158a+😀 的 presentationMeta chip 仍 well-formed；恰好 160 码元摘录原样保留；前缀高亮仍能命中。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：W3 测试 5 pass；P1 测试改用 ES2022 本地 well-formed 判定（不调 String.isWellFormed）；presentationMeta 边界 160 原样与 158a+😀 原样均补测；pnpm typecheck 0。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/engine/ledger-evidence-invariants.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 1,
    "output": "旧 clip(699a+😀) → excerpt 结尾孤立 \\ud83d（well-formed false），presentationMeta chip 也劈开代理对"
  },
  "green": {
    "command": "node --test tests/engine/ledger-evidence-invariants.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/ledger-evidence-invariants.contract.test.ts"
  },
  "mistakeClass": "evidence-provenance-and-scope",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 text.slice(0,700) 截断不会撕裂 UTF-16 代理对；实测 699a+😀 的 document excerpt 以孤立 \\ud83d 结尾（isWellFormed false），已让边界遇高代理时回退 1 码元，并让 presentationMeta 共用同一 helper。"
}
```
