# AGENTS.md — 运行态探针

`probes/` 是真实边界取证，按 `dsh/`、`browser/`、`e2e/`、`behavior-eval/`、`bundles/`、`shared/` 分层；详见 [README.md](README.md)。它不碰全局 profile，不读用户浏览器 cookie，不打印 token。

## 规则

- 只用仓库自有或新建临时 `DSH_HOME`；`--keep` 仅调试，保留目录里可能有登录态，不要提交/外传。
- token 只来自本次 harness 启动输出或用户提供的本次 URL，不搜索用户浏览器/个人配置；`--url` 模式同样如此，日志和错误输出必须 redact。
- 页面探针只证明“能打开/能渲染/无错误”，不等于视觉设计、真人可用性、真实模型会话；结论按 [docs/verification/VERIFICATION.md](../docs/verification/VERIFICATION.md) 写边界。
- 改 bundle 清单/preset/skills/工具/页面后重跑对应探针；DSH 升级后先读运行版本文档再重跑。
- 探针失败要 fail loud，不把缺少 Chrome/DSH 当成通过。
- `behavior-eval/compare-cli.ts`（`pnpm probe:behavior-eval:compare`）用于离线/合成显性化对比自检，无真实模型凭据时必须诚实报告 `liveModelStatus: "unverified"`。
