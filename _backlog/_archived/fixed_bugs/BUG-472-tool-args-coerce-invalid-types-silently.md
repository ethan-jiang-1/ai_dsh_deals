---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-472：工具参数 schema 类型违规静默降级：anchorType 未知值变 none、unknowns {}=[]

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

deals_analyze_deal 传 anchorType=QUOTE/123 → ok true anchorType none；unknowns {}/evidence "x"/customer 123 → 静默空值

## 症状

工具参数 schema 违规被静默降级而非 fail-loud：`deals_analyze_deal` 的 `anchorType` 传 `"QUOTE"`/`"bogus"`/`123` 都 `ok:true anchorType:"none"`；`unknowns:{}` → canonical []，`evidence:"x"` → []，`customer:123` → ""。调用者传了明显类型错误的值却拿到一个仿佛正常的判单结果。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-args.ts
# anchorType "QUOTE" → ok true anchorType none
# field unknowns {} → ok true canon []
# field evidence "x" → ok true canon []
# field customer 123 → ok true canon ""
```

## 预期合同

schema 声明 `anchorType enum ['quote','opportunity','none']`（tooling.ts:908）；类型不对必须得到 invalid argument 错误，不能假装「未提供」继续判单（fail-loud / 证据降级诚实）。`unknowns`/`evidence` 数组、`customer` 字符串同理。

## 根因（已证）

`tooling.ts:1260` 三元把非 quote/opportunity 一律 none；`:972` rawUnknowns、`:985` rawEvidence、`:1068` customer 同样按类型不匹配静默置空。

## 去重

无同条。


## 修法

`deals_analyze_deal` 入口对 anchorType 做 enum 校验，对 anchorId/customer 做 string 校验，对 unknowns/evidence 做 array 校验并按 schema 逐项校验对象/必需 string/impactsEconomics 与 locator 类型，不合法抛 invalid argument；合法值语义不变。

## 牵出的失败类

同机制再次发生｜mistakeClass: dict-prototype-and-input-validation｜处置：L1 类修——schema 声明的类型在工具入口按 fail-loud 守卫，禁止静默降级。

## 修复判据

anchorType=QUOTE/bogus/123、unknowns={}、evidence="x"、customer=123 全部 reject /invalid argument.*<field>/；合法调用仍成功。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：5 类类型违规都 reject，合法 baseline 通过；W2 tool 测试 6/6。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧 anchorType \"QUOTE\" → ok true anchorType none；unknowns {} → canon []；evidence \"x\" → []；customer 123 → \"\""
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 DSH schema 已声明类型、execute 可信任；实测 direct execute 传 anchorType=QUOTE/123 变 none、unknowns {}=[]、customer 123→\"\" 仍 ok:true，已在入口做 fail-loud 类型守卫。"
}
```
