---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-091：发布 README 写的重建命令 `node tools/build-dist.ts` 不重建 lib：改完 src 后打印 ok 却打包旧代码（staged 包与源码漂移）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 14-build-dist-stale-lib.ts（exit 1 = 门禁没拒绝）

## 症状

给 src/engine/risks.ts 追加合法 export const staleMarkerAfterSourceEdit（不跑 build）：`node tools/build-dist.ts` 输出 “build-dist: ok — staged 44 files …” exit 0，而 _dist/dsh-deals-butler/lib/engine/risks.js 不含该 marker。build-dist 只 existsSync(lib/host/index.js) 就打包磁盘上的旧 lib，没有 mtime/内容新鲜度检查；只有 pnpm build:dist 因为 scripts 先 pnpm build 才没这问题。

预期：按生成 README 的「重新构建」命令重新生成 _dist 后，staged lib 应与当前 src 编译产物一致（或该命令自动 build / 检测并拒绝过期 lib）。

## 分诊与授权

- 严重级：P2 — P2 — 照生成文档的“重新构建”会静默发布旧发布物（staged TGZ 与源码漂移），且脚本仍报 ok。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/14-build-dist-stale-lib.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：tools/dist-readme.template:56-60（## 重新构建 → node tools/build-dist.ts）；README.md:32（pnpm build:dist 生成 _dist）；tools/build-dist.ts:58-62,150-154

## 根因（假设 → 已证）

tools/build-dist.ts:60（只检查 lib/host/index.js 存在）；:145-154（main 不 build）；tools/dist-readme.template:56-60（文档给的命令不带 build）

与 BUG-020（README 模板内容过期）不同：这次是发布物新鲜度。修法：build-dist 启动前校验 src 最新 mtime <= lib 或直接调用 build；或把模板命令改成 pnpm build:dist。

未验证边界：在副本里用当前 lib + append 到 src 的 marker 验证；未真安装该 TGZ。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [14-build-dist-stale-lib.ts](../../../tests/repro/BUG-091/14-build-dist-stale-lib.ts)
- [repro-common.ts](../../../tests/repro/BUG-091/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/build-dist.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-091/14-build-dist-stale-lib.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-091/14-build-dist-stale-lib.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-091/14-build-dist-stale-lib.ts"
  }
}
```
