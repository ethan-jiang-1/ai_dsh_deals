---
status: 已修
severity: P2
opened: 2026-12-27
source: toolchain
---

# BUG-457：E2E --replay 不从 run 目录自带 fixture 还原，篡改 fixture 仍 PASS

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

复制通过 run 到 /tmp 并篡改 fixture 后实跑 --replay，仍 PASS 且读原 manifest.fixtureDir 绝对路径

## 症状

`node probes/e2e/runner.ts --replay <run-dir>` 不读取 `<run-dir>/fixture/`，而是使用 `manifest.fixtureDir` 里写死的绝对路径。把一份通过的 run 目录复制到 /tmp 并篡改 `fixture/**` 后 replay 仍然 PASS，oracle 读到的还是原绝对路径 fixture（totalDeals=111）。run 目录一旦归档/移动/删除，replay 直接报 `Replay fixture bundle does not exist`，`--replay` 宣称的“可还原自包含”不成立。

## 复现

```sh
cp -R runtime/e2e-runs/20261226-121637-us-v8-16 /tmp/deals-hunt-e2e-tooling/replay-copy-us-v8-16
for f in $(find /tmp/deals-hunt-e2e-tooling/replay-copy-us-v8-16/fixture -type f); do echo TAMPERED > "$f"; done
node probes/e2e/runner.ts --replay /tmp/deals-hunt-e2e-tooling/replay-copy-us-v8-16 --out /tmp/deals-hunt-e2e-tooling/replays
```

实际：`✓ REPLAY US-V8-16: PASS (1 steps, 60 reqs, 25920ms)`，trace 仍是 `totalDeals=111`；被篡改的 fixture 完全未生效。预期：replay 读 `<run-dir>/fixture/`，篡改后 oracle 必须失败或明确报 fixture 不一致。

## 预期合同

`--replay <run-dir>` 的 fixture 应来自该 run 目录自带的 `fixture/` bundle，目录复制/移动后仍能独立重放（RE-61 场景还原 / 可漂移资产）。

## 根因（已证）

- `probes/e2e/runner.ts:1551`：`replayDataDir: manifest.fixtureDir`，未用 `join(replayDir, 'fixture')`
- `probes/e2e/runner.ts:1152`：直接 `restoreFixtureFromBundle(options.replayDataDir, ...)`
- `probes/e2e/recorder.ts:227-228`：`manifest.fixtureDir` 写的是绝对路径

## 去重

`_backlog/bugs` 无活跃卡；`_archived/fixed_bugs` 未搜到同题（grep replay/fixtureDir/--replay）。


## 修法

manifest 只写相对 `fixtureDir: "fixture"` 与 cwd-relative `replayCommand`；`--replay` 改为固定从 `join(replayDir, "fixture")` 还原并校验 bundle 存在，不再读 manifest.fixtureDir。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——run bundle 的 fixture 自包含成为唯一真源，回放不再依赖本机绝对路径。

## 修复判据

复制通过的 US-V8-12 run 到 /tmp 后 `--replay` 仍 PASS；把副本 `fixture/**` 改 TAMPERED 后 replay FAIL；manifest.fixtureDir == "fixture"、replayCommand 不含绝对 run dir、产物 grep 不到 /Users/。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

变更：recorder.ts 的 manifest 与 replayCommand 改相对路径；runner.ts 的 --replay 固定 `join(replayDir, "fixture")` 并校验存在；新增 portability 测试。验证：复制 `/tmp/deals-w1-e2e10/20261227-021248-us-v8-12` → replay PASS；把副本 fixture 改 TAMPERED → replay FAIL（waitFor archetype-hub-view 15s，因 fixture 真被读到）；单测 17/17。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/recorder.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ recorder artifacts never persist absolute local paths and manifest paths stay portable — fixtureDir was '/var/folders/…/fixture' (expected 'fixture'), replayCommand embedded the absolute run dir"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 manifest.fixtureDir 是 run 的永久路径、--replay 回读本机原目录即可；实测复制 run 后仍读旧绝对 fixture、篡改无效，已改为 run-relative fixture 并在 replay 时只读 <run-dir>/fixture。"
}
```
