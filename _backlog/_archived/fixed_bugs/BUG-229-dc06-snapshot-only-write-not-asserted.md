---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-229：CONTRACT-TEST-MAP DC-06 把「只写 快照/」记成已断言，实际加写界外文件仍全绿

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 断言语义审计：在 /tmp 副本给 captureSnapshot 注入写 <dataDir>/extra-write.txt，跑 tests/engine/snapshot.test.ts 与全 engine 测试仍全绿

## 症状

CONTRACT-TEST-MAP.md:16 的 DC-06「必须成立的行为」= 只写 <dataDir>/快照/；同日不覆盖；同一天快照不是前一周基线，证据只指 tests/engine/snapshot.test.ts。在 /tmp 副本给 captureSnapshot() 加 await writeFile(join(rootReal, 'extra-write.txt'), 'oops') 后，node --test tests/engine/snapshot.test.ts 1/1 pass、整份 tests/engine/*.test.ts 191/191 pass（exit 0）。即「只写」这件事实际没有断言。同型先例 BUG-048/079。

## 分诊与授权

- 严重级：P2 — 合同账宣称已覆盖但断言语义缺失（门禁账虚高，与上一轮 BUG-048 同型）。
- 表面 / 边界：docs/verification/CONTRACT-TEST-MAP + tests/engine/snapshot / ① 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）。bash /tmp/l6-c5-snapshot-only-write.sh（lead 复跑 exit 1）：

  tests 1 / pass 1 / fail 0，exit 0（整份 tests/engine 191/191 通过）
  注入写入 <dataDir>/extra-write.txt 未被任何断言拦住

期望：若 DC-06 的「只写」真被断言，写入 <dataDir>/extra-write.txt 必须让该测试变红。

## 根因（假设 → 已证）

snapshot.ts:171-235 的 captureSnapshot 测试只断快照文件内容/不覆盖；没有声明式目录 diff 的写入边界断言。CONTRACT-TEST-MAP.md:5 自认只证明账的形状 —— 但 DC-06 已把「只写」写成已断言行为。

## 牵出的失败类

合同账语义虚高第 2 次｜BUG-048 邻接｜处置：待用户决定修复。


## 修法

在 snapshot.test.ts 新增目录树全量断言：captureSnapshot 后整个 root 下仅存在原始商机表与 快照/2026-12-17.json，杜绝界外写入逃过 DC-06 测试。

## 修复判据

在 captureSnapshot 内向 dataDir 根写 extra-write.txt 会令 snapshot.test.ts 变红。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-229

```json fix-evidence
{
  "changes": [
    "tests/engine/snapshot.test.ts"
  ],
  "red": {
    "command": "bash /tmp/l6-c5-snapshot-only-write.sh",
    "exit": 1,
    "output": "tests 1 / pass 1 / fail 0 even with extra-write.txt outside 快照/"
  },
  "green": {
    "command": "node --test tests/engine/snapshot.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/snapshot.test.ts"
  }
}
```
