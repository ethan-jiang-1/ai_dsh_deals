---
status: 已结
opened: 2026-12-31
---

# 「数据源台账」单一真源：知识地图/数据助手的已读资料数、外部同步数与 21 词门禁

> 立卡：2026-12-31 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** V12 的「知识地图」是新拼装的，hero 徽章、五块家底与「数据助手」四源头徽标各自 sum 自己的数：

- `v8-xlsx-mapped`（有 `remoteCache.sources` 的普通数据）下：hero 写 **`外部同步 0 处`**，同一页下方却列出 **`已接通的云端业务系统` → `CRM 缓存镜像` → 最近同步 2026-12-16T08:00:00Z**；`US-V8-14` 的 21 词禁词门还因此 `leakedJargon=[CRM]` 变红。
- 同一个「已读资料」：侧栏 `知识地图 20 份已读资料` / 知识地图 hero `工作区已读 20 份` / 数据助手 topo `共享/同步目录 19` / 本机卡 `当前已读 8 表已验 · 10 纪要`（18）——三种加法，同一页对不上。

**期望结果：** 有一份**数据源台账（source ledger）**作为单一真源：本地表 / 文档 / 周快照 / 规则 / remoteCache 源 / host-managed 源 / official 源都在同一份投影里，各页的计数、徽标与「已接通」显示只从它推导，跨页可比；数据自带的 `providerLabel` 不参与老板面 21 词禁词判定（与 CJK oracle 一样按数据掩码），静态 chrome 仍严格 0 命中。

**当前情况：** 只报不修的 [真机走查](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md) §R-01 / §R-05 已确证（含截图）；12-29 的 `US-V8-14` 还是 PASS，V11/V12 窗口内新红（`runtime/e2e-runs/20261231-174159-us-v8-14`）。

**未决问题（本卡已自决，用户不同意可改判）：**

1. 「已读资料」= 本地读到的 表 + 文档 + 周快照 + 规则（demo = 8 + 10 + 1 + 1 = 20）；数字要含规则；
2. `snapshot.remoteCache.sources` 每一条都算「外部同步」，与 host-managed / official 按 id 去重；
3. 21 词禁词门只看界面 chrome；数据值（`providerLabel`、文件名等）用与 `residualCjkTokens` 相同的掩码思路处理。

**下一步：** 按 `## 验收标准` 先写红再改：`snapshot-summary.ts` 增加 ledger 投影（或新 `source-ledger.ts`）→ `config-hub-view.ts` hero externalTotal → `config-bay-view.ts` topo 徽标 / 本机卡 → `connector-intake-view.ts`（同一份）→ `probes/e2e/runner.ts` 的 US-V8-14 数据掩码。研究题 `ui-1-0-reality-e2e-audit` 消费者指向本卡。

## 研究依据

- [真机走查报告 §3 R-01 / R-05](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md)
- [研究题名页](../research/ui-1-0-reality-e2e-audit/README.md)
- 现场截图：[evidence/14-xlsx-mapped-crm-leak.png](../research/ui-1-0-reality-e2e-audit/evidence/14-xlsx-mapped-crm-leak.png) · [evidence/02-zh-knowledge-map.png](../research/ui-1-0-reality-e2e-audit/evidence/02-zh-knowledge-map.png)

## 方案与取舍

- **选「一份 ledger 投影」**，不选「把两处 sum 各改一下」：两处独立 sum 正是 R-01/R-05 的成因，单改数值扎不住新拼装。ledger 纯函数（输入 snapshot + connector host state）输出 entries 与 totals；`config-hub-view` 的 hero/topo 徽标、`config-bay-view` 的 topo 徽标、`connector-intake-view` 的「已接通云端」列表都从它取。
- **不新增 host 路由、不改 snapshot schema**：这是纯派生层；`snapshot.remoteCache` 已有形状可用。
- **禁词门按数据掩码**（与 CJK oracle 同思路），不改 fixture 的 `CRM 缓存镜像`：providerLabel 是数据，不是界面文案；否则一个公司就叫 CRM 就会让门禁永红。chrome 仍 0 命中——所以**该门还要继续跑**。
- 不把「离线开关」并进本卡（在 [交互边界卡](2026-12-31-v12-escape-offline-transition-boundaries.md)）；本卡只改「点了离线后，已接入标题的『在线』字样」归离线卡。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 数据字段零新增，`DATA-CONTRACT.md` 无需改；ledger 是 client 派生。 |
| 状态 | 无状态迁移；snapshot 非 ok / 空 remoteCache / 缺 id 时 ledger 必须 fail-closed（0 不 throw）。 |
| 边界 | 无 remoteCache（demo）仍 0；`v8-xlsx-mapped` 1；`sources.skipped` 不计读数、不丢。 |
| 多出口 | 侧栏徽标 / hero / details summary / data assistant topo / 本机卡五个出口同源同值。 |
| 信任边界 | providerLabel 只读展示，不当指令；不写回、不外发。 |
| 漂移 | ledger 直接吃 snapshot 的 `{read,skipped}` 结构；新增 consumer 必须走 ledger。 |

## 真实面

- 隔离 harness 真页：`pnpm e2e:run --scenario US-V8-14`（`v8-xlsx-mapped` 全流程 + jargon oracle）；`pnpm e2e:run --scenario US-V8-11`（EN 知识地图）。
- client 单测：新增 `tests/client/source-ledger.client.test.ts`（ledger 输出与跨视图一致）与 `tests/client/config-hub.client.test.ts` 更新。
- 未验证边界：真实企业数据、真实 LLM 回合、人工视觉签收。

## 验收标准

- **AC1（外部同步并集）**：`v8-xlsx-mapped` 下 `knowledge-map-hero` 的云端徽标 = 同页「已接通的云端业务系统」条数 = 1（不再是 0）；demo（无 remoteCache）仍为 0。并集 = host-managed（enabled+connected）+ official（connected）+ remoteCache sources，按 id 去重。
- **AC2（已读资料单一口径）**：demo 下侧栏 `deals-ledger-count` = hero `工作区已读 20 份` = `<details>` summary `20 份已读资料` = `topo-cat-directory` 徽标 = 20；`v8-xlsx-mapped` 下四处一致为 5。数据助手本机卡「当前已读 …」与总数一致（含规则与快照的 2 份）。
- **AC3（禁词门数据掩码）**：`US-V8-14` 通过；掩码后 chrome 的 `BOSS_BANNED_JARGON` 仍 0 命中；有测试说明 providerLabel 掩码不会让真实杂词（不含数据值的 `MCP` 等）误过。
- **AC4（一处推导）**：以上计数由同一个导出的 ledger 函数给出（`config-hub-view.ts` 与 `config-bay-view.ts` 调用同一 helper），`tests/client/source-ledger.client.test.ts` 通过、`pnpm check` 绿。

## 落地记录

- **开工** 2026-12-31：client 派生（ledger）+ e2e 数据掩码 + 测试。
- **变更**：新增 [`source-ledger.ts`](../../../packages/dsh-deals-butler/src/client/source-ledger.ts)（`deriveSourceLedger(snapshot, connectorState)` 唯一投影：本地 表 8 + 文档 10 + 快照 1 + 规则 1 = 20；外部 = host-managed connected + official connected（bossVisible）+ remoteCache，按 id 去重，quarantined 不计；`ok:false` → 全 0）。`config-hub-view.ts` 的 `lineageCount` / `externalTotal`、`config-bay-view.ts` 的 topo 目录徽标 / 「已接入的数据源头」总数、`connector-intake-view.ts` 的本机卡与云端列表、`cockpit-dock.ts` 的侧栏计数都改读它；`locales.ts` 新 key（`intakeLocalRulesSnapshotsUnit`、`daHubOfflineCountSuffix` 见卡 3）。`probes/e2e/snapshot-read.ts` 的 `snapshotJargonLeaks` 把「渲染出来的 providerLabel 次数」与 chrome 命中次数比较（不再用整包 payload 计数）；`probes/e2e/runner.ts` 的 US-V8-14 改用它。
- **红**：`v8-xlsx-mapped` 真机 hero `外部同步 0 处` 而同页「已接通的云端业务系统 / CRM 缓存镜像」；同一页 20 / 19 / 18 三种已读口径；`US-V8-14` fail `leakedJargon=[CRM]`（`runtime/e2e-runs/20261231-174159-us-v8-14`）。
- **绿**：`node --test tests/client/source-ledger.client.test.ts` 4/4；`node --test tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts` 全绿（hero `外部同步 1 处`、topo 20）；`node probes/e2e/runner.ts --scenario US-V8-14` PASS（`20261231-215842-us-v8-14`，60 reqs 11.4s）；`pnpm check:full` 见 gates。

**逐条验收**
1. AC1 — pass — ledger unit（remoteCache 1、与 host 同 id 去重、quarantined 0）+ 渲染断言 `外部同步 1 处` + US-V8-14 pass。
2. AC2 — pass — ledger unit（20=8+10+1+1）；V12 渲染断言 `工作区已读 20 份` + topo 20；侧栏/明细/本机卡同走 `deriveSourceLedger`（`cockpit-dock.ts`、`config-hub-view.ts`、`connector-intake-view.ts` 本机卡 `当前已读 20 · 8 表已验 · 10 纪要 · 2 份规则与快照`）。
3. AC3 — pass — `snapshotJargonLeaks` 单测（数据 CRM 不吞 chrome 的 CRM；MCP/.json 仍报）＋ US-V8-14 PASS（leakedJargon=[]）；原 21 词集仍跑。
4. AC4 — pass — 四个消费者都 import `deriveSourceLedger`；`source-ledger.client.test.ts` PASS。

审查：通过 — 独立 Fresh-Context `Spec`（spec-review，2026-12-31）∥ `Standards`（standards-review，2026-12-31）双轴。P1「quarantined remoteCache 仍计入 externalCount」+ P2（残留独立 sum、掩码过宽、remoteCache 无消费者、test 私有 key 等）已修；残余 P2（知识地图 domain 卡 / topo office-mcp 徽标仍读 raw connector state）记在未验证边界。

**未验证边界**：真实企业 providerLabel 多值/超长/表情；official 真登录后的计数；`pnpm check:full` 以外的安装面。

```json issue-evidence
{
  "changes": ["packages/dsh-deals-butler/src/client/source-ledger.ts", "packages/dsh-deals-butler/src/client/config-hub-view.ts", "packages/dsh-deals-butler/src/client/config-bay-view.ts", "packages/dsh-deals-butler/src/client/connector-intake-view.ts", "packages/dsh-deals-butler/src/client/cockpit-dock.ts", "packages/dsh-deals-butler/src/client/locales.ts", "probes/e2e/snapshot-read.ts", "probes/e2e/runner.ts", "tests/client/source-ledger.client.test.ts", "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts", "tests/probes/snapshot-read.unit.test.ts"],
  "criteria": [
    {"criterion": "AC1 v8-xlsx-mapped hero external = 同页云端列表 = 1；demo 0", "result": "pass", "evidence": "tests/client/source-ledger.client.test.ts + ui-ux-1-0…client.test.ts 渲染断言 + US-V8-14 PASS"},
    {"criterion": "AC2 已读资料跨页同值 20（demo）/5（xlsx）", "result": "pass", "evidence": "tests/client/source-ledger.client.test.ts + ui-ux-1-0…client.test.ts（hero 20 / topo 20）"},
    {"criterion": "AC3 US-V8-14 绿；禁词 chrome 0 命中且数据掩码不放水", "result": "pass", "evidence": "tests/probes/snapshot-read.unit.test.ts + US-V8-14 PASS（leakedJargon=[]）"},
    {"criterion": "AC4 同一 ledger helper 被两个视图使用", "result": "pass", "evidence": "config-hub-view.ts / config-bay-view.ts / connector-intake-view.ts / cockpit-dock.ts import deriveSourceLedger + source-ledger.client.test.ts PASS"}
  ],
  "gates": [{"command": "pnpm check:full", "exit": 0}, {"command": "node probes/e2e/runner.ts --scenario US-V8-14", "exit": 0}],
  "unverified": ["真实企业 providerLabel / official 登录状态", "知识地图 domain 卡与 topo office/mcp 徽标仍读取 raw connector state（残余 P2，留独立整理）", "真实 LLM 回合"]
}
```

## 反例走查

- 执行者：Fresh-Context Spec（spec-review）∥ Standards（standards-review），2026-12-31。
- 命令：读 diff + `node --test tests/client/source-ledger.client.test.ts` 等、`node probes/e2e/runner.ts --scenario US-V8-14`。
- 结果：Spec 判 AC1/AC2 数值通过、AC3 掩码过宽、AC4 部分；Standards 报 1 P1（quarantined remoteCache 仍计入 externalCount）+ 若干 P2。
- 发现：P1 已修（quarantined 不计；official 仅 bossVisible；mask 改按渲染 providerLabel 计数）；残留 P2（domain 卡 / topo office-mcp 徽标仍读 raw connector state）。
- 未覆盖：真实企业源、真人视觉。

## 关闭条件

- AC1–AC4 全 `pass`，`pnpm check` 与相关 e2e/真机探针跑过，`json issue-evidence` 与 `审查：通过 — …` 齐；
- 同变更写 Agent Note 并归档本卡 + 研究题（如无其他活跃消费者）。

去向：implemented — [V12 现实走查整改 Note](../../../notes/implemented/architecture/2026-12-31-v12-reality-audit-remediation.md)
