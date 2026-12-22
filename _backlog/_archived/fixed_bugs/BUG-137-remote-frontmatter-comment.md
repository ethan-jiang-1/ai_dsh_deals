---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-137：远端缓存 frontmatter 不剥 YAML 行内注释：readOnlyVerified: false 被读成 true

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 解析器对拍：remote-cache 的 YAML frontmatter 用行内注释写法（BUG-037 只修 l1.ts 一路），看 provenanceHeader.readOnlyVerified。

## 症状

远端缓存文档 frontmatter 的 YAML 行内注释没有被剥掉：`readOnlyVerified: false # 该连接器未做只读核验` → 读到原始字符串 `"false # 该连接器未做只读核验"` → `String(...).toLowerCase() !== "false"` 兜底成 true，`provenanceHeader.readOnlyVerified === true`；providerLabel/fetchedAt 也混入注释文字，sourceUri 因含空格被丢弃。

## 分诊与授权

- 严重级：P1 — 把明确声明「未做只读核验」的来源标为只读已验证；来源追溯/判断面假绿。
- 表面 / 边界：engine（remote-cache.ts parseRemoteFrontmatter）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-remote-frontmatter-comment.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/EVIDENCE.md:47 provenanceHeader 必须带 readOnlyVerified；docs/design/DATA-CONTRACT.md:118 远端缓存；同语法的本地 L1 行内注释已在 BUG-037 修复。

代码：remote-cache.ts parseRemoteFrontmatter（143-160）与 l1.ts parseFrontmatter 同构但没有 stripYamlInlineComment；loadRemoteCache:340 以 `String(...).toLowerCase() !== "false"` 判 true/false。

## 根因（假设 → 已证）

已证 — 两个 YAML frontmatter 解析器不一致；BUG-037 只修 l1.ts 一路。

## 修法

把 stripYamlInlineComment 抽到 values.ts，remote-cache 的 parseRemoteFrontmatter 复用（与 L1 同语法）。

## 牵出的失败类

同 BUG-037「frontmatter 行内注释」失败类（第 2 次，修法只落一路）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（readOnlyVerified === false，label/time 无注释文字）；修前 exit 1。
- 负控/邻接：无注释、`readOnlyVerified: true` 原行为不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/values.ts",
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/remote-cache.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-remote-frontmatter-comment.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-remote-frontmatter-comment.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
