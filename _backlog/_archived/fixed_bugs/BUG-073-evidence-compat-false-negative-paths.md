---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-073：evidenceRouteCompatible 用字符串形状而不是解析后的路径判定：'生意管家/.'、'x/../生意管家'、指向默认目录的符号链接都会把可打开的证据芯片错误降级为不可点击

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：presentationMeta isEvidenceRouteCompatible -> tool.call.toolview chips；用独立 repro repro-03-compat-false-negative.ts 复现（exit 1）

## 症状

Explicit dataDir '生意管家/.' and 'x/../生意管家' resolve to the same default root and /deals-butler/evidence returns 200 for the chip, yet meta.evidenceRouteCompatible=false. Config dataDir = symlink to demo: tool reads realpath demo, Host route through the same symlink returns ok=true, yet meta.evidenceRouteCompatible=false. Controls '生意管家' and './生意管家' are true.

预期：When the resolved data root equals the Host-default directory, the evidence route can resolve the chips, so evidenceRouteCompatible must stay true (including valid path spellings, a symlink to the default dir, or a default config.dataDir itself reached by symlink).

## 分诊与授权

- 严重级：P2 — For a valid default directory configuration these chips become non-clickable text (tool view shows the external-dir note); the evidence drawer cannot be opened although the route would return the evidence. Only a false-negative degradation, no data exposure.
- 表面 / 边界：工具/Host/证据投影 / presentationMeta isEvidenceRouteCompatible -> tool.call.toolview chips
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-03-compat-false-negative.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/EVIDENCE.md:25 (只有非默认目录才标 evidenceRouteCompatible: false)
- notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md (非默认目录显式降级)
- docs/design/EVIDENCE.md:41 (evidence route 按当前 dataDir 重算并解析 evidenceId)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/tools/presentation-meta.ts:60-71 — normalizedReq string check (':66-68') runs before the resolved-path equality; normResolved is the realpath from confineToDirectory while normDefault is resolve(defaultDataDir) (lexical). '生意管家/.' and 'x/../生意管家' fail the endsWith('/'+req) test; a symlinked default gives realpath !== lexical path.
- packages/dsh-deals-butler/src/tools/tooling.ts:165-180 — explicit dataDir uses confineToDirectory (returns realpath); an absolute config.dataDir uses realpathIfExists; both may differ lexically from resolveDefaultDataDir used as defaultDataDir.

未验证边界：Client rendering of evidenceRouteCompatible=false was not re-rendered here (existing tests cover the non-clickable branch); route success was checked in-process.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-03-compat-false-negative.ts](../../../tests/repro/BUG-073/repro-03-compat-false-negative.ts)
- [lib.ts](../../../tests/repro/BUG-073/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控及全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/presentation-meta.ts",
    "tests/tools/hunt-guard-fixes.tooling.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-073/repro-03-compat-false-negative.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-073/repro-03-compat-false-negative.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/hunt-guard-fixes.tooling.test.ts"
  }
}
```
