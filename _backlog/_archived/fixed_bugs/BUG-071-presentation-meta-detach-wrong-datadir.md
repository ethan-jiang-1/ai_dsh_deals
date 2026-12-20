---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-071：DSH 在调用 presentationMeta 前 detach 工具结果，rootByResult WeakMap 永不命中：meta.dataDir 指向 Host 默认目录，非默认 dataDir 被误标 evidenceRouteCompatible=true，证据芯片 404 或打开另一套数据目录的证据

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：tools/presentationMeta -> tool.call.toolview evidence chips -> /deals-butler/evidence；用独立 repro repro-01-detach-meta.ts 复现（exit 1）

## 症状

With the DSH value snapshot (detached copy) meta.dataDir = /Users/bowhead/ai_dsh_deals/deals-workspace/生意管家 (Host default) and evidenceRouteCompatible=true; of 9 chips, 8 opened evidence from the Host default dataset (200) and 1 returned EVIDENCE_NOT_FOUND. Tool-visible target = 1,234,567 yuan but Host default target = 40,000,000 yuan. With the SAME object (unit-test style) the result is correct (dataDir=<workspace>/生意管家, compatible=false), which is why tests miss it.

预期：Explicit dataDir '生意管家' resolving to <workspace>/生意管家 (not the Host default demo dataDir) must yield meta.dataDir = <workspace>/生意管家 and evidenceRouteCompatible=false; only evidence from the Host-default dataset may be marked compatible.

## 分诊与授权

- 严重级：P1 — In the real DSH tool pipeline, every deals_* tool card uses the wrong dataDir and can mark evidence from a non-default explicit dataDir as clickable. Clicking then resolves the ID against the Host default dataset: a chip either 404s or silently opens an evidence document/table from a different dataset that happens to share kind+file+locator+excerpt. The tool text and the opened evidence can come from different companies. Break of the '非默认目录显式降级' contract and of cross-exit evidence equivalence.
- 表面 / 边界：工具/Host/证据投影 / tools/presentationMeta -> tool.call.toolview evidence chips -> /deals-butler/evidence
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-01-detach-meta.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/EVIDENCE.md:25 (deals_* output.presentationMeta 复用同一 evidenceIdOf，非默认目录标 evidenceRouteCompatible: false)
- notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md (Decision 3: 非默认目录显式降级)
- docs/design/EVIDENCE.md:41 (/deals-butler/evidence 按当前 dataDir 重算同一份首页快照)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/tools/tooling.ts:227-232, 265-270, 294-299, 325-330 — rootByResult is a WeakMap keyed by the object returned by execute(); presentationMeta reads it to recover the resolved data root.
- packages/dsh-deals-butler/src/tools/presentation-meta.ts:60-71, 73-102, 105-132, 135-169 — When rootByResult.get(value) misses, resolvedDataDir falls back to defaultDataDir; isEvidenceRouteCompatible then compares defaultDataDir with itself and returns true for args.dataDir whose string shape matches the default basename.
- /Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-tools/src/pipeline.ts:672-687 — DSH 0.3.0-rc.4 createSuccessResult: snapshotToolValue(candidate) -> deepFreeze(detached) -> tool.output.presentationMeta(exec.arguments, value). snapshotJsonValue (dsh-util-values/src/index.ts:173, walkJsonValue detach=true) returns a fresh object graph, so the WeakMap key never matches.

未验证边界：Not exercised through a real authenticated browser/session (BUG-025 blocks the real model tool path); the DSH detach path is imported from the installed 0.3.0-rc.4 util and verified to return a new object. No UI click tested.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-01-detach-meta.ts](../../../tests/repro/BUG-071/repro-01-detach-meta.ts)
- [lib.ts](../../../tests/repro/BUG-071/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-071/repro-01-detach-meta.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-071/repro-01-detach-meta.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
