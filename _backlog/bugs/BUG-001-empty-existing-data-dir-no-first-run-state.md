---
status: 排查中
severity: P1
opened: 2026-12-18
source: e2e
---

# BUG-001：存在但为空的生意管家目录不进入无数据首启状态，页面显示三问空卡片

> 严重级别：P1｜发现：2026-12-18｜状态：排查中

## 抓法

真实页面 E2E：隔离 harness + headless Chrome，PAGE_SMOKE_DATA_DIR 指向存在但无销售表的目录，截图显示三问空卡片。

## 症状

当数据目录存在但不含 `销售/`（没有任何可读合同表）时，真实首页仍显示「本周三问」三张空卡片：`Cannot be computed`、`Cannot judge`、`No quote can be computed.`，并显示 `Missing / needs verification` 链接；没有无数据首启提示、放置步骤与「数据与口径」入口。  
这与已归档 01 的验收与浏览器检查单第 6 条冲突：[docs/verification/VERIFICATION.md:99](../../docs/verification/VERIFICATION.md) 要求「页面显示无数据首启提示、放置步骤与数据与口径入口，不显示空的三问卡片，不崩溃」。

## 分诊与授权

- 严重级：P1 — 首启/数据目录配错是主路径；页面给空结论而不是引导，且违反已归档 01 的验收合同。
- 表面 / 边界：client 面板 + Host `/deals-butler/snapshot` 响应 / 真实页面（隔离 harness + headless Chrome）
- DSH 不变量：fail-loud（空数据不能伪装成三问已计算完成）
- 触及面：空态语义的公共行为；把实现修回现有文档行为不算改变公共行为
- 授权：自授权（P1/P2 修理型；本轮只报不修）

## 复现

复现状态：稳定 — 命令与真实页面截图

```sh
rm -rf /tmp/deals-empty-data /tmp/deals-empty-shots
mkdir -p /tmp/deals-empty-data
PAGE_SMOKE_DATA_DIR=/tmp/deals-empty-data PAGE_SMOKE_SCREENSHOT_DIR=/tmp/deals-empty-shots \
  node probes/page-smoke.ts
```

`page-smoke` 最终报「没有找到商机证据按钮」——它不是为这个空状态写的，不能把这个失败当通过——但它在失败前生成的 `/tmp/deals-empty-shots/01-home.png` 显示了三张空卡片。  
边界：真实隔离 harness + 临时 Chrome profile。`buildHomeSnapshot('/tmp/deals-empty-data', ...)` 对空目录仍返回完整三问对象，Host 包装成 `{ ok: true, ... }`；客户端 `HomeView` 的 `empty` 只在 `data.ok === false` 时为真，而 Host 只对目录不存在/不是目录返回 `ok: false`（`packages/dsh-deals-butler/src/host/index.ts`、`src/client/index.ts`）。探针额外设置了 `DEALS_DEMO=1`；演示横幅本身不是本缺陷。

## 根因（已证）

- Host 只区分 `DATA_DIR_NOT_FOUND` / `DATA_DIR_NOT_DIRECTORY`，不判断目录中是否存在可读数据。
- Client 的 `empty` 判断只看 `ok === false`；`ok: true` 且三问全部缺失时走正常三问渲染。
- `EmptyState` 组件与文案已经存在，但该路径不可达。

## 牵出的失败类

首启/空数据状态只覆盖「目录不存在」，不覆盖「目录存在但没有可用数据表」。同一类状态（空目录、只有空表、只有不可读表）都需要明确的无数据出口。

## 修法（初步）

让 Host 或 client 明确「没有可读数据表」的事实并进入 `EmptyState`；补真实页面空目录断言。修复前保留现有缺失表场景的待核实语义，不把一般缺表都误判成空目录。
