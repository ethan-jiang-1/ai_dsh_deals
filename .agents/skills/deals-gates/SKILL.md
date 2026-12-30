---
name: deals-gates
description: Choose the right repository gates for a change surface in this repo and report what each gate does and does not prove. Use before claiming a change is done, when a preset/skill/client/page/install surface changed, or when the user asks what was verified.
whenToUse: A change is being verified, a gate/acceptance contract is touched, or a fresh agent needs to know which commands prove which surface.
---

# 生意管家门禁路由

先读 [checks/AGENTS.md](../../../checks/AGENTS.md)、[probes/AGENTS.md](../../../probes/AGENTS.md) 与 [docs/verification/VERIFICATION.md](../../../docs/verification/VERIFICATION.md)。

| 改了什么 | 跑什么 | 证明什么 | 不证明什么 |
|---|---|---|---|
| engine/tools/host/client 逻辑 | `pnpm test` + `pnpm test:teeth` | 已覆盖的确定性行为及核心模块 29 处边界/安全变异会真变红 | DSH 挂载、真实页面、全仓穷举变异、模型 |
| TypeScript 源码、构建配置、脚本扩展名 | `pnpm typecheck`、`pnpm build`、`pnpm check` | TS 类型检查、DSH 加载的 `lib/` 可构建、仓库只收 TS 源 | DSH 真安装、真实页面、模型 |
| 文档/链接/backlog/notes/仓库形状 | `pnpm verify`（内环可用 `node checks/verify.ts --only=<rule,...>`）、`pnpm backlog:verify`、`pnpm notes:verify` | 形状与结构 | 判断、证据质量、业务验收 |
| bundle/preset/skills/工具可见性 | `pnpm probe:harness` | 隔离 `DSH_HOME` 下真安装、启动、preset 挂载、skill/工具发现 | 真实页面视觉、真实模型回合、真实业务数据 |
| client 面板/页面 | `pnpm probe:page` + 浏览器检查单 | 页面能打开、关键内容能渲染、无加载错误 | 视觉设计、可用性、业务判断 |
| 模拟企业 MCP / 连接器托管链路与混合账本 | `pnpm probe:connector`（独立 opt-in 探针，**不在** `pnpm check:full` 内） | 零 `writeFileSync` 作弊下 Hybrid (`cn-erp`) 与 Pure-Cloud 0 CSV (`en-saas` 2 页分页) 实机探测/注册/同步/Rug-Pull 熔断重钉/单会话排除/一键撤销且 `writeAttemptCount === 0` | 真实企业 OAuth 授权（Phase B2）、真实远端 LLM 多轮直调、人工视觉 |
| 模型/skill 措辞 | `pnpm probe:behavior-eval --self-check` + `pnpm probe:behavior-eval:compare` + 真实 preset 会话（`probe:behavior-eval:live` 隔离 `process.env` 模式） | `--self-check` 仅作 `synthetic-grader-unit-check (NOT live model evidence)`；真会话证明 Tier 1 机械不变量，主观质量归 Tier 2 跨厂商量表与 Tier 3 人工清单 | 离线自检不证明真实模型；单次会话不证明普遍可靠性 |
| 性能/吞吐改动 | `pnpm bench --json`（explain-the-number，含 warmup、median/IQR、负载与 `errorCount=0`） | 同机可控负载下吞吐与稳定性、未因报错假快 | 跨机绝对延迟 |
| 端到端旅程契约 | `pnpm e2e:charters`（结构）+ `pnpm e2e:run`（真实浏览器旅程） | 旅程章程完备与隔离浏览器端到端路径 | 视觉审美与真实生产数据 |
| 门禁本身 | `pnpm gate:negative` + `tests/checks/` | 反例会被拒绝 | 门禁语义充分性 |

`pnpm check` = `pnpm typecheck` + `pnpm test` + `pnpm verify` + `pnpm gate:negative` + `pnpm test:teeth`；`pnpm test` 会先 `pnpm build`。`pnpm check:full` 仅执行一次 `pnpm build`，串联 `typecheck` + `test:nobuild` + `verify` + `gate-negative` + `test:teeth` + `check:runtime:nobuild` + `build:dist:nobuild` + `dist-smoke.ts`（与 CI 同口径）。汇报耗时须附同机 `uptime` / `loadavg`。仓库只接受 TypeScript 源码，手写 `.js/.mjs/.cjs` 会被 `pnpm verify` 与 `pnpm gate:negative` 拒绝。涉及安装/preset/工具/skill 再加 `pnpm probe:harness`；涉及 client/页面再加 `pnpm probe:page` 与真实页面记录。

- 没跑的面写「未验证」，不把组件测试/静态检查当成页面或模型已验证；汇报理由时写清具体规则/契约及它改变了哪一项决定，不写空洞口号。
- 只用隔离的 `DSH_HOME` 或仓库自有 harness；不碰全局/共享 profile；不打印 token；探针只读本次 harness 的 token。
- 门禁/验收合同、`REQUIRED_*`、`pnpm check` 组成的变化需要用户明确授权；改门禁先补正反例。
