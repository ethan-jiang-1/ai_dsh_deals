# Agent Note: 否决分片导出凑数、中文散文正则代真值、跳过代码双轴审查与放宽工具 Schema

Status: rejected — 4 条诱人捷径经实证制造假绿与逃逸缺陷，永久禁行

## Problem

在 Round 4（`e9c22cc..4943dd6`）推进压缩、提速与省 token 时，团队/智能体反复采纳了 4 条看起来「短期很快」的工程捷径。取证总账（`HEAD = 4943dd6`）证实这 4 条捷径不仅没有根治复杂度，反而在门禁全绿的情况下直接制造了 12 个现存缺陷与 20 个实测评测 FP/FN。

## Proposal

被否决的 4 条诱人捷径：

1. **按单文件拆出重复 re-export 门面来凑导出宽度达标（Goodharting）**：为让单个文件导出槽位数落入阈值，将 3 域拆成 21 个文件并保留重复门面（`policy/` 槽位反由 66 涨至 81，域级唯一导出 193 个一个未删），且基线表漏管 6 个顶层公开文件。
2. **用大规模中文散文正则与合成 `--self-check` 替代真值/真模型评测**：在 `organic-scenarios.ts` 堆砌 80 条中文措辞正则并用零模型 `transcript-cli.ts --self-check` 打印 `27/27 verified`，导致 10/10 好回答误杀（FP）、10/10 造假/错 verdict 放过（FN），甚至 `F8` 自带黄金正例事实颠倒。
3. **以「批次收尾/小改/后续补审」为由连续跳过代码卡 Fresh-Context 双轴审查**：Round 4 连续 29 张卡填写 `审查：跳过`（56.9%），直接放过了条件切换 Hook（P0 崩溃）、C1-1/C1-2 退化与多处安全绕过；对比 Wave 0–1C 每波独立双轴审查均抓出真实 P1。
4. **为省输入 token 把工具 JSON Schema 压成无类型 `{ type: 'object' }` 并放宽 `additionalProperties: false`**：引入 `COMPACT_ANALYZE_PAYLOADS` 与 `relaxSchemaAdditionalProperties`，导致失去 constrained decoding、丢失单位/枚举、`composite` 截断成 `{…}`、拼错可选字段被静默吞掉、`stress` 零校验。

## Alternatives considered

- **维持现有抽样导出基线并仅人工提醒不刷榜**：否决。只要衡量器只看部分单文件，智能体优化仍会滑向分片凑数；改用 `DOMAIN_EXPORT_BASELINES` 锁域级唯一导出与 `duplicateExtraSlots === 0`。
- **继续修补单条中文正则（如加更多同义词或负向前瞻）**：否决。自然语言措辞组合发散，越补越脆；改为机械可证伪不变量（Tier 1）+ 跨厂商量表（Tier 2）+ 人工品味清单（Tier 3）。
- **允许代码卡跳过审查但事后靠全仓 `pnpm check` 兜底**：否决。机械门禁不查业务逻辑漂移、假正例、条件洗白或权限影子契约；已由 `checks/rules/backlog.ts` 封禁 `opened >= 2026-12-29` 代码卡的 `审查：跳过`。
- **保留 `relaxSchemaAdditionalProperties` 仅靠 prompt 嘱咐模型别拼错字段**：否决。提示词约束无法替代运行时 fail-loud 校验与 provider 约束解码。

## 重启条件

- **导出分片**：永不以重复转发门面凑指标；仅当拆分对应真实的独立变化原因并同步删除旧门面、保持 `duplicateExtraSlots === 0` 时才允许拆文件。
- **散文正则评测**：仅当某字段本身是闭集枚举/结构化协议码（而非开放中文措辞）时才允许精确匹配；开放自然语言语义必须走跨厂商量表或人工盲评。
- **跳过双轴审查**：仅当卡片为纯无代码改动的调研/索引/文档整理且不涉及公共合同或验收标准时才可豁免；任何触及 `src/`、`tests/`、`checks/`、`probes/`、`tools/`、`archetypes/` 或 `presets/` 的新卡均不得跳过。
- **压缩工具 Schema**：仅在真实 provider 报告硬性 Schema 体积/嵌套上限阻塞、且保留标量类型、`additionalProperties: false` 与服务端完整运行态 `validateDshSubsetValue`（并经真实 `dsh-contract-smoke` 验证）的前提下才允许精简**描述文字**，永不剥离类型或校验。
