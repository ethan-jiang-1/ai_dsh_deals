---
status: 已修
severity: P2
opened: 2026-12-27
source: toolchain
---

# BUG-461：E2E failure-dump 缺 stack/console/network，失败现场不足以复盘

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

读真实失败 run 20261227-005210-us-v8-02 的 failure-dump.json 缺 stack/console/network，snapshot 只留 4 字段

## 症状

E2E 失败现场不足以独立复盘：真实失败 run 的 `failure-dump.json` 只有 `scenarioId, stepId, action, error, url, viewport, bodyExcerpt, snapshotMeta(4 字段), screenshot, runtimeIssues`；没有 `stack`、没有 console、没有 network（该 run 有 61 行 `network.jsonl` 未汇总进 dump），console.jsonl 也没有生成。`session.step` 里失败截图是 `try/catch {}` 吞掉，截图缺失也无原因记录。`snapshotMeta={status:200,ok:true,ledgerSignature}` 只保留 4 字段而非完整 snapshot/state。

## 复现

```sh
node -e 'const d=require("./runtime/e2e-runs/20261227-005210-us-v8-02/failure-dump.json"); console.log(Object.keys(d)); console.log(Object.hasOwn(d,"stack"), JSON.stringify(d.snapshotMeta))'
# → keys 无 stack/console/network；false {"status":200,"ok":true,"ledgerSignature":"a13aa7839bec63af"}
```

## 预期合同

失败现场要有可复盘闭环：error stack、当前 step 前后的 console、相关 network 请求、完整 snapshot/state 摘要、截图及截图失败原因；RE-61 的 Repro-First / 断点即留痕原则。失败 dump 自身也要写全。

## 根因（已证）

`probes/e2e/session.ts:1029-1068`（只 errMsg + 4 字段 snapshot 摘要）、`:1032`（screenshot 失败 catch 忽略）；`probes/e2e/recorder.ts` FailureDump 接口也没有这些字段。

## 去重

无同题归档卡。


## 修法

FailureDump 增 stack/console/network/durationMs/screenshotError 并把 snapshotMeta 扩为完整 snapshot（status+payload）；E2eRecorder 保留 console/network 缓冲并导出 Tail；session.step 失败时收集并写全；console 全级别入 console.jsonl。

## 牵出的失败类

同机制再次发生｜mistakeClass: observability-and-redaction｜处置：L1 类修——失败现场由 recorder 合同强制收齐，不靠每个 step 自行拼摘要。

## 修复判据

失败 dump 含非空 stack、console 数组、network 数组、完整 snapshotMeta（含 dealBoard 等）、screenshotError 与 durationMs；缺字段在 TypeScript 合同下不通过；真实失败 run 的 failure-dump.json 完整可复盘。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

变更：recorder.ts FailureDump 接口与 writeFailureDump、console/network 缓冲+Tail；session.ts step 失败收集 stack、完整 snapshot、截图失败原因、durationMs 并写入；console 全级别记录。验证：单测 17/17。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/session.ts",
    "probes/e2e/recorder.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ failure dump carries stack, console, network, full snapshot and screenshot failure reason — 旧 FailureDump 接口/写入无 stack、console、network、snapshot 完整字段"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "observability-and-redaction",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设失败 dump 只记 errMsg 与 snapshot 四字段就够复盘；实测缺 stack/console/network/完整 snapshot/截图失败原因，已把完整失败现场纳入 FailureDump 合同与 recorder 缓冲。"
}
```
