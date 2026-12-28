# Agent Note: 对外门面 README、顶层 assets/ 目录与 MIT 开源许可

Status: implemented

## Problem

仓库在完成 V6.1–V9 演进后，根部 [README.md](../../../README.md)、插件元数据与暂存发布模板仍停留在早期「V0.1 三问首页 · 私有仓无 LICENSE」口径，且没有任何品牌横幅或真实脱敏界面截图。此前多处规则（`ALLOWED_ROOT_DIRS`、`UNLICENSED` 合同测试与 `AGENTS.md`）将仓库锁在纯内部便签形态；若要以成熟 DSH 插件门面形态对外展示，必须明确三项持久决定：视觉资产住哪、代码按什么许可公开、以及三份 README 如何分工而不产生漂移。

## Decision

1. **批准并登记顶层 `assets/` 目录**：将 `assets/` 加入 [repo-layout.ts](../../../checks/rules/repo-layout.ts) 的 `ALLOWED_ROOT_DIRS`，专门存放对外品牌横幅（明暗双态 SVG）与基于 100% 合成演示工作区 `deals-workspace/生意管家/` 采出的脱敏实拍图（PNG 目标 `≤ 300 KiB`、硬限 `< 1 MiB`）。不放进 `docs/` 文档分区，也不打进 `packages/dsh-deals-butler` 的发布 tarball。
2. **补齐仓根 MIT `LICENSE` 并同步清单许可，保留 `@local/` 与 `private: true`**：新增仓根 [LICENSE](../../../LICENSE)，将主包与伴生模板 `package.json` 的 `license` 统一为 `"MIT"`，并同步更新 [package-manifest.contract.test.ts](../../../tests/checks/package-manifest.contract.test.ts)、[AGENTS.md](../../../AGENTS.md) 与 [dist-readme.template](../../../tools/build/dist-readme.template)。因尚未发布到公共 npm registry，两个包继续保持 `"private": true` 与 `@local/` 包名，不虚构公开 `npm`/`dsh plugin add` 包名；严禁提交任何真实经营数据与凭据的红线不变。
3. **纯中文门面与多 README 分工**：仓根 [README.md](../../../README.md) 采用纯中文「风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑」的 9 段产品门面（不设 `README.en.md`），沿用既有蓝青简约账本图标母题（[icon.svg](../../../packages/dsh-deals-butler/icon.svg)）派生明暗 Hero Banner，且必须同时链接 `packages/dsh-deals-butler` 与 `packages/dsh-deals-companion-template`（守 `checkPackagesReadmeParity`）。随包 [packages/dsh-deals-butler/README.md](../../../packages/dsh-deals-butler/README.md) 保留为自闭装包契约，[dist-readme.template](../../../tools/build/dist-readme.template) 仅承载 `pnpm build:dist` 生成的暂存发布手册。

## Alternatives considered

**把品牌图与截图放进 `docs/assets/` 以避免新增顶层目录。** 虽然无需改动 `ALLOWED_ROOT_DIRS`，但会把对外门面静态媒体混入 `docs/` 现行规范文档分区，不符合 DSH 发行版仓库常见布局；Owner 明确批准并推进顶层 `assets/`，拒绝。

**同时维护 `README.md` 与 `README.en.md` 双语门面。** 目标用户以中文 To B 老板与架构评估者为主，且后端引擎部分结论句仍为中文；维护两份长门面容易造成双份漂移且投入回报低，本轮采用纯中文单语门面，拒绝。

**重造全新 Logo 替换 `icon.svg` 或同步改名公开 npm scope。** 本仓 `icon.svg`、`FAVICON_SVG` 与客户端 `BrandMark` 已经同源为蓝青简约账本母题，重造图标属于无收益 churn；改公开 npm scope 会触动 `checks/rules/bundle.ts` 正则与包导出，在未准备发布 npm registry 前属于过早破坏性变更，拒绝。

## Consequences

- `checks/rules/repo-layout.ts` 允许顶层 `assets/` 目录存在；其他未登记顶层目录仍会被门禁拦截。
- 两个工作区包的许可合同已转为 `MIT`（`private: true` 保留），任何将包改回 `UNLICENSED` 的改动会被 [package-manifest.contract.test.ts](../../../tests/checks/package-manifest.contract.test.ts) 拦截。
- 未来界面视觉或核心工作流大改时，需同步重拍 `assets/preview-*.png` 以防门面截图陈旧；对外安装指引在真正发布到公共 npm registry 前必须保持真实可用的隔离 harness 与本地 TGZ 路径。
