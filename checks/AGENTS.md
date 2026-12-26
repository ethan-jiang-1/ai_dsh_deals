# AGENTS.md — 质量门禁

`checks/` 根目录只放编排入口（[verify.ts](verify.ts)、[gate-negative.ts](gate-negative.ts)）；共享底层放 `lib/`，独立规则模块放 `rules/`。详见 [README.md](README.md)。门禁只做形状/结构/静态边界，不证明判断、证据质量、用户授权或产品验收；不要把 `pnpm verify` 通过写成 verified。

## 改门禁

- 门禁/验收合同变更需用户明确授权；改 `REQUIRED_*`、状态闭集、`required` 列表、`pnpm check` 组成都算。
- 新增静态门禁规则时直接在 `checks/rules/` 下新增独立模块（严格零显式 `any`），由 `checks/verify.ts` 编排调用，避免重新膨胀 `verify.ts`。
- 先写 `## 判据形状`（Authority/Readers/Bad inputs/Legacy exit/Proof）与变异矩阵；缺输入/非法/矛盾必须红，不回落默认。
- `gate-negative` 不得依赖当前卡状态（不要 mutate 某张活跃卡/某一行索引）；用合成 fixture 或动态定位。
- 改门禁同步 `checks/README.md`、根 `AGENTS.md`、`docs/verification/VERIFICATION.md`；新增门禁要能被 `pnpm check` 跑到。
- 门禁不能启动服务、改业务数据或访问网络；真实安装/页面在 `probes/`。
