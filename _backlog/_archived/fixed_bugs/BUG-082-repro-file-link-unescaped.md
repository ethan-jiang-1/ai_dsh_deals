---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-082：`bug:new --repro-file` 把文件名原样拼进 Markdown 链接：含空格时 verify 静默不校验，含 `#` 时新卡立刻让 verify 红

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 02-repro-file-link.ts（exit 1 = 门禁没拒绝）

## 症状

(space) --repro-file `repro with space.ts` → 卡内写 `- [repro with space.ts](../../../tests/repro/BUG-058/repro with space.ts)`（无转义）；checks/backlog.ts 的 markdownLinks 正则 `[^)\s]+` 在空格处停住，链接既不被校验也不报错，verify exit 0（但 GitHub 渲染为断链）。(hash) `repro#hash.ts` → createBug 成功（exit 0）后 verify exit 1，报「本地链接不存在：repro/BUG-058/repro」（链接 destination 被 split(/[?#]/) 截断）。

预期：副本文件名无论是否含空格/#，卡内链接应写成可解析的 Markdown（用 <...> 或百分号编码）；新卡必须通过 backlog:verify / verify。

## 分诊与授权

- 严重级：P2 — P2 — 工具产出的卡自己不自洽：空格静默假绿、# 让 pnpm check 立即红；--slug 有 kebab 校验，repro-file 的 basename 却完全没校验。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/02-repro-file-link.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：tools/README.md:18（--repro-file 把复现脚本复制进 tests/repro/<BUG-ID>/ 并在卡内建立链接）；tools/bugs.ts:246-249；checks/README.md:7（文档链接门禁）

## 根因（假设 → 已证）

tools/bugs.ts:246-249（未转义/未 encode basename 就拼 `[...](../../../tests/repro/...)`）；checks/backlog.ts:260-275（markdownLinks 正则对空格/括号/井号的处理）

用 createBug（CLI 同一函数）复现；未改 tracked _backlog。修法：生成链接前 encodeURI/尖括号，或在 --repro-file 校验文件名仅允许 [A-Za-z0-9._-]，并把 markdown link 扫描改成支持 <...>。

未验证边界：未跑真实 pnpm bug:new (用 createBug 等价)；未在浏览器/GitHub 实际渲染断链。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [02-repro-file-link.ts](../../../tests/repro/BUG-082/02-repro-file-link.ts)
- [repro-common.ts](../../../tests/repro/BUG-082/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/bugs.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-082/02-repro-file-link.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-082/02-repro-file-link.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-082/02-repro-file-link.ts"
  }
}
```
