---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-501：原始资料/ 超过 100 份证据后第 101 份起不入 ledgerSignature，读取器仍可校验

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

110 份 md，改 e109 签名不变、readSourceFile ok；改 e000 会变

## 症状

`原始资料/` 证据超过 100 份后，第 101 份起不入指纹：写 110 份 md，改第 101–110 份内容后重算签名不变，但 `readSourceFile('原始资料/批量证据/e109.md')` 仍 ok 可校验；改首 100 内 e000 签名会变。

## 复现

```sh
node --experimental-strip-types /tmp/deals-hunt-engine-core/probe-signature-count.ts
# control e000 changed: true
# readSourceFile ok: true sig changed: false c564cc236454d313 ...
```

## 预期合同及出处

同 BUG-451 的合同；BUG-123 已确立「签名上限必须与读取面的计数字义一致」（该卡修 缓存/L1/ 50 文档上限）。readSourceFile 对目录文件数无一上限。

## 根因（已证）

`ledger-signature.ts:58` MAX_LOCAL_ROOT_EVIDENCE_FILES=100、`:123-130`；collectLocalEvidenceTree 的 `out.length >= maxFiles` 在字典序第 100 份后 break。

## 去重

与 BUG-123 同类不同面（123 是 缓存/L1/ 候选计数），非原卡复发。


## 修法

`ledger-signature.ts` 本地证据树文件上限改 Infinity（同时去掉本地 L1/根树深度上限），使第 101 份起仍进入 ledgerSignature；保留 symlink/size/extension fail-closed 守卫。

## 牵出的失败类

同机制再次发生｜mistakeClass: signature-and-cache-freshness｜处置：L1 类修——签名扫描计数与读取器一致，不再有 100 份隐藏截断。

## 修复判据

110 份 md 中改 e109 或 e000 签名都会变；readSourceFile e109 ok；depth-5 L1 note 邻接仍被覆盖。

授权：用户 2026-12-27 /goal 直派（W3）

## 修复落地（2026-12-27）

验证：BUG-501 knownBug 转普通 test 通过；W3 测试 5 pass；pnpm test 1079/1079（xfail 3）。

审查：通过 — interrogate-W3/2026-12-27（0 P0；1 P1/4 P2 全部已修并复测：ES2022 isWellFormed、presentationMeta 截断边界、duplicate issue 去重、subkernel reason sanitize；边界回归已补）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/ledger-signature.ts",
    "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 1,
    "output": "旧 BUG-501 evidence beyond the 100-file cap left ledgerSignature unchanged（改 e109 签名不变；readSourceFile ok true）"
  },
  "green": {
    "command": "node --test tests/engine/e2e-hunt-known-bugs.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/e2e-hunt-known-bugs.contract.test.ts"
  },
  "mistakeClass": "signature-and-cache-freshness",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 100 份本地证据上限与读取面计数字义一致；实测 110 份 md 时 e109 可被 readSourceFile 校验但签名不变，已移除本地证据树文件数上限，与无上限的 readSourceFile 同源。"
}
```
