# Agent Note: 首页面板先读取只读 Host 路由

Status: implemented

## Problem

三问首页是 DSH 的 root-scoped `main` 面板，没有天然会话上下文；而 `workspaceFiles` 等 Client 服务以 session 为轴。首页需要读配置文件并展示确定性结果，不能读取浏览器本地文件，也不能信任 URL 传来的路径。

## Decision

V0.1 增加一个 owner-only 的精确只读 HTTP 资源路由 `/deals-butler/snapshot`。Host 端调用同一套引擎，返回结构化三问结果；面板只渲染，不计算、不接受路径参数。数据目录由插件行配置、`DEALS_DATA_DIR` 或演示默认值决定。

路由只提供只读语义：DSH 的 resource 路由提供 GET/HEAD（HEAD 无 body），不接受写方法；不为这一个只读查询引入 Typert Remote 或新的业务服务，也不把它扩成第二套通用 API。

## Alternatives considered

**在 Client 端读取工作区文件。** 会让浏览器承担数据访问、证据校验与计算，权限边界也不清楚；拒绝。

**引入 Typert Remote 并生成会话级面板。** 对 M1/M2/M5 的只读查询过重，且 V0.1 还没有会话上下文消费方；暂不采用。

**做通用 Host 文件 API，由前端传路径。** 扩大权限面，也把「该读哪份数据」的判断交给不可信输入；拒绝。

## Consequences

V0.1 已用单一公司数据目录和 `DEALS_DATA_DIR` 统一首页 Host 路由与会话 `deals_*` 工具的共同默认（见 [V0.1 单一公司数据目录](2026-12-17-single-company-data-directory.md)）；只设置 Host `dataDir` 而未镜像 preset/环境变量时仍可能不一致，文档与 `deals_*` 返回的数据目录用于核对。面板把完整数据目录放在「数据与口径」里。

路由的 owner 校验是临时安全边界，不替代未来完整的权限模型。V2-02 在同一只读快照之上增加了通用 `crossBrief` 与 `effectiveRules` 输出，并保持客户端沙盒完全无状态（见 [浏览器端无状态报价沙盒与共享零依赖核心](2026-12-19-client-stateless-quote-sandbox.md)）。若以后需要动作、权限细分或更多 Host 数据，重新评估会话级面板或 Typert Remote，不把只读路由无边界扩张。
