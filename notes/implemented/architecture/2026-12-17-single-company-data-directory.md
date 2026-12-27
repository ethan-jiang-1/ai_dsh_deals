# Agent Note: V0.1 单一公司数据目录

Status: implemented

## Problem

首页三问读 Host `deals-butler` 行/`DEALS_DATA_DIR` 解析出的目录；会话内 `deals_*` 工具读调用参数、preset `deals-tools` 行或会话工作区的 `生意管家/`。两条读取面可能指向不同目录，老板会看到「页面这份、会话那份」两本账。DSH 0.3.0-rc.2 的 `main` 面板是 root-scoped，没有天然会话上下文；V0.1 也没有多公司/多工作区切换需求。

## Decision

V0.1 采用**单一公司数据目录**，一次配置：

- `DEALS_DATA_DIR` 是 V0.1 的统一设置；`tools/harness/harness.ts start` 在未设置时指向仓库演示目录。
- 会话工具解析顺序：调用参数 `dataDir`（只能工作区内）→ preset `deals-tools` 行 `config.dataDir` → `DEALS_DATA_DIR`（管理员受信任默认）→ `<workspace>/生意管家/`。
- Host `deals-butler` 行的 `dataDir` 保留为高级覆盖；如果 owner 只设置它，必须在 preset `deals-tools` 行镜像同一目录，否则不保证两边一致。文档写清这一点。
- 面板留在 root `main`；V0.1 不做「当前工作区自动发现」、不做多公司/多工作区切换、不做会话内面板。
- 直接「问管家」入口不在 02；等数据源统一后再按 03/后续卡决定。

## Alternatives considered

**首页主动读取当前工作区。** root `main` 面板没有会话上下文；要新增 workspace/session 查询、把路径或 workspace id 传给 Host，扩大权限面；V0.1 单公司场景收益不足；拒绝。

**改为会话内面板。** 需要会话级 slot、生命周期和面板上下文，V0.1 没有消费方；拒绝。

**只保留 Host 行固定目录，不读 `DEALS_DATA_DIR`。** 工具无法共享同一设置，harness 演示数据也会再次分叉；拒绝。

**支持多公司/多工作区。** 超出 V0.1 单老板、单公司范围；多租户与数据权限在 ROADMAP 更后；拒绝。

## Consequences

- 首页 Host 路由与会话 `deals_*` 工具都读 `DEALS_DATA_DIR`（在各自更高优先级配置之后）；测试证明环境变量在 preset 配置之后、工作区回退之前生效，并证明 Host 与工具解析到同一目录。
- `tools/harness/harness.ts start` 未设置时指向仓库演示目录；`DATA-CONTRACT`、`OPERATIONS`、`ARCHITECTURE`、根 `README` 与技能描述一致，不再把「两本账」写成当前已知缺口。
- 如果 owner 只配置 Host `deals-butler` 行的 `dataDir` 而没有在 preset `deals-tools` 行或 `DEALS_DATA_DIR` 镜像同一目录，两个读取面仍可能不一致；文档写清这一点，`deals_*` 返回的数据目录可用于核对。
- `DEALS_DATA_DIR` 是管理员受信任默认，不是模型可控参数；工具显式 `dataDir` 仍只能是会话工作区内的相对路径，拒绝逃逸和符号链接越界。
- 没有新增请求路径参数、写入面或对外动作；没有多公司/当前工作区自动发现或会话内面板。V0.2 若需要多公司/当前工作区，需要重新评估 root `main` 面板与会话上下文，本 Note 不承诺多租户。
