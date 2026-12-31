# AGENTS.md — 运行态探针

`probes/` 是真实边界取证，按 `dsh/`、`browser/`、`e2e/`、`behavior-eval/`、`bundles/`、`shared/` 分层；详见 [README.md](README.md)。它不碰全局 profile，不读用户浏览器 cookie，不打印 token。

## 规则

- 只用仓库自有或新建临时 `DSH_HOME`；`--keep` 仅调试，保留目录里可能有登录态，不要提交/外传。
- token 只来自本次 harness 启动输出或用户提供的本次 URL，不搜索用户浏览器/个人配置；`--url` 模式同样如此，日志和错误输出必须 redact。
- 页面探针只证明“能打开/能渲染/无错误”，不等于视觉设计、真人可用性、真实模型会话；结论按 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md) 写边界。
- 改 bundle 清单/preset/skills/工具/页面后重跑对应探针；DSH 升级后先读运行版本文档再重跑。
- 探针失败要 fail loud，不把缺少 Chrome/DSH 当成通过。
- 浏览器探针统一复用 `probes/shared/cdp-driver.ts`（`CdpCommandQueue` 命令超时、强类型 `evaluate<T>`、WCAG 对比度算子与 `startIsolatedHarness`），禁止再复制独立 Chrome CDP/WebSocket 驱动。
- 多场景浏览器探针只做一次只读模板 setup，再通过 `cloneReusableProfile()` 为每个场景复制独立 `DSH_HOME`，避免 welcome 确认态或临时 seeder 插件跨场景污染。
- 严禁把 `pnpm test` 与 `pnpm check:runtime` 并发执行（两者均会运行 `pnpm build` 覆盖 `lib/client/index.js`，造成测试期 `SyntaxError` 竞态）。
- 既导出函数又提供 CLI 入口的探针须用 `realpathSync(argv[1]) === realpathSync(fileURLToPath(import.meta.url))` 守卫 CLI 执行分支，防止临时软链仓库（如 `BUG-143`）下静默跳过。
- `behavior-eval/compare-cli.ts`（`pnpm probe:behavior-eval:compare`）用于离线/合成显性化对比自检与 `--live` 跨厂商盲评（缺凭据诚实退码 `2` 并输出 `runnableCommand`；`fetch()` 强制 `redirect: 'error'` 且校验 `--judge-api-key-env` 变量名）。
- `behavior-eval` Eval v2 区分 `Smoke`（9 场景覆盖全部 5 切片）与 `Release`（27 场景、`trials >= 3`、`pass^3`、`tier === 'release'`）；`verified` 使用固定随机质量预算（trial pass ≥95%、场景 `pass^3` 覆盖率 ≥85%、逐场景至少 1/3 次通过、零 timeout/error/input-required），不再要求 81/81 全过；四态证据（`verified|partial|failed|unverified`）取消 14 天机械改日期改用 `triggerDigest` + `rerunCommand`；脱敏与残留密钥检测一律复用 `tools/governance/behavior-eval-redact.ts`（`redactSecrets`/`hasResidualSecret`，禁用带 `g` 标志的 `.test()` 正则）；多轮会话经 `session-replay-probe` `turns[]`（XOR `prompt`）执行。
