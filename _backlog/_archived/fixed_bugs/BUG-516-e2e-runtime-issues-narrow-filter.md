---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-516：E2E runtime_issues 只计 7 个正则 console.error 与 /deals-butler/ HTTP 错，普通 console error 与 /api 4xx/5xx 不计

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 session.ts:702-710 的 filter + page-runtime-guard；repro 造 3 条 console error 只计 1 条

## 症状

E2E session 的 `runtimeGuard` 没有覆盖它声称的「零 console error / 零 HTTP 错误」：

- `consoleErrorFilter: (text) => RELEVANT_CONSOLE_ERROR_RE.test(text)` 只收 7 个正则词命中的 console.error；
- `httpErrorFilter` 只认 URL 含 `/deals-butler/` 的 4xx/5xx；
- `PageRuntimeGuard` 没有观察 `Network.loadingFailed`。

复现脚本造 3 条 console error，guard 只计 1 条。US-V8-13 charter 明写「无 React 重复 key 错误」，该警告不会计入。

## 分诊与授权

- 严重级：P1 — E2E 收据把 runtime_issues===0 当通过条件，窄过滤会洗绿。
- 表面 / 边界：E2E 工具链 / ④ 真挂载
- DSH 不变量：fail-loud
- 触及面：none
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — hunt repro 造 3 条 console error 只计 1 条

```sh
node /tmp/deals-hunt2-e2e/console-filter.ts
# console errors observed = 3
# runtimeGuard issues counted = 1
```

## 预期合同及出处

US-V8-13 charter「无 React 重复 key 错误」；RE-61「零未捕获异常 / console error、本地 API 非 2xx/3xx 为零」；receipt 校验把 `runtime_issues===0` 当通过条件。

## 根因

e2e 沿用了 shared guard 的 relevance bar，并把 HTTP 限到 `/deals-butler/`；console/network 与 runtime_issues 没有反向对账。加宽 loadingFailed 后，US-V8-09 故意离线的 `ERR_INTERNET_DISCONNECTED` 曾被误计为 runtime issue。

## 去重

`docs/verification/E2E-HUNT-2026-12-27.md` §三.5 仅提出投资建议，没有建卡；无活跃卡。

## 修法

E2E 全量计 console.error；同源 `/api/` 与 `/deals-butler/` 4xx/5xx 与 loadingFailed 计入；收据增加 console_errors / network_http_errors 并对账。故意 offline 的 disconnect 不计 runtime issue；在线同样 disconnect 仍计；未解析 URL 的 loadingFailed fail-closed。

## 牵出的失败类

同机制第 1 次｜处置：类修。采集了却不 gate。同组 BUG-514/515/517。

## 修复判据

- e2e 的 console.error 全量计数；
- 同源 `/api/` 与 `/deals-butler/` 的 4xx/5xx 全量计入，`loadingFailed` 计入；
- 收据增加 console/network 计数并做一致性对账；补「普通 console.error 必须让 receipt 变红」负控。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

审查：通过 — review-e2e1, 2026-12-27, BUG-514/515/516/517/533 interrogate；lead 复跑 e2e-toolkit 24/24 与 BUG 过滤 7/7 退出 0，并核对 US-V8-09 20261227-115936 收据 passed、runtime_issues=0、network_http_errors=1。

红：临时把 `e2eConsoleErrorFilter` 改回窄正则后，`node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts` exit 1，信号 `e2eConsoleErrorFilter(ordinary)` 为 false。绿：恢复后同一文件 24/24；`runtime/e2e-runs/20261227-115936-us-v8-09` PASS，receipt runtime_issues=0，network_http_errors=1（故意离线 `ERR_INTERNET_DISCONNECTED`，不计 runtime issue）。未跑 `pnpm check`。

```json fix-evidence
{
  "changes": [
    "probes/e2e/session.ts",
    "probes/e2e/recorder.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "injected narrow filter: e2eConsoleErrorFilter(ordinary) false !== true"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0,
    "output": "24/24 pass; US-V8-09 20261227-115936 PASS runtime_issues=0 network_http_errors=1"
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "observability-and-redaction",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 shared relevance bar 足以代表 E2E 零错误；实测普通 console.error 与 /api 4xx/5xx 被丢弃。"
}
```
