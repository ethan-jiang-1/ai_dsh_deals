# AGENTS.md — Host 只读路由

`src/host/index.ts` 注册 owner-only 只读精确路径 `/deals-butler/snapshot` 与 `/deals-butler/evidence`，注册 `dealsMatter`/`dealsCanvas`/`dealsAudit` 会话投影，另注册两条仅老板本人在后台工作室触发的同源防 CSRF `WebRoute` POST 路由 `/deals-butler/archetype-override` 与 `/deals-butler/archetype-override/reset`（经 `archetype-override-store.ts` 原子写入 `<dataDir>/定制叠加/`），并提供 `ctx.provide('dealsArchetypes', ...)` 与可选 `deals_review_action` 确认卡（零 `zod`，无 `writes: true`）。路由不接收请求里的路径/数据目录，不写业务事实表，不向外部发送。

## 规则

- `auth: 'required'`，只允许 `peer.principal.kind === 'owner'`；非 owner 返回 403。
- 数据目录解析：Host 行 `config.dataDir` → `DEALS_DATA_DIR` → 仓库演示目录 → `<cwd>/生意管家` 回退；不要从请求参数取 dataDir。开发 agent 不手改 profile。
- `asOf`/`quarter` 校验失败要 400；目录不存在/不是目录/快照失败要有明确 code 和 message，不伪装成功。
- 响应是公共行为：字段的新增/删除/语义变化需用户授权；改前看 `docs/design/DATA-CONTRACT.md` 与 `docs/design/ARCHITECTURE.md`。
- `/deals-butler/snapshot` 与 `/deals-butler/evidence` 是只读 GET/HEAD（由 DSH resource 提供）；仅 `/deals-butler/archetype-override` 与 `/reset` 允许 POST（必须强验 `owner` + `x-deals-butler-intent` + `sec-fetch-site` + 同源 `origin === host` + `application/json` + `<= 64 KiB`，且绝不开放给 AI 工具）。证据路由只接受 `id`（可带 `asOf`/`quarter`），重算当前首页快照后按 `evidenceId` 解析当前证据集，不接受路径/`dataDir`；错误码和未读原因不能伪装成功。
- 不在 Host 里算业务规则；计算在 `src/engine/home.ts`。

## 测试

- `tests/host/host-route.host.test.ts`：owner 校验、快照、非法日期、缺目录；改行为补正反例。
- 真实安装/认证请求仍按 `docs/verification/VERIFICATION.md` 记录边界；`probe:harness` 不等于带认证浏览器请求。
