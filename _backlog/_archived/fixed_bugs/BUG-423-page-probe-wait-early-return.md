---
status: 已修
severity: P1
opened: 2026-12-25
source: gate
---

# BUG-423：真实页面探针的等待逻辑在高负载下假红：WelcomeNotice 只认英文标题早退 + FTS 固定 1600ms

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

2026-12-25 改 docs 后复跑 check:full；宿主 load 87–120 下 page-smoke 与 v2 分别假红，单跑 page-smoke 通过

## 症状

2026-12-25 改 docs 后复跑 `pnpm check:full`（宿主 load 87–120，10 核）时，`check:runtime` 的既有页面探针出现假红；产品代码本轮未改：

- `page-smoke`：`page-smoke: failed — 原文预览没有显示真实原文：`，失败时 body 同时含 `表格行已读 … 打开原文` 与 `预览版说明 … 继续`。预览通知弹层没有关闭，挡住了「打开原文」后的点击。同一命令单独重跑通过。
- `v2-page-e2e`：session-fusion 套件 `full-text body search did not return assistant snippet for BJ-2026-1201`。搜索框输入后只固定等 1600ms（`probes/v2-page-e2e.ts:880`），高负载下 SQLite FTS 结果尚未渲染。
- 同一轮另见 `page-smoke` 单独重跑在 `等待 dsh web 启动超时（90000ms）` 失败（`PAGE_SMOKE_TIMEOUT_MS` 可放宽，属环境容量，不并入本卡根因）。

## 分诊与授权

- 严重级：P1 — gate 随机假红，阻断 check:full 收口（与 BUG-422 同类）；不是产品逻辑错。
- 表面 / 边界：`probes/page-smoke.ts`、`probes/page-inspect.ts`、`probes/v2-page-e2e.ts`、`probes/ledger-quick-refresh.ts` 的页面等待逻辑 / ② 行为
- DSH 不变量：不适用（测试探针）
- 触及面：none
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：间歇 — 高负载下 `pnpm check:full`：
```text
page-smoke: failed — 原文预览没有显示真实原文：
… 表格行已读 … 打开原文 … 预览版说明 … 继续
v2-page-e2e: failed — full-text body search did not return assistant snippet for BJ-2026-1201
```
边界：`probes/page-smoke.ts:272-291`（`dismissWelcome`）、`probes/page-inspect.ts:252-253`、`probes/v2-page-e2e.ts:203-205`、`probes/ledger-quick-refresh.ts:120`；`probes/v2-page-e2e.ts:880`（`sleep(1600)`）。单跑 `pnpm probe:page` 可通过。

## 根因（假设 → 已证）

- `page-smoke` / `page-inspect` / `v2` / `ledger-quick-refresh` 的 `dismissWelcome` 用 `document.body.innerText.includes('Preview Notice')` 判断弹层是否还在；中文 locale 的标题是「预览版说明」，判断恒 false → `if (!state.present) return true` 提前返回。若 DSH settings scope 仍在 loading（「继续」按钮尚未可点），循环退出，弹层随后出现并挡住后续点击。源码与失败 body（含「预览版说明」）一致。
- `v2` 搜索只固定 `sleep(1600)` 后读 sidebar 文本；高负载下结果未到 → 假红（推测，未逐次计时）。
- `page-inspect` 的同型 `present` 判断也是英文 only。

## 修法

- 抽共享等待助手：`present` 同时认 `Preview Notice` 与 `预览版说明`（或 role=dialog 标题），**等到弹层真的消失**（有 deadline）再返回，超时 fail loud；四探针共用。
- v2 FTS 搜索改为有界轮询（等到结果或 deadline），不写死 1600ms。
- 单测：中英文标题、loading→出现→关闭、超时；负控证明旧实现会红。

## 牵出的失败类

mistakeClass: probe-wait-early-return

## 修复判据

- 中文 locale 下 WelcomeNotice 延迟出现/关闭时，探针等到消失再继续；超时 fail loud。
- `pnpm probe:page` 在宿主高负载下连续 3 次通过；v2 FTS 断言不再依赖固定 1600ms。
- 新助手有中英文/延迟/超时单测与负控。

去向：none

## 修复落地（2026-12-25）

- 新增 `probes/page-welcome.ts`：共用 `dismissWelcomeNotice`——识别中英文标题、等待弹层出现→点 Continue→profile `cordis.patch.yml` 的 `welcomeNoticeVersion` 落盘（fresh profile）或 live-url 短暂无弹层才返回，30s 超时 fail loud。`page-smoke` / `page-inspect` / `v2-page-e2e` / `ledger-quick-refresh` 接入（各自 profile 名核对）；`v2` 的 FTS 搜索与 Escape focus、`ledger` 的刷新改有界轮询。
- 红：`node --test tests/probes/welcome-notice-wait.unit.test.ts` → exit 1（把四个探针暂时退回 HEAD 的旧实现，shared-helper 断言失败）；绿：同命令 exit 0。

审查：通过 — e2e-review（独立只读子代理，非实现者）/ 2026-12-25 / 首轮 0 P0 / 2 P1 / 4 P2；P1-1 修复后复核 PASS（P1-2 为最终验证记录，check:full 收口时更新）。

```json fix-evidence
{
  "changes": [
    "probes/page-welcome.ts",
    "probes/page-smoke.ts",
    "probes/page-inspect.ts",
    "probes/v2-page-e2e.ts",
    "probes/ledger-quick-refresh.ts",
    "tests/probes/welcome-notice-wait.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/welcome-notice-wait.unit.test.ts",
    "exit": 1,
    "output": "旧四探针（HEAD）没有共用 welcome 等待：`the in-page expression recognizes both locale titles and all four probes call the shared helper` 失败，exit 1"
  },
  "green": {
    "command": "node --test tests/probes/welcome-notice-wait.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/welcome-notice-wait.unit.test.ts"
  },
  "mistakeClass": "probe-wait-early-return",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "真实浏览器欢迎弹层的异步出现/关闭与 profile ack 落盘没有编译期或静态门禁可表达；只能在真实页面探针层用有界等待守卫。"
}
```
