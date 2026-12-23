---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-225：hygiene 不看 _dist：git add -f _dist/force-added.txt 后 hygiene 0 problems、verify 绿

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本）：git add -f _dist/force-added.txt 后 verifyTrackedHygiene problems=[]，verify exit 0

## 症状

checks/hygiene.ts:11 的丢弃路径正则只列 dist，不含 _dist（.gitignore:21 明列 _dist/）；verify.ts:238 的 walk 跳过 _dist。在 /tmp 副本 mkdir _dist、写 force-added.txt 并 git add -f 后：verifyTrackedHygiene → {"skipped":false,"problems":[],"tracked":809}，node checks/verify.ts exit 0。checks/README.md:9 的 hygiene 承诺含被强制加入的生成物。

## 分诊与授权

- 严重级：P2 — 生成物 _dist 被强加进 git 时门禁看不见。
- 表面 / 边界：checks hygiene / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）：

  mkdir -p _dist && echo 'force-added release artifact' > _dist/force-added.txt
  git add -f _dist/force-added.txt
  verifyTrackedHygiene → problems: []
  node checks/verify.ts → exit 0

期望：hygiene problem「_dist/force-added.txt 生成物」+ verify 红。

## 根因（假设 → 已证）

checks/hygiene.ts:11 正则只列 dist 不含 _dist；verify.ts:238 跳过 _dist。BUG-080 只补 lib/*.js 规则。

## 牵出的失败类

生成物卫生扫描缺口第 1 次｜BUG-080 邻接｜处置：待用户决定修复。


## 修法

TRACKED_FORBIDDEN 正则纳入 _dist。

## 修复判据

git add -f _dist/force-added.txt 后 verifyTrackedHygiene 报告问题。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-225

```json fix-evidence
{
  "changes": [
    "checks/hygiene.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-225\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "hygiene reported 0 problems for tracked _dist/force-added.txt (Round 3 L5-5)"
  },
  "green": {
    "command": "node --test tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
