---
status: 已定性
opened: 2026-12-28
---

# What & Eval 第二轮剥洋葱研究：从「治理剧场与词汇采纳」转向「真压缩、真深模块与真智能体评测」

> 状态：已定性 ｜ 问题：在第一轮五波工程重置（`0a2eb43`）已经落袋之后，为什么防御/生产比仍停在 `1.37×`、深模块退化为 63–68 符号宽桶、53 份测试仍零删除、反馈环仍 ~2.4–3 分钟、且约 8,300–8,900 行评测代码仍守护 0 次 Wave 5 后真模型运行？如何零重复地剥开第二层，从根上改观硬功夫、工作流、下笔思路与智能体质量？ ｜ 消费者：用户 2026-12-28「第二轮剥洋葱」研究直派 ｜ 产出的卡：[What & Eval 第二轮第一刀：gate-negative 收窄 mustSpawn 的规则面，把 109 变异压进 60 秒](../../settled_issues/2026-12-28-what-and-eval-round-2-e1-gate-negative-speed.md) ｜ 结论：第一轮采纳了词汇与局部修复，但执行仍是堆叠/改名/仪式；根因是两条倒置的工程直觉；第一张卡已按卷五 E1 落地归档（spike 后 confidence 达标），其余切片待逐张验证后再 promote ｜ 归档：2026-12-28

一句话结论：**第一轮（`0a2eb43`）采纳了 `06-what-and-eval-not-how` 的词汇并修复了若干高价值局部病灶，却在骨子里保留了两大倒置工程直觉——「用堆叠、改名、仪式与门禁剧场替代真压缩与真删除」和「用确定性正则/静态治理思维去管概率性运行态智能体」；第二轮不再叠加规则或做 319 文件巨型波次，而是围绕「反剧场硬指标」设计 3 轨 9 个小垂直切片，并严格停在 Step 0 Design-Tree Frontier 等人类拍板。**

## 与第一轮（`what-and-eval-engineering-reset`）的边界（零重复）

- 第一轮归档：[what-and-eval-engineering-reset](../what-and-eval-engineering-reset/README.md) · 活体汇总：[架构 Note](../../../../notes/implemented/architecture/2026-12-28-what-and-eval-engineering-reset.md)。
- **保留并建立在其上的真进步**：非包显式 `any` 清零与棘轮退役、`probes/shared/cdp-driver.ts` 与 `cloneReusableProfile()`、`EffectivePolicy` 清零 `respectInputThresholds` 双标志协议、规则 8 清零 175 处非 locale 客户端中文正则反译、删除无归属全局 `focusAnchorId`、`hasResidualSecret` 去 `/gi`、`compare-cli.ts` `redirect: 'error'`、`_backlog/research/` 非 `.ts` 脱离 `sourceDigest`，以及 Fresh-Context 双轴审查对局部正确性/安全缺陷的强拦截力。
- **本轮只聚焦 `0a2eb43` 工作树上尚未剥开或只做了表面装修的问题**，不重述第一轮已解决项。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 总纲：Round 1 诚实复盘、542 张缺陷深层因果、反剧场硬指标、3 轨 9 切片蓝图与 **Step 0 拍板题 Q1–Q6**（**先读这份**） | [2026-12-28-round-2-diagnosis-and-landing-blueprint.md](2026-12-28-round-2-diagnosis-and-landing-blueprint.md) |
| 10 个深模块入口 363 导出槽逐符号分类、2 个死门面、`policy` 三分身、26 个平铺巨石、196 个 `*Like` 影子接口与原始类型病 | [卷一：硬功夫与深模块取证](2026-12-28-vol1-hard-craft-and-deep-modules-forensics.md) |
| 53 份测试纯 `git mv` 零删除取证、22 份 `client-hooks.ts` 假 Hook、93 份 `readFileSync` 分类、3+ 分钟速度解剖与 7 个活跃假绿洞 | [卷二：验证速度与假测试取证](2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md) |
| 542 张缺陷定量分布、48 文件 / 248 KiB 控制面散文、`0a2eb43` 319 文件巨型提交的仪式税根因、双轴审查 5 大结构性盲区 | [卷三：工作流、控制面与 542 缺陷因果](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md) |
| 28,120 字符工具 schema 膨胀、`deals.patch.yml` 漂移与自相矛盾、54 处中文正则、`S9` 100% 假绿、`turns[]` 死脚手架与 9 条缺失老板失败路径 | [卷四：运行态 AI 质量与评测重构](2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md) |
| 独立复算（`pnpm check` 实测 141.1s 等）、6 处口径修正、置信度分级、可证伪替代解释与落地前 E1–E3 最小实验 | [卷五：复算审校与先行实验](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-28-round-2-diagnosis-and-landing-blueprint.md](2026-12-28-round-2-diagnosis-and-landing-blueprint.md) | 总纲：Round 1 复盘、两大倒置直觉、反剧场硬指标、3 轨 9 切片落地蓝图与 Q1–Q6 Step 0 决策树 | 2026-12-28 |
| [2026-12-28-vol1-hard-craft-and-deep-modules-forensics.md](2026-12-28-vol1-hard-craft-and-deep-modules-forensics.md) | 卷一：POST-`0a2eb43` 深模块宽桶、死门面、剩余 82.9% 平铺巨石、双源 i18n 与领域类型 modeling 审计 | 2026-12-28 |
| [2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md](2026-12-28-vol2-verification-speed-and-fake-tests-forensics.md) | 卷二：POST-`0a2eb43` 测试改名零删除、`client-hooks.ts`、源码正则测、耗时剖析、`checks/` 剧场分级与 7 个假绿洞 | 2026-12-28 |
| [2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md](2026-12-28-vol3-workflow-control-plane-and-542-bugs-causality.md) | 卷三：542 缺陷台账、248 KiB 控制面散文与漂移、Issue/Bug 仪式税、Spec 写法审计与双轴审查盲区机理 | 2026-12-28 |
| [2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md](2026-12-28-vol4-runtime-ai-quality-and-eval-rethink.md) | 卷四：运行态工具/提示词上下文税、假 AI 代配顾问、8,915 行零实跑评测悖论、`S9` 假绿与 V0.2 SDK Seam 重构 | 2026-12-28 |
| [2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md](2026-12-28-vol5-confidence-audit-and-pre-landing-experiment.md) | 卷五：独立复算与口径差异、置信度分级、替代解释与证伪条件、落地前 E1–E3 实验、对 6 题拍板的简化建议 | 2026-12-28 |

## 调研边界

- **快照基准**：清洁工作树 `HEAD = 0a2eb43`（2026-12-28，Round 1 Waves 1–5 已提交态）；4 路独立只读研究子代理并行取证 + 542 张归档缺陷定量统计；卷五由主控独立复算并只读实跑 `pnpm verify` / `pnpm typecheck` / `pnpm test` / `pnpm gate:negative`（均 exit 0；未跑 `check:runtime` 与真实模型评测）。
- **纯研究沉淀**：仅新增本目录 7 份 Markdown 与登记 `_backlog/research/README.md` 索引；未修改 `packages/`、`presets/`、`checks/`、`tests/`、`probes/`、`tools/`、`docs/`、`notes/`、根 `AGENTS.md` 或 `CODING_STANDARDS.md`，未执行 `git commit` / `git push`。
- **尊重已证伪边界**：严格遵循 [2026-12-27 负知识 Note](../../../../notes/rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md)（不机械剥除有效 `BUG-NNN` 外键、不强砍薄根 `AGENTS.md`、不对 `.ts` 源码全文扫考场词、无双厂商实测分布前不调松 Release 档 `pass^3` 硬门槛、不用同模型辩论替代实测）。
- **外部思想源口径**：所涉 `mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`、`01`–`05` 及 `_faq_on_digest/{09,10,11,12,13}` 仅作思想参照，不整包拷入仓库、不写入本机绝对路径。
