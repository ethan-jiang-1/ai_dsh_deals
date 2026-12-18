---
status: 排查中
severity: P2
opened: 2026-12-18
source: toolchain
---

# BUG-020：`pnpm build:dist` 生成的发布 README 仍引用 .mjs、src/ 和旧测试数 107

> 严重级别：P2｜发现：2026-12-18｜状态：排查中

## 抓法

运行 node tools/build-dist.ts 后检查生成的 _dist/README.md，与模板、当前脚本路径和 121 项测试对照。

## 症状

执行 `node tools/build-dist.ts` 后，生成的 `_dist/README.md`：

- 写 bundle 含 `src/`，但 `_dist/dsh-deals-butler/src` 不存在（`package.json` 的 `files` 不含 `src`）。
- 多处链接/命令写 `.mjs`：`checks/verify.mjs`、`tools/harness.mjs`、`tools/metrics.mjs`、`node tools/demo.mjs`、`node tools/build-dist.mjs`，这些文件在 TS 迁移后均不存在。
- 声称 `pnpm test` 通过 **107** 项，而当前 `docs/verification/VERIFICATION.md` 记录 121 项，`grep -rhoE '^(test|it)\(' tests --include='*.test.ts' | wc -l` 也是 121。

发布暂存包是交付载体，生成的说明无法按文档重建/定位脚本，且测试计数过期。来源为 [`tools/dist-readme.template`](../../tools/dist-readme.template) 与 [`tools/build-dist.ts`](../../tools/build-dist.ts) 的 `TEST_COUNT = 107`；`checks/verify.ts` 不扫描 `_dist`。

## 分诊与授权

- 严重级：P2 — 不阻断源码运行，但发布说明/重建命令不可用，且制造虚假验证计数。
- 表面 / 边界：tools/build-dist + dist-readme.template → 发布暂存 `_dist/` / 构建产物边界
- DSH 不变量：fail-loud（生成文档必须与实际包内容一致）
- 触及面：发布暂存说明与脚本路径（现有文档承诺）
- 授权：自授权（P1/P2 修理型；本轮只报不修）

## 复现

复现状态：稳定 — 命令

```sh
node tools/build-dist.ts
grep -n "mjs\|src/\|107 项" _dist/README.md
```

观测包括：

```text
8:- `dsh-deals-butler/`：...（`package.json`、`src/`、`presets/`、...）
13:`_dist/` ... `checks/verify.mjs` ...
19:... [tools/harness.mjs] ...
48:... `pnpm test` 107 项通过 ...
57: node tools/build-dist.mjs
```

边界：`_dist/` 是生成物（gitignored），本缺陷在模板/生成脚本，不在生成物本身。

## 根因（已证）

`dist-readme.template` 没有随 TypeScript 迁移更新（仍 `.mjs`、仍写 `src/`），`build-dist.ts` 的 `TEST_COUNT` 是硬编码的 107；没有门禁检查生成 README 与真实文件/测试数的一致性。

## 牵出的失败类

同一机制第 1 次：生成物说明和硬编码计数与仓内真实文件/测试脱节，`verify` 又跳过 `_dist`；需要在模板/构建脚本层修复，不应手改 `_dist`。

## 修法（初步）

更新模板为当前 `.ts` 路径与实际 bundle 内容，删除硬编码 `TEST_COUNT` 或改为动态读取/真实测试计数；可选在构建或 verify 读取模板中的固定链接路径做存在性检查。
