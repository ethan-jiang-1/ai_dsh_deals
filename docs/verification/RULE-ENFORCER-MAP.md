# 本仓规则 ↔ 强制器对照表

> 铁律：凡是「强制执行手段」标为 `无（高危）` 的规则一旦再犯，禁止只往文档/Prompt 加粗提醒，必须当场升维到 L1–L4。本表只列仍需强制器/验证器兜底的规则；已由 L1 架构消灭的不重复。关联卡：[防逃逸 4.0](../../_backlog/_archived/settled_issues/2026-12-23-stop-recurring-bugs-v4.md)；否决捷径见[负知识 Note](../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)。
> `effectiveFrom: 2026-12-26` 后新/活跃卡强制 canonical；历史归档兼容。

## code-invariants 零容忍（`checks/rules/code-invariants.ts` + `gate-negative`）

| 规则 id | 守护 |
|---|---|
| `no-new-explicit-any` | 新显式 any；改用精确域类型/unknown |
| `no-json-stringify-equality` | 禁 JSON.stringify 判语义相等 |
| `no-raw-fs-without-containment` | 文件读写走 safe-path containment |
| `no-nullable-money-coercion` | 缺失金额/毛利/天数不得 `?? 0` 等强转 |
| `no-plain-object-untrusted-dict` | 不可信字典禁裸 `{}` 动态索引（用 Map/null-proto） |
| `no-raw-arg-in-error` | 报错禁直插原始参数/凭据 |
| `no-ts-suppression` | 禁 @ts-ignore/@ts-expect-error/@ts-nocheck |
| `no-double-cast-unknown` | 禁 `as unknown as`/`as never` 双重断言 |
| `no-float-money-math` | 禁浮点金额/基点乘除（用 BigInt/整数） |
| `no-raw-escape-keydown` | 禁自建 Escape 监听（走 dialog-focus-trap） |
| `no-silent-catch-in-host-tools` | host/tools 禁空 catch；engine/client 空 catch 须说明 |
| `no-discarded-wait-for-selector` | 探针禁丢弃 waitFor*/withDeadline 的 catch 返回值 |
| `no-jsdoc-type-tags` | 禁 .ts JSDoc 里 @param/@type 第二类型源 |
| `no-dangling-bug-ref` | 注释 BUG-NNN 必须指向真实缺陷卡 |

## client-contracts（`checks/rules/client-contracts.ts` + `probe:dsh-contract`）

| 规则 id | 守护 |
|---|---|
| `no-phantom-dsh-client-api` | 禁虚构 DSH 客户端 API；真 API 由 probe:dsh-contract 验证 |
| `no-fake-dark-theme-selector` | 禁假暗色选择器/伪造 data-theme；走 body[data-ds-dark-theme] |
| `no-root-dbt-token-freeze` | `--dbt-*` 必须挂 body 并随暗色同步 |
| `no-undefined-dbt-class` | 字面量 dbt-* 类必须在 styles.ts 定义 |
| `no-raw-clipboard-write` | clipboard 写入走 copyTextWithFeedback |
| `no-unguarded-enter-submit` | Enter 提交须 isImeEnter/isComposing 守卫 |
| `no-unscoped-standalone-brand` | standalone 品牌槽位/title/favicon/selectPanel 须守卫 |
| `no-client-chinese-reverse-translator` | 非 locale 客户端禁中文正则反译（用 i18n-codes） |
| `no-conditional-hook-call` | 禁条件/循环分支内调用 React/自定义 Hook（Rules of Hooks） |
| `no-unknown-icon-name` | `Icon` 的字面量/三元 `name` 必须在 `helpers.ts` `paths` 注册（防空白 SVG） |
| `no-unlabeled-icon-button` | 纯图标 `<button>` 必带 `aria-label`/`aria-labelledby`/`title` |

## 其他确定性/活体门

- **模块边界** `checks/rules/module-boundaries.ts`：零循环依赖、禁 `src/` export * Barrel、单向分层、client 传递浏览器安全、`tools/` 禁引 `probes/`、包内防越界、非测试禁引 `tests/`、深模块入口/测试边界、`lib/` 文件 ≤800 行、域级唯一导出与重复导出棘轮（`deep-module-entrypoint-boundary`、`deep-module-tests-through-entrypoints`、`ai-first-file-length-budget`、`export-width-ratchet`、`duplicate-domain-reexport` 等）。
- **架构/数据/门禁**：`archetypes.ts`（注册表/阈值/样例漂移）、`bundle.ts`（bundle 元数据/权限/预设/依赖/考场词）、`repo-layout.ts`（TS-only、文件名、根目录白名单）、`test-architecture.ts`（xfail/命名/无 sleep、`tests-explicit-any-ratchet`、`client-hooks-ratchet`）、`hygiene.ts`（敏感数据/跟踪卫生）、`private-paths.ts`（无私机路径）。
- **文档/流程**：`docs-and-links.ts`（links/AGENTS 路由/skills）、`backlog.ts`（issue/bug/research 形状/索引/误并组）、`agent-notes.ts`（Note 生命周期/章节目录）、`contract-map.ts`（条款 anchor/证据/边界台账）、`verification-current.ts`（schema-3 `provenance` 机器回执/sourceDigest/counts）、`behavior-eval-evidence.ts`（triggerDigest/四态）、`probe:dsh-contract`（真 DSH 常量/槽位）。
- **真实页面**：`probes/browser/interaction-invariants.ts` 的 7 条物理不变量（滚动/视口裁切/亮暗对比/空 SVG/横向溢出/零异常/reload 隔离），进 `pnpm check:runtime`；`pnpm probe:dist` 覆盖 staged TGZ。
- **运行态授权**：`tools/pre-execute`（prepend）对 `schedule_create`/`schedule_edit` 每次返回 `ask`，未获用户确认不执行；`tests/tools/schedule-authorization.tooling.test.ts` 证明无确认不落到 next，规则表与 `OP-03` 合同行同步。

## 零容忍与豁免纪律

`checks/rules/code-invariants.ts` 的全部 14 条规则均为**零容忍**：禁止非空 `code-invariants-ratchet.json` 条目，也禁止任何内联 `// allow-<rule-id>: ...` 注释豁免（即使附带未来到期日与审批人也会被 `pnpm verify` 硬拒）。若未来新增明列为可豁免的非零容忍规则，才启用三锁格式（`原因 | expires: YYYY-MM-DD | owner: <审批人>`，有效期 ≤ 180 天）。

## 连接器安全与事务变异牙

`checks/test-teeth.ts` 在既有 6 大核心模块 25 条变异外新增 4 条连接器/守卫变异（共 29 条）：`guard-policy-session-fail-closed`、`guard-policy-write-verb-deny`、`connector-hooks-corrupt-fail-closed`、`connector-routes-commit-throw-rollback`。
