---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-108：配置中心 Tab 1 在官方连接器 bundle 未安装时点「连接」直接假造已连接（无任何 RPC）

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 模型/UI 求真：读 connector-intake-view.ts 的 bundleStatus 分支 + 用 connector-model 的真实 createConnectorOverlayStore 在 listBundles availability:'missing' 下点连接，观察 phase/enabledForTurn。

## 症状

隔离 harness profile 未装任何连接器 bundle（DSH 0.3.0-rc.4 的 CONNECTOR_BUNDLES 注释明说 installation 不随附）→ listBundles 返回 availability:'missing' → 5 个 bossVisible 卡片的「连接」按钮都走内存 toggleOfficialConnect，没有任何 setBundleEnabled/installBundle RPC，但卡片/输入菜单/首页 extraSources 却当它已连接。实测：after sync bundleStatus=missing phase=disconnected enabledForTurn=false；after clicking connect bundleStatus=missing phase=connected enabledForTurn=true；再一次 listBundles 仍 missing 但 connected（userToggledIds 冻结）。connectorsServiceLive=true、canEnableConnectorsBundle=false。

## 分诊与授权

- 严重级：P1 — 真实环境常态（bundle 未安装）点连接即假造 connected，来源被计入「已连接」并可能被当作本次提问资料。
- 表面 / 边界：client connector-intake-view + connector-model / ② 行为（模块/状态机直接调用）
- DSH 不变量：不放假入口；缺数据必须显式可见
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-108/repro-intake-missing-bundle-fake-connect.ts`（依赖同目录 harness.ts；exit 1 = 缺陷复现）。

合同依据：packages/dsh-deals-butler/src/client/AGENTS.md:9「只读 UI：不放当前不能兑现的按钮，不放假会话/假 LLM 入口」；notes/implemented/architecture/2026-12-21-connector-phase-b1-5-e2e-wiring.md:20「若 `connectors` 服务未启用，诚实提示先启用 @deepseek-ai/dsh-client-ui-connectors 而绝不静默假存」。

代码：src/client/connector-intake-view.ts:79-85（bundleStatus 非 installed/enabled 就走内存 toggleOfficialConnect）；connector-model.ts:1517-1527（toggle 置 phase=connected）、:938（userToggledIds）。

## 根因（假设 → 待证）

「离线预览内存 toggle」分支被无条件用在所有非 installed/enabled 状态（含 missing）；toggleOfficialConnect 不检查 remote 服务是否已存在。真实环境常态是 missing。修法：missing 时不得 connected/enabled，应提示未安装或走 installBundle。

## 修法

connector-intake-view 的 intake 卡片：bundleStatus==='missing' 时 onClick 直接 return 且按钮 disabled（title 显示 bayBundleMissing）；只有 installed/enabled 走 toggleOfficialConnectLive，其它（如 preview 场景）才走内存 toggle。不再在 bundle 缺失时假造 connected/enabledForTurn。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-intake-missing-bundle-fake-connect.ts](../../../tests/repro/BUG-108/repro-intake-missing-bundle-fake-connect.ts)
- [harness.ts](../../../tests/repro/BUG-108/harness.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "tests/client/connector-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-108/repro-intake-missing-bundle-fake-connect.ts",
    "exit": 1,
    "output": "BUG: Tab 1 connect button fakes a connected connector for a missing bundle (no RPC, no bundle)"
  },
  "green": {
    "command": "node tests/repro/BUG-108/repro-intake-missing-bundle-fake-connect.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/connector-state-guards.client.test.ts"
  }
}
```
