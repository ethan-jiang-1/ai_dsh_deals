# Agent Note: 启动入口的 same-origin bootstrap 与只出 URL

Status: implemented

## Problem

DSH 的 Host/Origin fence 拒绝带 `Sec-Fetch-Site: cross-site` 的请求。`pnpm start` 打印的 launch URL 在 `webserver/request` 里先做 token 交换并 303 到 `./`；Firefox 把聊天链接的这次点击标为 `same-site`，却把 303 后的 `/` 标为 `cross-site`，于是页面停在 403 纯文本 `forbidden`。前两轮只把它当 DSH 行为，用 `pnpm start --open` 或“把 URL 粘到地址栏”绕开；用户已明确否定这种体验：替用户弹浏览器会打断别的工作，而且问题仍会复发。

## Decision

不放宽 DSH 的 fence、不改全局 DSH。host 插件在路由准入前的 `webserver/request` waterfall 上（`prepend`，先于 token 插件）只对一种请求返回静态同源 refresh 页：GET `/`、恰好一个 `token` 参数、回环 Host、`Sec-Fetch-Site` 为 `same-site`/`cross-site` 或 `Origin` 非本 authority。页面用 meta refresh 跳到同一 URL 加一次性 marker `deals-butler-entry=same-origin`；后续请求走原来的 token 交换 → Cookie → fence → 认证，fence 与凭据逻辑不变（[entry-bootstrap.ts](../../../packages/dsh-deals-butler/src/host/entry-bootstrap.ts)、[host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts)）。该 handler 不授予访问，不处理其它路由、无 token 的跨站请求或非回环 Host；带 marker 的请求直接放行。

启动给用户的规则同样固定：`pnpm start` 不加 `--open`，headless 探针验证后只把 URL 发给用户，由用户自己选择何时打开；只有用户当次明确要求才自动打开（[deals-run skill](../../../.agents/skills/deals-run/SKILL.md)、[OPERATIONS](../../../docs/operations/OPERATIONS.md)）。

## Alternatives considered

- **放宽或删掉 DSH 的 Host/Origin fence，或改全局 DSH。** 会破坏 DNS rebinding / 跨站请求防护，且违反不碰全局 harness 的边界；拒绝。
- **继续 `pnpm start --open` 或让用户手动粘地址栏。** 前者抢用户桌面焦点（用户明确说体验很糟），后者把系统缺陷推给用户，二者都不修根因；拒绝。
- **在聊天页（3080）加同源代理或 302 跳转。** 跨站 redirect 链仍保留原 initiator 的 cross-site 标记，且要改别人的 profile；拒绝。
- **服务端 302 到同一 token URL。** 还是同一条跨站导航链；只有由新文档发起的一次同源导航才会改变标记，所以需要 HTML refresh。
- **对无 token 的 `/` 也 bootstrap。** 会把跨站限制放宽到任意 iframe/导航；只对携带 launch token 的入口开。
- **自写 token 认证插件替代原 token 插件。** 重复凭据、Cookie 与撤销逻辑，风险大；拒绝。

## Consequences

聊天里点 launch URL（Firefox/Chrome）与地址栏直开都到「生意管家」首屏。`probe:firefox-link` 从“点击应看到 403”改为“点击必须 landing”；`page-smoke` 在 headless Chrome 里先用 `data:` 页面的跨站链接进入，再直开，二者都受门禁检查。负控：带 cookie 的跨站 `/` 与 `/deals-butler/snapshot` 仍 403。

边界：只处理回环 Host 的 token 入口；`trustedHosts`/远程部署的同一路径未验证。若 DSH 改变 token 交换或 Fetch Metadata 行为，需要重验。用户约定的「只出 URL，不自动开浏览器」由 deals-run skill、OPERATIONS 与文档锁测试固定。
