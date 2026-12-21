# AGENTS.md — harness 与演示工具

用法、参数与 profile 保护见 [README.md](README.md)；本页只放 agent 操作规则。

- 默认用仓库内 `runtime/harness-home/` 与专用 profile `business-butler`；拒绝 shipped profile；共享 home 的已有 profile 需要用户明确授权 + `--reuse-existing`。不要手写 profile 的 package.json/cordis.patch.yml；不要装进全局 web profile。
- 源码只用 TypeScript；插件/探针的 `lib/` 是 `pnpm build` 生成的 gitignored 构建产物，不要手改或提交。
- `start` 是前台长驻，自动化放后台或另一个终端；未设 `DEALS_DATA_DIR` 时默认指向仓库演示目录。
- 改 harness 参数/默认值同步 `docs/operations/OPERATIONS.md`、根 `README.md`、`tools/README.md`、`tests/tools/harness.test.ts` 与 `probes/page-smoke.ts`；保留 shipped profile/既有 profile 的拒绝测试。重复 `setup` 要刷新已安装插件（remove + add），`start` 默认不自动打开浏览器并叠加 `tools/harness.patch.yml`，保证打开 URL 首屏为生意管家首页。
- 不引入外部依赖、不发网络请求；默认不读取真实凭据，只有显式 `--inherit-default-model` 才按最小 allowlist 读取当前默认 provider 的凭据引用；测试用临时 home 和 fake dsh。
