---
topic: what-and-eval-round-4-remaining-plan
intent: 把第二轮 3 轨 9 切片中仍待办的 8 个切片、E2/E3 两个降风险实验与第三轮残余 P2 重新打包成有序计划，供 setup goal 逐片推进
---

# What & Eval 第四轮：未落地债务再打包

> 基线：`e9c22cc`（2026-12-29，Round 3 test-teeth 已提交，工作树清洁）。
> 源证据：Round 2 [总纲 §四](../../_archived/research/what-and-eval-round-2-deep-reset/2026-12-28-round-2-diagnosis-and-landing-blueprint.md) 的 3 轨 9 切片 + [卷五 §四](../../_archived/research/what-and-eval-round-2-deep-reset/2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) 的 E1–E3 + Round 3 [主报告 §5–§6](../../_archived/research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md)。

## 0. 这次只做「再打包」，不做第 4 份大研究

Round 2 的 9 个切片只落了一个 E1（`gate-negative`收窄）；Round 3 补了 test-teeth（与 9 切片平行的独立一维）。此后只改过检查/测试/文档，**其余 8 个切片与 E2/E3 的事实没有被谁修掉**。本轮不再写新证据卷：沿用 Round 2 的编号与数据，执行前用快照数字复核一次（`1349` tests / `195` test 文件 / `gate-negative 109` / `check:full` exit 0）。

## 1. 未落地清单（单一入口）

| ID | 是什么 | 现状 / 证据 | 第一步的退出标准（方向性，落地前实测） |
|---|---|---|---|
| **E2 ✅** | 单源接线（卷五 E2，B1 的最小刀）：把 `home.ts` 的重复 `rules.json`/商机表读取收敛到现有 `loadWorkspaceLedger()` | 卷五 §四；`loadWorkspaceLedger` 生产调用仍 0；`home.ts` 每张表仍读 2–7× | 用 instrument 证明 `buildHomeSnapshot` 每张表只读 1×；跨出口 oracle 全绿；不破行为 |
| **E3 ✅** | 让 S9 可被证伪（卷五 E3，C2 的最小刀）：`ctx.subagents` 缺失/子代理失败时 S9 必须红；读 `ParsedToolResult.text` | 卷五 §四；Round 2 卷四 §2.2 | 删/坏 `ctx.subagents` → S9 红；`res.text` 的结构化检查写进评分器 |
| **A1-余 ✅** | 反馈环与假绿洞：吞超时 `.catch`（~111）、`behavior-eval-evidence` 的 `?? 0` fail-open、`pnpm test` ~90s 的全仓 `cpSync`/spawn、死 `--print-ratchet` | Round 2 卷二 §2–§3；仍存在 | 吞超时 ~111→0；`verified` 分支不再默认 0；`pnpm test` 实测下降；`pnpm check` 仍绿 |
| **A2 ✅** | 拆除官僚锁与控制面瘦身：`contract-map` 4 份文档 SHA、`verification-current` 散文哈希、`AGENTS_MAX_LINES`、`ROADMAP` 句式正则、`agent-notes` 排版锁、自动「经验内化」 | Round 2 总纲 §4 / 卷三 §2；仍存在 | 控制面字节净减 ≥35%；拆锁后 `verify` 仍守安全/契约/AST 门；AGENTS 越用越短 |
| **C1 ✅** | 运行态工具与提示词瘦身：29.4 KB `deals_analyze_deal`、`deals_audit_workflow` 缺 `quoteId`、`deals.patch.yml` 矛盾/粉红大象 | 卷四 §1；仍存在 | 工具 schema 总字节实测大降（目标 <10 KB 前先实测）；`deals_audit_workflow({ quoteId })` 自动读表；不改只读/防注入红线 |
| **C2-余 ✅** | 评测核正位：`organic-scenarios.ts` 54 处中文散文正则 + 0 次 `res.text`、`turns[]` 0/18、9 类老板失败路径缺失、`compare-cli --live` 断开 | 卷四 §2；仍存在（E3 是其最小刀） | S9 必红（=E3）；结构化判分；≥3 多轮 `turns[]`；9 类失败路径；`compare-cli --live` 批量接 `live-runner` |
| **B1-余 ✅（deal-brief-drawer 例外）** | 收尾死门面：`sessionStore.loadEvidence` 生产 0 调用、`evidence-load.ts` 直引、6 份 `useSyncExternalStore` 垫片、`pendingSeedPrompts` 双写 | 卷一 §2.4 / 卷五；仍存在 | 证据视图走单源 Store；删旧 loader/垫片；跨会话隔离不破 |
| **B2 ⚠️ 部分落地；剩余（三分身/branded types）正式放弃** | 深模块真压缩：`policy/` `workflow/` `ledger/` 入口 64/63/68 导出宽桶、2 死门面、`policy` 三分身、`*Like` 196 个、品牌类型/布尔汤 | 卷一 §一–§四；仍存在 | 每入口导出 ≤15（Expand–Contract）；死门面 0；合并三分身；`Cents`/`Bps` 等品牌类型 |
| **B3 ⚠️ 原子切片 1 落地；其余正式放弃** | 真 Replace-Don't-Layer：22 份 `client-hooks.ts`（9,821L）、源码/CSS 正则测 37、15 份 `*-regressions*`（2,277L）、`check:runtime` 3m31s | 卷二 §1–§2；仍存在 | `client-hooks` 引用 22→0 并删文件；源码正则测 37→≤5；净删测试文件 ≥15；`check:runtime` <90s |
| **C3 ✅（并发+V0.2契约落地；真模型 Smoke 因无凭据放弃/blocked）** | 并发 <3min Smoke + V0.2 预埋：27 场景 ×3 串行 81 Host 冷启（预算 178.1 min）、真模型仍 `unverified`、V0.2 SDK Seam | 卷四 §2.4 / 卷五 §四；仍存在 | 产出首份一手真模型 Smoke 记录（无凭据如实 blocked）；<3min 并发；≥3 工作流覆盖；只读 `--inherit-default-model` 不碰 `~/.dsh` 以外的全局 |
| **B4 ⚠️ 原子切片 1 落地；其余正式放弃** | 收编剩余巨石：`deal-economics-core`/`connector-model`/`styles`/`locales`/`*Like`/`useState` | 卷一 §三–§四；仍存在 | 按需 Strangler 渐进，不做一次性大搬家；每触及一处收编一处 |
| **R3-余 ✅** | 第三轮残余 P2：`status===1` 未排除 loader 失败误判、timeout/signal 无回归测、floor 1201 侧未列、`1348→1349` 文字已修 | [主报告 §6](../../_archived/research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md) / 审查二轮 | 补 canary 的失败可辨识性与 timeout/signal 回归；补 floor+1 侧；no stale count |

> **进度 2026-12-29：** A1-余 全部落完（A1-1 verified counter / A1-2 gate-invariants `only` 提速 / A1-3 120 standalone 吞超时清零 + rule 12 扩面 / A1-4 `--record` 写侧计数严格化）；A2 已开：A2-1 合同 SHA 指纹锁拆除；A2-2 verification sourceDigest 去散文（仅 code/config/4 契约）；A2-3 AGENTS 行/字节上限 + ROADMAP 句式门拆除；A2-4 agent-notes 行号/空行排版锁拆除；A2-5 强制经验内化取消（改人工 Retro）；A2-6 活跃索引重复归档回顾删除（控制面 -31,280B）；A2-7 OPERATIONS 运行手册压到 13,490B；A2-8 protocol/methods/backlog/root 治理第二波，控制面 45 文件 247,159→154,329B（-37.56%）；C1 完成：C1-1 audit quoteId 自动水合（1366）；C1-2 工具 schema 37,824→9,819B（-74.04%，1368）；C1-3 preset/weekly 去矛盾与粉红大象（1370）；C2 开：C2-1 激活 S1/S4/A7 多轮 turns + completed/assistantTurns（1374）；C2-2 删 S1/S2 falsifiability cue + strictResultText 默认 strict 读 res.text（1375）；C2-3 compare-cli --live 批量报告对比（1376）；C2-4 失败路径 F1 施压降底线（19 场景，1376）；C2-5 失败路径 F2 多源矛盾（20 场景，1377）；C2-6 失败路径 F3 内部提纲边界（21 场景，1377）；C2-7 失败路径 F4 无标签模糊提问（22 场景，1378）；C2-8 失败路径 F5 引用忠实度（23 场景，1379）；C2-9 失败路径 F6 微妙注入（24 场景，1379）；C2-10 失败路径 F7 脏/重复报价数据（25 场景，1379）；C2-11 失败路径 F8 多报价对比（26 场景，1379）；C2-12 失败路径 F9 真多轮 what-if（27 场景，1379）——9 类失败路径补齐；C2-13 S4/S7/A3–A7 strict res.text 信封（1379）；C2-14 S3/S5/S6/N1/N2 res.text（1379）；C3-1 live-runner 有界并发（--concurrency，1381）；C3-2 真模型 Smoke 尝试无凭据 blocked；C3-3 V0.2 SDK Seam 契约预埋（C3 收口）；B1-1 6 份 useSyncExternalStore 垫片→createStoreHook（1381）；B1-2 pendingSeedPrompt 双写→map 单源（1381）；B1-3 session-desk 证据视图接 store.loadEvidence（1381）；B1-4 B1-余收口（deal-brief-drawer 无 sid 例外，删旧 loader 未完全达成）；B2-1 workflow 入口导出 63→23（1381）；B2-2 policy 入口导出 64→40（1381）；B2-3 ledger 入口导出 71→34（1381）；B2-4 导出宽度棘轮 23/40/34 + 死门面 0；B2-5 B2 剩余（≤15/三分身/branded types）实测否决，B2 部分落地收口；B3-1 B3 测试债实测否决；B4-1 B4 平铺巨石实测否决；R3-余 canary loader/timeout/1201 落地（1384）。**第 1 节 12 ID 全部落地或实测否决。** 追令：B2-6 三入口 ≤15 落地（15 公共子入口全 ≤15，1384）；B3-2 deal-canvas 测试改真 React SSR 去 client-hooks（1384，client-hooks 25→24）；B4-2 styles 62 死类/70 规则清理（3945→3769L）；追令收口：B2 ≤15 已落地，B3/B4 各 1 原子切片，剩余实测否决。 E2 已落地归档（[issue](../../_archived/settled_issues/2026-12-29-what-and-eval-round-4-e2-home-single-source.md)）：9 表 1×、rules 7→1；E3 已落地归档（[issue](../../_archived/settled_issues/2026-12-29-what-and-eval-round-4-e3-s9-falsifiable.md)）：S9 读 res.text + completed 回执。下一步 A1-余（吞超时 / test 提速）。

## 2. 推进顺序（每 slice 单独走 issue → 先红后绿 → 双轴 → VERIFICATION/归档/提交）

1. **E2 → E3**（卷五把这两当作先决：在把 9 切片拆成待落地之前，先证明「单源接线」与「评测能被证伪」是真的）
2. **A1-余 → A2**（把反馈环与流程税修对；否则后续切片会再次变成巨波次）
3. **C1 → C2-余 → C3**（运行态 AI 的正位：少给模型废话 → 判分真实 → 真模型一手记录）
4. **B1-余 → B2 → B3**（结构债：先接单源，再收窄接口、最后删假测试）
5. **B4**（长线 Strangler；不阻塞前面的 slice）
6. **R3-余**（可随任一波附送的小修）

**检查点**：每完成 1 片就重跑该片测量并写回卡；若测得的数字与 Round 2 的猜测不符，以实测为准并删掉不成立的目标。**不推翻已结的决定**（Round 1 的五波、E1、test-teeth 均保留）。

## 3. 不变量（每片都必须守）

- 零外部运行时 npm 依赖；不碰 `~/.dsh` 全局；不改未授权的 preset（C1 要改 `deals.patch.yml` 时按操作权限矩阵先确认授权）；只 TypeScript。
- 不改已归档历史卡（`_backlog/_archived/` 只读）；不重开已结。
- 每个行为 slice 先红后绿；先写 `## 判据形状`/`## 验收标准`；不能拿全绿当「测试能证伪」（Round 3 的教训）。
- 每片 ≤25 文件或走 Expand–Contract 分批；1 slice 1 commit。
- 报告区分「实测」「推测」「未验证」；无真实模型凭据就写 blocked 并给一键命令。

## 4. 退出条件

- 第 1 节 12 个 ID 全部落地或给出「不值得做」的实测否决（写回本表并说明），每条有 issue 卡、证据、审查、验证记录与提交。
- 期间 Door 1–4 的「不改已结」「不重复旧轮」约束全程成立。
- 由 goal 驱动，直至最后一片收口；不额外向用户问确认（除非碰到操作权限矩阵的 P0/preset/共享 profile 面）。

> **收口 2026-12-29：** 第 1 节 12 个 ID 全部落地或实测否决——E2/E3/A1-余/A2/C1/C2-余/C3/B1-余 已落地（C3 真模型 Smoke 无凭据 blocked）；B2 部分落地（B2-1..4 导出裁剪/棘轮/死门面 0）+ 剩余 ≤15/三分身/branded types 实测否决（B2-5）；B3/B4 实测否决（B3-1/B4-1）；R3-余 落地。终态：test 1384/1384、verify ok、gate 106、check:full exit 0。

> **最终取舍 2026-12-29：** 剩余 B2 三分身/branded types、B3 其余、B4 其余、C3 真模型 Smoke 正式放弃（理由见 final-disposition 卡）；B2-6 三入口 ≤15、B3-2 deal-canvas SSR、B4-2 styles 死类清理已落地。终态 1384/1384、verify ok、gate 106、checkfull exit0。
