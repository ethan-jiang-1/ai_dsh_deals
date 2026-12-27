---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-514：US-V8-08 已赢单无合同夹具被阶段规则跳过，oracle 用 undefined 兜底洗绿

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计夹具→引擎→runner；adversarial 夹具 stage=已赢单 不在默认规则，runner 的 undefined|| 短路；trace 实跑 wonNoContractRec=undefined 仍 ok=true

## 症状

US-V8-08 的对抗夹具写了一条 `OPP-WON-NOCONTRACT`（`stage: 已赢单`），但默认 `stageProbabilitiesBps` 只有「已签约」没有「已赢单」，该行被 `dealBoard` 判为「阶段不在规则中」整行跳过。runner 的 oracle 是：

```ts
(wonNoContract === undefined || wonNoContract.receivedCents !== null)
```

找不到单子时 `undefined ||` 直接为 true；而 charter 的 misuse 变体要求「已赢单但无合同行的商机……receivedCents==null」。实跑 trace：`wonNoContractRec=undefined`，`dualTrackOracle.ok=true`。这条唯一的「无合同已赢单」对抗断言从未被验证，条件方向也与 charter 相反。

## 分诊与授权

- 严重级：P1 — 对抗场景的唯一无合同已赢单断言被洗绿，不阻断产品主路径。
- 表面 / 边界：E2E 工具链 / ④ 真挂载（`probes/e2e` fixture → dealBoard → runner oracle）
- DSH 不变量：fail-loud；目标单缺失必须 FAIL
- 触及面：none（只改 E2E 夹具与 oracle，不改产品 DEFAULT_RULES）
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — 修前 US-V8-08 trace `wonNoContractRec=undefined` 且 `ok=true`

```sh
# 1) 夹具/引擎：OPP-WON-NOCONTRACT 被 stage 规则跳过，不在 dealBoard.deals 里
node -e "import('./probes/e2e/fixtures.ts').then(async m=>{const {mkdtempSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');const d=mkdtempSync(join(tmpdir(),'adv-'));m.materializeFixture('v8-adversarial-edge',d);const e=await import('./packages/dsh-deals-butler/src/engine/deal-board.ts');console.log(d)})"
# （更直接）重跑 US-V8-08 后：
grep -o 'wonNoContractRec=[^,}]*' runtime/e2e-runs/*-us-v8-08/trace.jsonl | tail -1
# wonNoContractRec=undefined
grep -o '"dualTrackOracle":{[^}]*}' runtime/e2e-runs/*-us-v8-08/trace.jsonl | tail -1
# …"wonNoContractRec=undefined…"ok":true}
```

夹具里 `OPP-WON-NOCONTRACT` 的 `已赢单` 触发 unknowns：「商机 OPP-WON-NOCONTRACT | 商机行解析异常已跳过：阶段不在规则中：已赢单」。

## 预期合同及出处

US-V8-08 charter `user_visible_oracle`「已赢单无合同卡片不误报缺回款表假象」、misuse「已赢单但无合同行的商机在回款表已读时是否仍输出 receivedCents==null 并显示缺表」；DATA-CONTRACT「无合同行的已赢单商机标 missingContractRecord: true」。夹具存在就应进入 `dealBoard.deals` 且 `missingContractRecord` 为 true。

## 根因

`probes/e2e/fixtures.ts` 写 `已赢单`；产品默认 stage 概率无此键 → 解析记 blocking unknown → dealBoard 跳过；runner 用 `undefined ||` 放行。夹具缺失与 oracle 方向相反同时成立。

## 去重

已修 BUG-431 修的是「已赢单缺合同」的展示文案（其复现手动加 `已赢单:10000`），未触及本夹具/本 oracle；无活跃卡。

## 修法

夹具本地写 `规则.json` 只给 adversarial fixture 补 `已赢单: 10000`，不改产品 DEFAULT_RULES。oracle 抽成 `evaluateWonNoContractOracle`：目标单缺失、`receivedCents !== null`、`missingContractRecord !== true`、`stageCode !== 'won-pending-contract'` 均 FAIL。

## 牵出的失败类

同机制第 1 次｜处置：类修。失败类是「E2E oracle 在目标样本缺失时 fail-open」。同组 BUG-515/517。

## 修复判据

- `v8-adversarial-edge` 的 `OPP-WON-NOCONTRACT` 必须出现在 `dealBoard.deals`，带 `stageCode=won-pending-contract` / `missingContractRecord`；
- runner oracle 改成「必须存在且 receivedCents 为 null」；目标单缺失必须 FAIL；
- 加一条「目标单缺失 → oracle 必须红」的负控。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

审查：通过 — review-e2e1, 2026-12-27, BUG-514/515/516/517/533 interrogate；lead 复跑 e2e-toolkit 24/24 与 BUG 过滤 7/7 退出 0，并核对 US-V8-08 20261227-115931 收据 passed。

adversarial fixture 本地补 `已赢单` 规则；`evaluateWonNoContractOracle` 在目标单缺失时 FAIL。红：临时把目标单缺失改回 `ok: true` 后，`node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts` exit 1，信号 `BUG-514 missing OPP-WON-NOCONTRACT must FAIL, not wash green via undefined`。绿：恢复后同一文件 24/24；`runtime/e2e-runs/20261227-115931-us-v8-08` PASS，trace `wonNoContract=OPP-WON-NOCONTRACT present with receivedCents=null`。修前 hunt 的 US-V8-08 是 wash-green（ok=true），不能当 red.exit。未跑 `pnpm check` / 安装 / 业务验收。

```json fix-evidence
{
  "changes": [
    "probes/e2e/fixtures.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "injected fail-open: BUG-514 missing OPP-WON-NOCONTRACT must FAIL, not wash green via undefined; true !== false"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0,
    "output": "24/24 pass; US-V8-08 20261227-115931 PASS with OPP-WON-NOCONTRACT present receivedCents=null"
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设目标单缺失可以用 undefined 兜底当通过；实测夹具行被阶段规则跳过后 oracle 仍 ok=true，已改成缺失必须 FAIL。"
}
```
