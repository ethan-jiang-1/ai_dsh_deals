# Agent Note: 证据原文按 ID 从只读 Host 路由提供

Status: implemented

## Problem

首页证据抽屉只有摘录和出处，老板无法核对完整原文；而首页是 root-scoped `main` 面板，没有天然 Session，不能直接使用会话的 `workspaceFiles` 或宿主右侧栏文件预览。如果由前端传文件路径，等于把任意本地文件读取暴露成接口。需要让证据可核对，同时不扩大读取面、不写文件、不要求新建会话。

## Decision

首页快照在每条证据对象上附加稳定的不透明 `evidenceId`（由 kind、file、locator、excerpt 等来源坐标派生；工具输出不附加）。新增 owner-only、只读、精确路由 `/deals-butler/evidence`：

- 只接受 `id`（可带 `asOf`/`quarter`），拒绝文件路径和 `dataDir`；不接受请求中的路径参数。
- 每次按当前 dataDir 与请求的日期重算同一份首页快照，在当前证据集里按 `evidenceId` 查找，再读取该证据来源。数据变化导致 ID 不存在时返回 `EVIDENCE_NOT_FOUND`。
- 文档返回源文件全文与已核对摘录的 `highlight`（复用原文校验的 containment、符号链接与大小限制）；表格返回原表该行表头/值；快照返回对应商机条目。读取失败、行不存在、类型不支持分别返回有原因的错误，不伪装成功。
- 证据抽屉内原地展开只读预览（可收起），保留当前简报上下文与摘录/定位；不跳文件面板、不嵌 iframe/HTML、不写浏览器本地文件。
- 不记录证据点击率；远程邮箱/飞书来源与 xlsx 原工作簿原文分别属于 05 与 04 的支持范围。不把该路由扩成通用文件 API。

## Alternatives considered

**把全文直接塞进首页快照。** 会重复打包大文件、让每次三问响应携带大量正文，也让证据读取边界随快照变宽；拒绝。

**从 root 面板调用会话的 `workspaceFiles` / 右侧栏文件预览。** 这些 API 以 Session 为轴；root 面板打开全局面板时没有 on-screen Session，右侧栏不渲染，需要额外要求 session id；也把证据读取耦合到会话。拒绝。

**新增接收文件路径的通用 Host 文件路由。** 请求参数可控就是任意本地文件读取的入口，与 owner-only 快照路由的最小权限边界冲突；拒绝。路由只按当前快照证据 ID 服务已存在的证据集。

**在浏览器端读本地文件。** 浏览器不能安全访问本机数据目录，也没有原文校验与 containment 语义；拒绝。

**跳转到文件面板或打开对应会话。** 会离开当前简报上下文，并依赖 02 之后的会话入口；原地预览更直接。拒绝。

## Consequences

- 首页快照新增 `evidenceId` 字段；证据对象仍保持 `kind / file / locator / excerpt / verified`，工具输出不加 ID。
- `/deals-butler/evidence` 成为第二个 owner-only 只读精确路由；只服务当前快照里的证据，不接受路径或 dataDir，不写回。Host 路由的公共行为与测试同步在 [EVIDENCE](../../../docs/design/EVIDENCE.md) 与 [ARCHITECTURE](../../../docs/design/ARCHITECTURE.md)。
- 数据变化后旧 evidenceId 无法解析，UI 必须提示并保留摘录/定位；来源不可读、行不存在、格式不支持都要写清原因。
- 当前支持文档文本、CSV 表格行与本地快照条目；xlsx 原工作簿原文随 04 扩展，PDF/Word 与远程来源不在本决定内。证据点击率仍不自动记录。
- 这个路由不是权限令牌：owner 校验仍由 Host 完成；证据 ID 仅用于定位当前快照中的证据，不能绕过 owner-only 与数据目录 containment。
