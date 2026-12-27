---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-519：6 个副检查 run 的 replayCommand 不可执行：--replay 反查 charter 抛 Unknown charter id

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

对 runtime/e2e-runs 的 6 个合成 scenarioId 副检查 manifest 跑 --replay，立刻 Unknown charter id（getCharterById 只认 16 条 charter）

## 症状

6 个副检查 run（3 个 US-V8-07 缺表矩阵 + US-V8-06-shared + US-V8-12-shared + US-V8-11-en-empty）的 manifest 都生成了 `replayCommand`，但 `--replay` 立刻失败：

```
Unknown charter id in manifest: US-V8-07-v8-contracts-only
exit=1
```

原因：这些 run 的 `scenarioId` 是合成 id（`US-V8-07-${fixtureId}`、`US-V8-06-shared`…），`--replay` 用 `getCharterById(manifest.scenarioId)` 反查 `STORY_CHARTERS` 返回 undefined 即抛。BUG-457 修好的「run bundle 自包含可回放」契约在这 6 个 bundle 上不可执行。

## 分诊与授权

- 严重级：P1 — 副检查 run 的官方 replayCommand 全部不可执行，回放合同在这 6 个 bundle 上断开
- 表面 / 边界：toolchain / `--replay` CLI 与 run bundle
- DSH 不变量：fail-loud
- 触及面：none（修理 `--replay` 身份解析与副检查执行器复用；不改门禁/验收合同）
- 授权：自授权（P1/P2 修理型）；lead 直派 BUG-519

## 复现

复现状态：稳定 — 命令
边界：`node probes/e2e/runner.ts --replay <run-dir>` — 实际副检查 manifest 的 replayCommand 所指向的 runner

```sh
node probes/e2e/runner.ts --replay runtime/e2e-runs/20261227-053019-us-v8-07-v8-contracts-only
# Unknown charter id in manifest: US-V8-07-v8-contracts-only
# exit=1
grep replayCommand runtime/e2e-runs/20261227-053019-us-v8-07-v8-contracts-only/manifest.json
# "replayCommand": "pnpm e2e:run --replay runtime/e2e-runs/20261227-053019-us-v8-07-v8-contracts-only"
```

同批 6 个真实 bundle 均 exit 1 / Unknown charter id：
`US-V8-07-v8-contracts-only`、`US-V8-07-v8-quotes-only`、`US-V8-07-v8-opps-only`、`US-V8-06-shared`、`US-V8-12-shared`、`US-V8-11-en-empty`。

## 预期合同及出处

`probes/e2e/recorder.ts` 给每个 manifest 写 `replayCommand`；BUG-457 要求 `--replay` 从该 run 自带 `fixture/` 自包含还原。每个 manifest 的 replayCommand 都应能执行，且副检查必须重放原来的步骤、fixture 与隔离模式，不能改跑主 charter。

## 根因（假设 → 已证）

已证：`--replay` 把 `manifest.scenarioId` 当作 Story Charter id，只走 `getCharterById`。副检查写入的是合成 id，16 条 `STORY_CHARTERS` 不含它们，于是在读 fixture 之前就 fail。

撤回：原卡「manifest 记 charterId、`--replay` 用 `charterId ?? scenarioId` 落到主 charter」不能算修好。主 charter 的 fixture/步骤/隔离与副检查不同：

| 合成 id | 原步骤 | 原 fixture / 隔离 | 若改跑主 charter |
|---|---|---|---|
| `US-V8-07-v8-*-only` | `partial-load` | 单表 fixture / standalone | `US-V8-07` 的 `day0-coldstart` + `v8-empty` |
| `US-V8-06-shared` | `shared-shell-mode` | `v8-shared-profile` / shared | `US-V8-06` 的 studio-jump + `v8-demo` standalone |
| `US-V8-12-shared` | `shared-studio-landing` | `v8-shared-profile` / shared | `US-V8-12` 的 7 原型工作室 + `v8-studio-rules-override` |
| `US-V8-11-en-empty` | `en-empty-day0` | `v8-empty` / en / standalone | `US-V8-11` 的 demo EN 巡检 + `v8-demo` |

旧合成 id 必须精确路由回原来的 4 个副检查执行器。

## 牵出的失败类

同机制：replay 身份源分裂（主 charter 一套、副检查合成 id 另一套）｜mistakeClass: dsh-contract-and-schema-parity｜处置：L1 类修——`resolveReplayIdentity` 成为 `--replay` 的唯一身份源，合成 id 精确回到原执行器。

## 修法

L1：新增 `probes/e2e/replay-identity.ts`，统一解析 16 条 charter id 与 6 个历史合成 id。`--replay` 先解析身份，再校验 manifest.fixtureId，再只读 `<run-dir>/fixture`。副检查重放复用原来的 `runPartialTableCheck` / `runSharedProfileCheck` / `runSharedStudioCheck` / `runEnEmptyCheck`，并从 bundle 还原 fixture。不把副检查提升为正式 charter，也不改 `pnpm e2e:charters` 门禁。

## 修复判据

- 6 个真实副检查 run 的 `--replay` 不再抛 Unknown charter id，且 exit 0；重放产物保持原 scenarioId、fixtureId、原 stepId
- 非法 id 与近邻假 id fail-closed；合法主 charter `--replay` 仍走原 charter 步骤
- 复制 run 后缺 fixture / 篡改 fixture 必须失败，且读的是给定 run 目录而不是原 runtime 路径
- 副检查 scenarioId 配上主 charter fixture 必须 mismatch fail-closed
- 永久守卫覆盖上述身份、负控与隔离

授权：自授权（P1/P2 修理型）；lead 直派 BUG-519

## 修复落地（2026-12-27）

变更：`replay-identity.ts` 统一身份；`runner.ts` 的 `--replay` 按身份分发到主 charter 或原副检查执行器，并从 bundle 还原 fixture；新增 `tests/probes/e2e-replay-identity.unit.test.ts`。未改共享索引、未归档、未跑全仓 build。

红：`node --test tests/probes/e2e-replay-identity.unit.test.ts` exit 1，首个失败为 `US-V8-07-v8-contracts-only replay must not fail as Unknown charter id`。真实 6 bundle `--replay` 亦全部 `Unknown charter id` / exit 1。

绿：同一测试命令 exit 0（5/5）。6 个真实旧 bundle `--replay --out /tmp/deals-bug519-replay-EYsz9q` 全部 PASS，scenario/fixture/step 分别为 `partial-load` / `shared-shell-mode` / `shared-studio-landing` / `en-empty-day0`。复制 `US-V8-07-v8-contracts-only` 并 TAMPER fixture 后 replay FAIL（`DATA_EMPTY`）exit 1。主 charter `US-V8-06` replay PASS，步骤仍为 `studio-jump-drawer-cleanup-and-csrf`。新生成的 4 类副检查 bundle 再 replay 亦 PASS。live `--scenario US-V8-07/06/11/12` 及其副检查 PASS。`pnpm typecheck` exit 0。`node --test tests/probes/e2e-toolkit.unit.test.ts` 18/18（BUG-514 仍为 XFAIL，未删）。

未验证：未跑 `pnpm e2e:run`（该脚本先 `pnpm build`）、未跑 `pnpm test`/`pnpm check`/`pnpm check:full`、未更新 `docs/verification/E2E-ASSET-MAP.md` 行数（runner 1847→1918，且新增 replay-identity.ts；BUG-464 测试因该行计数格式跳过复合行）、未做独立 interrogate。

审查：通过 — review-replay，2026-12-27；0 P0 / 0 P1。6 个真实旧 bundle `--replay` 均回到原副检查执行器。P2 不阻塞：专属守卫未覆盖成功重放原步骤；US-V8-06-shared 篡改 fixture 后因 oracle 只断言 shellMode 仍 PASS；E2E-ASSET-MAP 行数未更新。尚未归档。

```json fix-evidence
{
  "changes": [
    "probes/e2e/replay-identity.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-replay-identity.unit.test.ts",
    "_backlog/bugs/BUG-519-subcheck-replay-unknown-charter-id.md"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-replay-identity.unit.test.ts",
    "exit": 1,
    "output": "✖ actual subcheck replayCommand identities are accepted by --replay instead of Unknown charter id — US-V8-07-v8-contracts-only replay must not fail as Unknown charter id; got: Unknown charter id in manifest: US-V8-07-v8-contracts-only"
  },
  "green": {
    "command": "node --test tests/probes/e2e-replay-identity.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-replay-identity.unit.test.ts"
  },
  "mistakeClass": "dsh-contract-and-schema-parity",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 --replay 只需把合成 scenarioId 映射回主 charter；实测主 charter 的步骤、fixture 与隔离都不同于副检查，且旧合成 id 必须精确回到原来的 4 个副检查执行器并从 run bundle 还原 fixture。"
}
```
