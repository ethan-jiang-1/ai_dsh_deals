---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-037：L1 frontmatter 不识别 YAML 行内注释，`source: email # 来源` 被整份跳过

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 合同枚举：L1 frontmatter 是 YAML 代码块，用 YAML 行内注释 `source: email # 来源类型` 复现；parseFrontmatter 不剥注释，整份文件被 skipped

## 症状

parseFrontmatter 把整段（含 # 注释）作为值，normalizeSourceKind 返回 null；skipped reason=`source 不支持：email # 来源类型（可用 email/meeting/phone/document）`，read=0、signals=0。

预期：合同用 YAML 代码块声明 frontmatter；YAML 中 `source: email # 来源类型` 的值为 email，文件应 read 并归属 OPP-A，可生成竞品信号。

## 分诊与授权

- 严重级：P2 — 标准 YAML 写法使合法 L1 导出整份不读，且合同未声明只支持无注释的 YAML 子集；同样的注释会破坏 date/opportunityId/substantive。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/09-l1-yaml-comment.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#l1-本地只读导出 (L78–L91: 可选 frontmatter，示例为 YAML 代码块)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/l1.ts:34-50（L47 取值）

如果这是有意的 YAML 子集限制，应在合同写明并给 skipped 原因；当前 skipped 原因指向 source 不支持，容易让作者误以为 source 值本身非法。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

frontmatter 解析按 YAML 语义处理行内注释（至少覆盖 `#` 前有空白的常见写法、引号内不剥），或声明并校验明确的 YAML 子集；skipped 原因应准确指向“含注释”而非 source 值非法。

## 修复判据

- 复现命令 exit 0，且合同用 YAML 代码块声明 frontmatter；YAML 中 `source: email # 来源类型` 的值为 email，文件应 read 并归属 OPP-A，可生成竞品信号。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [09-l1-yaml-comment.ts](../../../tests/repro/BUG-037/09-l1-yaml-comment.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-037\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-037"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-037\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
