# AGENTS.md — 质量门禁

`checks/` 根目录只放编排入口（[verify.ts](verify.ts)、[gate-negative.ts](gate-negative.ts)、[test-teeth.ts](test-teeth.ts)）；共享底层放 `lib/`，独立规则模块放 `rules/`。详见 [README.md](README.md)。门禁只做形状/结构/静态边界，不证明判断、证据质量、用户授权或产品验收；不要把 `pnpm verify` 通过写成 verified。

## 改门禁

- 门禁/验收合同变更需用户明确授权；改 `REQUIRED_*`、状态闭集、`required` 列表、`pnpm check` 组成都算。
- 新增静态门禁规则时直接在 `checks/rules/` 下新增独立模块（严格零显式 `any`），由 `checks/verify.ts` 编排调用，避免重新膨胀 `verify.ts`。
- 先写 `## 判据形状`（Authority/Readers/Bad inputs/Legacy exit/Proof）与变异矩阵；缺输入/非法/矛盾必须红，不回落默认。
- `gate-negative` 不得依赖当前卡状态（不要 mutate 某张活跃卡/某一行索引）；用合成 fixture 或动态定位。
- `gate-negative` 进程内运行器遇到带模块级单例缓存（如 `policy/lib/blueprint-fs.ts` 的 `cachedLayer0`）或动态 ESM `import()` 的变异时，必须显式走子进程隔离（不要缓存污染同进程变异）。
- `gate-negative` 的 mustSpawn 子进程只传该变异所需的 `checks/verify.ts --only=<rule,...>`（来自 `inferVerifyRules(expected)`）；新增/调整 mustSpawn 变异要能映射到具体规则（archetypes 路径至少带 `archetypes`），漏规则会被原 mutation 直接抓红。`--only` 未知/空名 fail-closed；不要为了省时把隔离改回进程内。
- 零命中高频路径的 AST 扫描（如 `test-architecture.ts` `xfail === 0`）应先做廉价原文关键字预筛，再决定是否 `ts.createSourceFile()`，避免无谓解析开销。
- 迁移/退役被 `_backlog/_archived/` 历史卡引用的路径时，严禁改写归档卡；一律登记到 `checks/lib/shared-markdown.ts` 的 `CONSOLIDATED_GUARD_REDIRECTS` / `ARCHIVED_MOVED_PATHS` 并由 `realpathSync` fail-closed 校验活目标。
- 改门禁同步 `checks/README.md`、根 `AGENTS.md`、`docs/verification/VERIFICATION.md`；新增门禁要能被 `pnpm check` 跑到。`test-teeth.ts` 是独立 canary（`pnpm test:teeth`），按 issue Out of Scope 不挂 `pnpm check`。
- 门禁不能启动服务、改业务数据或访问网络；真实安装/页面在 `probes/`。
