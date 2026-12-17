# AGENTS.md — harness 与演示工具

用法、参数与 profile 保护见 [README.md](README.md)；本页只放 agent 操作规则。

- 默认用仓库内 `runtime/harness-home/` 与专用 profile `business-butler`；拒绝 shipped profile；共享 home 的已有 profile 需要用户明确授权 + `--reuse-existing`。不要手写 profile 的 package.json/cordis.patch.yml；不要装进全局 web profile。
- `start` 是前台长驻，自动化放后台或另一个终端；未设 `DEALS_DATA_DIR` 时默认指向仓库演示目录。
- 改 harness 参数/默认值同步 `docs/operations/OPERATIONS.md`、根 `README.md`、`tools/README.md` 与 `tests/tools/harness.test.js`；保留 shipped profile/既有 profile 的拒绝测试。
- 不引入外部依赖、不发网络请求、不读取真实凭据；测试用临时 home 和 fake dsh。
