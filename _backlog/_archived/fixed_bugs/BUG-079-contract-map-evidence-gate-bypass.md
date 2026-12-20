---
status: 已修
severity: P1
opened: 2026-12-20
source: gate
---

# BUG-079：contract-map 证据门只做路径前缀/子串：doc README 可当断言、空行为列可通过、“见 pnpm 文档” 可当复跑命令

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 05-contract-map-evidence-bypass.ts（exit 1 = 门禁没拒绝）

## 症状

在临时副本上对 CONTRACT-TEST-MAP.md 做 3 个变异，全部 verify exit 0：(A) 把 DC-01 证据换成 `[tests README](../../tests/README.md)` — 文档不是测试，但 evidenceLinks 只做 rel 前缀 tests/|probes/|checks/；(B) 追加一行第三列（必须成立的行为）为空的条款 `ZZ-01` — cells[2] 从未被检查非空；(C) 追加行为列 x、证据列「见 pnpm 文档」的 `ZZ-02` — hasCommand 的 /(?:node --test|pnpm |npm run|npx )/ 匹配到散文里的 "pnpm "。边界台账的 evidence 也走同一 hasCommand 正则。

预期：条款行必须给出可解析合同 anchor、非空「必须成立的行为」、真实断言链接（tests/probes/checks 的可执行测试/探针/校验）或真实复跑命令；没有断言时必须写「未覆盖 + 原因」。

## 分诊与授权

- 严重级：P1 — P1 — 合同—测试追踪账是「条款级硬门」，只靠字串/存在性判断即可让没有断言的行通过；门禁证明力被假绿扩大。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/05-contract-map-evidence-bypass.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：docs/verification/CONTRACT-TEST-MAP.md:5（每行 … 有断言/命令或未覆盖原因 …）；checks/README.md:25-27（Bad inputs）；checks/contract-map.ts:163-173

## 根因（假设 → 已证）

checks/contract-map.ts:163-174（evidenceLinks 只校验路径前缀 + hasCommand 子串）；checks/contract-map.ts:121-132（cells[2] 未用）；checks/contract-map.ts:200-208（boundary 同）

三条是同一 gate 的 3 个独立绕过，可拆卡或并卡；未修改真实 map，只在临时副本。修法：证据链接要求落到 *.test.ts / probes 探针 / checks 门禁并检查可执行入口；空行为列直接红；命令需以 ^node --test|^pnpm (test|verify|…)|^npx 开头并至少带一个参数（而非任意含 pnpm 的文本）。

未验证边界：没有证明被绕过后的条款语义；门禁形状自证伪（无断言条款仍绿）。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [05-contract-map-evidence-bypass.ts](../../../tests/repro/BUG-079/05-contract-map-evidence-bypass.ts)
- [repro-common.ts](../../../tests/repro/BUG-079/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/contract-map.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-079/05-contract-map-evidence-bypass.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-079/05-contract-map-evidence-bypass.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-079/05-contract-map-evidence-bypass.ts"
  }
}
```
