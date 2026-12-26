---
status: 已修
severity: P2
opened: 2026-12-27
source: audit
---

# BUG-462：E2E 产物泄漏本机绝对路径 /Users/…，脱敏只覆盖 token=

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

grep -rl /Users/ runtime/e2e-runs → 177 文件 54 run-dir（manifest/report/trace/dump）

## 症状

recorder.ts 头注释自称 “All URLs, errors, and logs are redacted via redactToken before persisting”，但只对 `token=...` 做了替换。run 产物里遍布本机绝对私路 `/Users/bowhead/...`：扫描 runtime/e2e-runs 时 177 个文件 / 54 个 run-dir 含 `/Users/`——manifest.json 54、report.md 54、trace.jsonl 49、failure-dump.json 20。来源是 manifest.fixtureDir、replayCommand、trace/failure 的 screenshot 绝对路径、report 的 Replay 行。产物要发给人或归档就会泄漏用户名路径。

## 复现

```sh
grep -rl '/Users/' runtime/e2e-runs | wc -l   # → 177
grep -rl '/Users/' runtime/e2e-runs | sed 's|^runtime/e2e-runs/[^/]*/||' | sort | uniq -c
# → 54 manifest.json / 54 report.md / 49 trace.jsonl / 20 failure-dump.json
```

token 本身已正确脱敏（74/74 `token=<redacted>`），问题只在绝对路径。

## 预期合同

落盘产物只存 run 相对路径或脱敏用户名；`recorder.ts:5` 的脱敏声明应覆盖路径、replayCommand、截图路径。私有仓不外发，但 E2E 产物用于分享/归档时同样不能带本机绝对私路（AGENTS.md 硬约束 11）。

## 根因（已证）

`probes/e2e/recorder.ts:227-228,268-273,296,314,380`；`probes/shared/page-diagnostics.ts:62-64` 的 redactToken 仅替换 token。

## 去重

无同题归档卡。


## 修法

引入 `redactE2eArtifact`（token + home/cwd/用户路径）替换 recorder 所有落盘写入；manifest 的 fixtureDir/replayCommand 改相对路径；`saveScreenshot` 返回 run-relative 路径；trace/failure dump/report 全链复用。

## 牵出的失败类

同机制再次发生｜mistakeClass: observability-and-redaction｜处置：L1 类修——脱敏集中在 recorder 的唯一落盘函数，就地产出相对路径。

## 修复判据

manifest/report/trace/failure-dump/console/server.log 均无 /Users/ 本机绝对路径；screenshot 为 run-relative；token 仍被替换；manifest.fixtureDir == "fixture"；真实 e2e run 产物 grep 不到 /Users/。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：单测断言 /Users/ 路径（构造）经 redactE2eArtifact 全路径脱敏、screenshot 相对路径、manifest 不含绝对 run dir，17/17；真实 W1 run 目录 grep /Users/ 0 命中。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/recorder.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ recorder artifacts never persist absolute local paths ... — actual '/var/folders/…/fixture' vs 'fixture'；产物含 /Users/alice/…"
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
  "premiseFalsified": "原前提假设 redactToken 已覆盖持久化脱敏、路径可继续写绝对；实测 177 个产物文件泄漏 /Users/，已用统一 redactE2eArtifact 与 run-relative screenshot/manifest 替换。"
}
```
