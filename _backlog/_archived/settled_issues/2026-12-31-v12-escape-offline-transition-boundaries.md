---
status: 已结
opened: 2026-12-31
---

# 交互边界：首次 Esc 被「关闭」tooltip 吃掉、离线缓存开关不持久、过渡帧对比度 flake

> 立卡：2026-12-31 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** 三个「状态边界」洞，都在真机上实跑到：

1. **首次 Esc 被吃**：页面加载后打开任意单子抽屉（焦点按 `focusInitialInsideDialog` 落在关闭按钮上），按 **第一次 Esc 只是关掉关闭按钮的 tooltip**，抽屉还在；要按第二次才关。同页第二次起正常。CDP Debugger 在 Escape 分支暂停后读出 `escapeDismissibles = ['dbt-tip-30']`（text = `关闭`）、`modalStack = ['v8-deal-drawer']` —— 是 tooltip 的 escapeDismissible 分支抢在 dialog 之前；指针在 (1400,30) 时复现，在 (5,5) / (700,400) 时不复现（hover 打开 tooltip）。
2. **离线缓存开关只活在内存里**：数据助手勾「离线查看缓存模式」→ `Page.reload` → 再进数据助手 → 未勾；开/关也不改「已接入的数据源头 (1 处在线)」的措辞（离线了还写「在线」）。`setOfflineMode` 只 `state = {...state, offlineMode}`，无持久化、无 host 侧概念。
3. **过渡帧对比度 flake**：`pnpm check:runtime` 的 `interaction-invariants` 在 `rightbar-dossier@1346x779` 报 `Inv3(full-dom-light): deals-companion-toggle-btn 「伴读台」 ratio 1.18`；单跑 `pnpm probe:invariants` 51.2s 通过。`.dbt-companion-btn` 有 120ms 的 color/background 过渡，`aria-expanded` 从 false→true（右栏打开）时抓到了过渡中间态。

**期望结果：** 有模态栈时 **Escape 先关栈顶 dialog**（tooltip 让位；无对话框时仍按原样只关 tooltip）；离线模式是**持久**的浏览器偏好（reload 还在）并且标题跟着状态说「离线」；对比度审计在 CSS 过渡结束后再量。

**当前情况：** [真机走查 §3 R-03 / R-04 / R-09](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md) 已确证（含 live CDP 证据）。e2e 只覆盖了「原文视图 → Esc #1 回 brief → Esc #2 关抽屉」，**没有**覆盖「开抽屉 → 单次 Esc 关」。

**下一步：** 先加红：`dialog-focus-trap` 上「栈顶 dialog + escapeDismissible → Escape 应 onEscape dialog」的 unit；`probes/e2e/runner.ts` US-V8-02 加「加载 → 开抽屉 → 1 次 Esc 关」步骤；offline 持久化的 store 单测 + reload 的真机验证；对比度审计等过渡结束。再实现、跑 check:runtime 复跑。

## 研究依据

- [真机走查报告 §3 R-03 / R-04 / R-09](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md)
- [evidence/15-offline-on.png](../research/ui-1-0-reality-e2e-audit/evidence/15-offline-on.png) · [evidence/16-session-offline-strip.png](../research/ui-1-0-reality-e2e-audit/evidence/16-session-offline-strip.png)

## 方案与取舍

- **Escape**：改 `handleStackedDialogKeyDown` 的判定顺序 —— 栈顶是本 dialog 时，Escape 走 `entry.onEscape()` 而不再被 `escapeDismissibles` 分支先拿；`handleEscapeDismissibleKeyDown` 的「无对话框时关 tooltip」保留。不选「给 tooltip 加特例/按 id 屏蔽」：那样每加一种 tooltip 都会复发。
- **离线持久**：`localStorage` 一个固定键（写失败吞掉，与既有 `readStorage` 同法）；不做 host 路由（本轮不动 Host 契约）。「在线」措辞：offline 时改用新 locale 键（zh「处 · 离线镜像」/ EN「cached offline」），标签 `daHubCountSuffix` 与 `intakeOfflineLabel` 不变。
- **过渡 flake**：在 `probes/e2e/session.ts` 的 `auditContrast` 前等 `document.getAnimations()` 的 CSS transition 跑完（`waitFor`，≤ 1s，超时仍量）；不在 CSS 里删过渡（那是设计）。
- 不把新会话状态条（R-10）并进来：那是没有 sessionId 的设计边界；不在本卡改。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `dialog-focus-trap` 的 LIFO 语义不变，只改 Escape 的优先级；新增 localStorage 键是浏览器私有偏好，不是业务数据。 |
| 状态 | 离线 = profile 无关的浏览器偏好（reload 持久）；Escape 后 dialog 关、tooltip 随锚点消失。 |
| 边界 | 无 dialog 时 Esc 仍只关 tooltip；无 localStorage（私隐/配额）时回退内存值；无 CSS transition 时等 0ms。 |
| 多出口 | 「离线」同时反映到 data assistant 标题与 `deals-chat-connector-status`（原来就有）。 |
| 信任边界 | 只读偏好，无网络写；localStorage 只存 bool。 |
| 漂移 | 新测试用外部行为（一个对话栈 + 一个 dismissible）钉住；不再依赖 effect 顺序。 |

## 真实面

- `pnpm e2e:run --scenario US-V8-02` 新增「开抽屉 → 一次 Esc 关」步；`pnpm probe:invariants` / `pnpm check:runtime` 的 contrast；`node --test tests/client/…`。
- 未验证：真人键盘走查（由本人签收）、暗色下过渡（同一机制）。

## 验收标准

- **AC1（Esc 优先级）**：`tests/client/…` 新增「有栈顶 dialog + 一条 escapeDismissible 时，dialog 的 Escape 处理调用 dialog 的 onEscape，tooltip 不再是唯一被关的东西；无 dialog 时 tooltip 仍能被 Esc 关」；`US-V8-02` 的「加载 → 开抽屉 → 1 次 Esc → 抽屉关」真步通过（红→绿）。
- **AC2（离线持久 + 措辞）**：数据助手勾离线 → `Page.reload` → 再进数据助手仍勾；离线时「已接入的数据源头」标题不再写「在线」（zh「处 · 离线镜像」/ EN「cached offline」）；store 单测与真机各验一次。
- **AC3（过渡 flake）**：`auditContrast` 等待 CSS transition 结束后再量；`pnpm check:runtime` 与 `pnpm probe:invariants` 复跑绿（在本机连续至少 2 次），并在落地记录里写实测。
- **AC4**：`pnpm check` 绿；未验证边界（真机键盘签收）写清。

## 落地记录

- **开工** 2026-12-31：`dialog-focus-trap.ts`、`connector-model.ts`、`config-bay-view.ts`、`locales.ts`、`probes/e2e/session.ts`、`probes/e2e/runner.ts`、tests。
- **变更**：① `handleStackedDialogKeyDown` 的 Escape 不再让位于 `escapeDismissibles`（删掉旧「tooltip 优先」分支）；`handleEscapeDismissibleKeyDown` 在 `hasAnyStackedDialogOpen()` 时直接 `ignored`（listener 先注册也不抢）；`focusInitialInsideDialog` 结束时 `dismissEscapeDismissibles()`。② `offlineMode` 初值读 `localStorage['deals-butler.offline-cache-mode.v1']`，`setOfflineMode` 写（读失败回退 false）；离线时 hub 标题后缀 `daHubOfflineCountSuffix`（zh「处 · 离线镜像」/ EN `cached offline`）。③ `probes/e2e/session.ts` 的 `auditContrast` 先 `waitFor` CSS `CSSTransition` 全停（≤1.2s，超时仍量）。④ `US-V8-02` 加两步：`first-escape-closes-drawer`（fresh load → 开抽屉 → 单次 Esc 关）与 `offline-cache-pref-persists-reload`（勾离线 → reload → 仍勾 + heading 有「离线镜像」）。
- **红**：CDP Debugger 在 Escape 分支暂停读出 `escapeDismissibles=['dbt-tip-30']`（text=关闭）、`modalStack=['v8-deal-drawer']`；`US-V8-02` 新步 FAIL（`20261231-210023`，drawerOpenAfterFirstEscape=true）；offline 勾选 reload 后 `checked=false`；`check:runtime` contrast 1.18 一次。
- **绿**：`node --test tests/client/full-ui-polish-and-tooltip.client.test.ts` 全绿（含 dialog 优先 / listener-order guard / focusInitial dismiss）；`tests/client/offline-mode-preference.client.test.ts` 2/2；V12 test 的离线措辞断言；`node probes/e2e/runner.ts --scenario US-V8-02` PASS（5 steps 206 reqs 16.0s，`20261231-215749-us-v8-02`）。`node probes/browser/interaction-invariants.ts` ×2 通过（52.1s / 57.7s；check:full 内 71.8s）。
- **逐条验收**
  1. AC1 — pass — `full-ui-polish…`（handleStackedDialogKeyDown='escape'、`handleEscapeDismissibleKeyDown` 在 stack 非空时 ignored、focusInitial dismiss）+ US-V8-02 新步 pass。
  2. AC2 — pass — `offline-mode-preference.client.test.ts`（store 重建仍真 / 抛错回退 false）+ V12累试 `已接入的数据源头 (1 处 · 离线镜像)` + US-V8-02 reload 步 pass。
  3. AC3 — pass — `auditContrast` 等 transition；`pnpm probe:invariants` 连跑 2 次绿（见 gates / 下文）。
  4. AC4 — pass — `pnpm check:full` 见 gates；未验证边界写明。

审查：通过 — 独立 Fresh-Context `Spec`（spec-review，2026-12-31）∥ `Standards`（standards-review，2026-12-31）。Spec P1「tooltip listener 仍可先吃 Esc」已加 `hasAnyStackedDialogOpen()` guard + 单测；`focusInitialInsideDialog` 旧「tooltip 优先」契约测试已改并留注释。

**未验证边界**：真人键盘走查；`pnpm probe:invariants` 两次是这个高机载（loadavg ~20–25）下的观察，不证明永不 flake；暗色过渡同一机制未另测。

```json issue-evidence
{
  "changes": ["packages/dsh-deals-butler/src/client/dialog-focus-trap.ts", "packages/dsh-deals-butler/src/client/connector-model.ts", "packages/dsh-deals-butler/src/client/config-bay-view.ts", "packages/dsh-deals-butler/src/client/locales.ts", "probes/e2e/session.ts", "probes/e2e/runner.ts", "tests/client/full-ui-polish-and-tooltip.client.test.ts", "tests/client/offline-mode-preference.client.test.ts", "tests/client/ui-ux-1-0-knowledge-map-and-data-assistant.client.test.ts"],
  "criteria": [
    {"criterion": "AC1 栈顶 dialog 的 Escape 优先于 tooltip；无 dialog 时 tooltip 仍可 Esc 关", "result": "pass", "evidence": "full-ui-polish…client.test.ts（含 listener-order guard 新测）+ US-V8-02 first-escape-closes-drawer PASS"},
    {"criterion": "AC2 offline 持久 + 离线措辞", "result": "pass", "evidence": "tests/client/offline-mode-preference.client.test.ts + V12 heading test + US-V8-02 offline-cache-pref-persists-reload PASS"},
    {"criterion": "AC3 auditContrast 等过渡后量", "result": "pass", "evidence": "probes/e2e/session.ts auditContrast waitFor CSSTransition + interaction-invariants 两次（52.1s/57.7s）+ check:full 内 71.8s 绿"},
    {"criterion": "AC4 check 绿 + 未验证边界", "result": "pass", "evidence": "pnpm check:full exit 0；未验证边界见本记录"}
  ],
  "gates": [{"command": "pnpm check:full", "exit": 0}, {"command": "node probes/e2e/runner.ts --scenario US-V8-02", "exit": 0}, {"command": "node probes/browser/interaction-invariants.ts (x2: 52.1s, 57.7s)", "exit": 0}],
  "unverified": ["真人键盘走查", "过渡 flake 只在本机高负载下观察两次通过", "暗色过渡未单独测"]
}
```

## 反例走查

- 执行者：Fresh-Context Spec（spec-review）∥ Standards（standards-review），2026-12-31。
- 命令：CDP Debugger 在 Escape 分支暂停读 `escapeDismissibles`/`modalStack`；`US-V8-02`；`node --test`；`pnpm probe:invariants`。
- 结果：Spec 首轮判 P1「tooltip listener 仍可先吃 Esc」→ 已加 `hasAnyStackedDialogOpen()` guard + 单测；AC2 时任缺真机 reload → 已加 US-V8-02 reload 步；AC3 需复跑。
- 发现：均已修/补；旧「tooltip 优先」契约测试已改为 dialog 优先并留注释。
- 未覆盖：真人键盘；暗色过渡；过渡 flake 只在本机高负载下观察。

## 关闭条件

- AC1–AC4 满足、`json issue-evidence` 与 `审查：通过 — …` 齐；同变更归档本卡（以及无其他活跃消费者的研究题）。

去向：implemented — [V12 现实走查整改 Note](../../../notes/implemented/architecture/2026-12-31-v12-reality-audit-remediation.md)
