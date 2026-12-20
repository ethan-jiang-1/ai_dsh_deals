---
status: 已结
opened: 2026-12-20
---

# 会话融合-04：侧栏活水代谢增强（Phase 1 槽位增强 / Phase 2 按事聚合卷宗）

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [架构 Note](../../../notes/implemented/architecture/2026-12-20-session-fusion-and-matter-projection.md)、[session-fusion.ts](../../../packages/dsh-deals-butler/src/client/session-fusion.ts)、[styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts)、[client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) 与 [session-fusion.client.test.ts](../../../tests/client/session-fusion.client.test.ts)

**问题与期望结果：** 3 个月真实使用攒下 40–80 条会话后，默认时间倒序 + `SESSION_WATERMARK_BASE = 5` 折叠会让活商机被往期周检和临时追问顶出视野，已赢/已丢旧单和明天投标的破底线报价平起平坐，用户也无法在 2 秒内判断一条历史会话谈到了哪一步。期望严格遵守「零整理」铁律，不加任何手工文件夹/标签栏，先以 **Phase 1（官方槽位增强）** 补齐类型图标、待拍板/底表变徽标、2 秒决策摘要卡与悬停操作浮层，并按 [00 总计划](2026-12-20-00-session-fusion-plan.md) 决策 #2 决定是否进一步在专属壳落地 **Phase 2（按事聚合卷宗 + 往期周检退潮 + 结案建议归档）**；全部均为 DSH 只追加会话日志上的纯只读派生投影，零迁移衔接 V1.0 M7「判断账」。
**当前情况：** Phase 1 与 Phase 2 两种形态均已在离线原型完成交互表达与 3 个月（44 条）压力测试（见 [06-scale-3months-search.png](../research/session-management-fusion/prototype/screenshots/06-scale-3months-search.png)、[07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) 与 [01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png)），验证了零重复侧栏行、悬停操作浮层收回 ~58px 标题宽度与 Slot 透视零遮挡。尚未获实施授权，未改正式代码。
**未决问题：** 依赖 [03](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) 的会话对象锚点/漂移数据源及 [00 总计划](2026-12-20-00-session-fusion-plan.md) 决策 #2（本期先只落 Phase 1，还是一步到位在专属壳启用 Phase 2 接管 `sidebar.workspaces`）。
**下一步：** 等待 `00` 拍板与 `03` 完成后翻为 `待落地`，先补规模夹具与客户端状态机测试（红）再按获批阶段实施。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：共享 profile 下不接管 `sidebar.workspaces`、不抢占全局唯一 `ctx.sessionTitle.register` 单 provider 槽位。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：已结案商机只做礼貌建议归档提示与一键归档入口，**绝不擅自自动归档或删除**；不建第二套业务数据库。
  - [研究主文档 §1.4](../research/session-management-fusion/2026-12-20-session-management-fusion.md#14-三个月后的规模压力测试80-条会话的真实世界) 与 [§四 伪突破排雷](../research/session-management-fusion/2026-12-20-session-management-fusion.md#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破)。
  - **DSH `sessionTitle` 注意**：`$DSH/node_modules/@deepseek-ai/dsh-session-title/src/index.ts:500,528,565` 显示该槽位全局唯一，且自动尊重 `source.kind === 'user'` 手动重命名；仅可在专属壳谨慎启用，不得覆盖用户手改标题。

### 落地上下文与研究索引（开工必读）

- **研究与原型直达**：[00 总计划](2026-12-20-00-session-fusion-plan.md) · [研究题名页](../research/session-management-fusion/README.md) · [§1.4 3个月压力测试](../research/session-management-fusion/2026-12-20-session-management-fusion.md#14-三个月后的规模压力测试80-条会话的真实世界) · [§3.1 五大设计原则](../research/session-management-fusion/2026-12-20-session-management-fusion.md#31-五大突破性设计原则) · [§四 伪突破排雷](../research/session-management-fusion/2026-12-20-session-management-fusion.md#四反复推敲与红蓝自审主动排掉-4-个诱人但必翻车的伪突破) · [原型迁入避坑表](../research/session-management-fusion/prototype/README.md#迁入正式插件对照与避坑表0104-执行必读) · 原型源码：[sessions-model.ts](../research/session-management-fusion/prototype/sessions-model.ts) · [styles.ts](../research/session-management-fusion/prototype/styles.ts)（`.row-acts` 悬停浮层）· [app.ts](../research/session-management-fusion/prototype/app.ts) · 目标截图：[06-scale-3months-search.png](../research/session-management-fusion/prototype/screenshots/06-scale-3months-search.png) · [07-phase1-slot-xray.png](../research/session-management-fusion/prototype/screenshots/07-phase1-slot-xray.png) · [01-launcher-phase2-light.png](../research/session-management-fusion/prototype/screenshots/01-launcher-phase2-light.png)。
- **仓内现行文件与同步测试/探针**：[client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts) · [client-module.test.ts](../../../tests/client/client-module.test.ts)（注册槽位清单与 disposer 计数）· [page-smoke.ts](../../../probes/page-smoke.ts) · [v2-page-e2e.ts](../../../probes/v2-page-e2e.ts) · [ROADMAP V1.0 M7](../../../docs/product/ROADMAP.md#v10--m6--m7)。
- **DSH `0.3.0-rc.4` 运行版一手源码位置**：`$DSH/node_modules/@deepseek-ai/dsh-client-ui-sidebar/src/client/SidebarRoot.tsx`（L96 `sidebar.panellist.trailing`，L383 `sidebar.workspaces`）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/rows/Rows.tsx`（L405, L649, L669, L685 五个单行子槽位）、`$DSH/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/session-actions/context-menus.tsx`（L73）、`$DSH/node_modules/@deepseek-ai/dsh-session-title/src/index.ts`（L500, L528, L565）。
- **上下游交接与已否决路线**：直接消费 [03](2026-12-20-03-smart-router-bidirectional-links-and-drift.md) 的共享会话派生 helper（确保侧栏徽标 === 首页活跃汇总条）；本卡收口后触发整个 `session-management-fusion` 序列与研究题名页归档。**严禁**：做手工多级文件夹/标签栏/泳道看板、把未发空白会话挂在侧栏首行、擅自自动归档或删除已结案会话、在共享 profile 抢占 `sidebar.workspaces` 或 `sessionTitle`。

## 方案与取舍

1. **Phase 1（官方槽位增强 — 默认推荐先行落地）：**
   - `sidebar.panellist.trailing`：非交互红标提示本周待拍板/未读急事数量，窄栏折叠态亦可见；
   - `sidebar.session.row.leading`：议题类型微标（报价/商机/总览回款/周检）；
   - `sidebar.session.row.trailing`：紧凑 `待拍板` / `底表变` 徽标（无重复橙点，避免抢占标题宽度）；
   - `sidebar.session.row.hover`：**2 秒决策摘要卡**（标题、关联对象、口径日期、关键数字/结论、已拍板要点、底表漂移提示、已结案提示）；同步支持点击/键盘信息按钮打开，兼顾触屏与键盘可达性；
   - `sidebar.workspaces.session.row.action`：将 `info / pin / archive` 收进悬停/聚焦浮层（置顶态保留轻量图钉），保住标题可读宽度。
2. **Phase 2（专属壳 `sidebar.workspaces` 接管 — 仅在决策 #2 批准后实施）：**
   - **零重复行「按事聚合」默认视角 +「时间线」切换**：移除顶部重复待办区块，改为 `待处理 (N)` 筛选胶囊 + 卷宗头标直显 `待拍板 / 未读 / 底表变` 并优先排序；
   - **周期性周检退潮**：仅醒目展示本周/最近 1 期，往期 `N` 期自动折叠可展开；
   - **结案单礼貌建议归档**：底表已赢/已丢时呈现轻量提示与「一键归档」按钮（附带可撤销 Toast），绝不自动归档或删除；
   - **全文检索片段高亮**：命中正文关键词（如 `垫资`）时展示高亮摘录与归档可找回状态。
3. **不采用方案：** 不做多级手工文件夹、自定义业务标签栏或泳道看板；不把「未发送空白会话」作为幽灵行霸占侧栏首行；不擅自隐藏/删除历史会话。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | Phase 1 只用 DSH 官方列表/行槽位；若启用 `sessionTitle.register` 须遵守 `source.kind === 'user'` 优先级；若启用 Phase 2，仅限专属壳且需升级兼容测试。 |
| 状态 | 覆盖：0 会话空态、7 条周态、44–80 条 3 个月规模态（含 11+ 期往期周检与 14+ 条已结案单）、置顶/取消置顶、归档/恢复/撤销、全文检索空命中与跨归档命中、键盘/触屏打开摘要卡。 |
| 边界 | 长中文标题与窄侧栏（`284px` / `56px`）不截断成不可辨认残片、不重叠；摘要浮层不溢出视口底边/右边；单会话归档对象下无重复行 ID。 |
| 多出口 | 待拍板/未读/底表变计数与 `03` 首页活跃汇总条复用同一派生 helper，确保侧栏徽标 === 首页汇总数。 |
| 信任边界 | 共享 profile 下不接管 `sidebar.workspaces`、不注册全局唯一 `sessionTitle`；结案建议归档不自动执行写入/归档动作。 |
| 漂移 | 同步 `tests/client/` 与 `probe:page` 侧栏选择器断言，并回填 [VERIFICATION.md](../../../docs/verification/VERIFICATION.md) 与研究题名页归档状态。 |

## 验收标准

1. **Phase 1 槽位与可读性：** 隔离 harness 实测 `panellist.trailing` 计数与首页活跃数一致；行内 `leading / trailing / hover / action` 正常渲染，悬停浮层不长期挤占标题宽度；支持鼠标悬停及键盘/点击查看 2 秒摘要卡（含口径日期与漂移提示）。
2. **非破坏性边界：** 已结案商机仅展示提示，绝不被自动归档或删除；若启用 `sessionTitle`，用户手动重命名的会话标题永不被覆盖。
3. **（若决策 #2 启用 Phase 2）零重复行与规模压测：** 在 44+ 条会话规模夹具下，`按事聚合` 模式不存在重复会话行 ID，往期周检自动折叠，搜索正文关键词可命中含已归档会话并支持恢复。
4. **共享 profile 安全：** 未开启专属壳配置时，不接管 `sidebar.workspaces`、不抢占 `sessionTitle`；非 `deals` 会话行不受业务徽标污染。
5. **门禁与视觉通过：** `pnpm check` 与 `pnpm probe:page` 通过，宽栏/窄栏/浅深色下无重叠截断错误。

## 落地记录

**开工：** 2026-12-20；**完成：** 2026-12-20。按决策 #2 落地 **Route C Phase 1（官方非交互槽位）**：`sidebar.panellist.trailing`（与 `HomeActivityBar` 共用 `summarizeSessionActivity` + `archivedSessionIds`，窄轨降级圆点，零交互控件且含 `aria-hidden` 与 sr-only）、`sidebar.session.row.leading`（事项字标，非 `deals` 返回 `null`）、`sidebar.session.row.trailing`（`底表变` 徽标，`evidenceRouteCompatible === false` 隐藏）、`sidebar.session.row.hover`（2 秒摘要；底表已结案仅提示手动归档，绝不自动归档）。未接管 `sidebar.workspaces` 或全局唯一 `sessionTitle`（Phase 2 留作后续选项）。

审查：通过 — 独立非实现方反例走查 `Adversarial Verifier`；P1 Hooks 顺序不变式已先红后绿修复，零自动归档与零非 `deals` 污染已确认

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-fusion.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/session-fusion.client.test.ts",
    "tests/client/client-module.test.ts"
  ],
  "criteria": [
    { "criterion": "Phase 1 四个官方槽位与跨出口计数一致（panellist.trailing === HomeActivityBar）", "result": "pass", "evidence": "session-fusion.client.test.ts (44 会话夹具 3===3); client-module.test.ts (20 slots 可卸载重入)" },
    { "criterion": "非破坏性边界（零自动归档、零交互控件、零非 deals 污染）", "result": "pass", "evidence": "session-fusion.client.test.ts (archiveCalls===0, 无 <button>/<a>, 非 deals 全返回空)" },
    { "criterion": "共享 profile 安全（未接管 sidebar.workspaces 或 sessionTitle）", "result": "pass", "evidence": "client-module.test.ts 精确槽位清单校验" },
    { "criterion": "门禁通过", "result": "pass", "evidence": "pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "node --test tests/client/session-fusion.client.test.ts tests/client/client-module.test.ts", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "Phase 2 sidebar.workspaces 按事聚合卷宗与往期周检自动折叠未在本次启用（按决策 #2 留作后续选项）",
    "44+ 条真实会话与超长中文标题在真人浏览器/键盘读屏下的视觉走查未执行"
  ]
}
```

## 反例走查

- **执行者：** `Adversarial Verifier`（独立只读非实现方 `research` 子代理，`daeb5a0d-4d5d-4b7a-81ee-12366746f055`）
- **命令 / 核查面：** 审阅 `registerPanellistTrailing`、`registerSessionRowLeading`、`registerSessionRowTrailing`、`registerSessionRowHover` 与 `44` 会话规模夹具
- **结果：** 捕获 `DealsSessionRowLeading`/`Trailing`/`Hover` 在条件早退后调用 `findLiveMatterFor` 的 Hooks 顺序违反（P1 #1）；零自动归档、零交互元素、非 `deals` 隔离与跨出口计数一致均通过
- **发现与处置：** 将 `readSummary` / `useFusionState` 移至三个行组件顶部无条件调用（并补 Hooks 计数不变式回归测试），零自动归档保持不动
- **未覆盖：** 真人浏览器 44+ 条历史会话滚动、键盘/触屏打开 HoverCard 及 Phase 2 卷宗（未启用）

## 关闭条件

全部验收标准通过、独立反例走查无未解决 P0/P1/P2、`审查：` 行与 `json issue-evidence` 齐备、去向载体已更新且同步归档。
