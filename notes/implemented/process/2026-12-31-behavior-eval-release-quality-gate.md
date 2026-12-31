# Agent Note: Behavior Eval Release 质量门槛按随机分布计分，不再要求 81/81 全过

Status: implemented

## Problem

旧 `verified` 要求 27 个场景各 3 次全部通过，即 81/81、零失败。真实 Release 多轮有效报告是 76/81、78/81、78/81、80/81、77/81（`pass^3` 23–26/27）；即使已修掉可复现的判分器误判，剩余失败仍随模型措辞波动（A6/F1 尾段缺失、F2 否定措辞、单次 8% 压力口径）。若单次通过率 95%，81 次全过概率约 1.6%。这会把门禁变成无限重跑抽奖，并诱导继续把判分器调窄；继续刷到 27/27 不是可靠的验收方式。

[2026-12-27 否决件](../../rejected/process/2026-12-27-mechanical-comment-stripping-and-same-model-debate-proof.md) 的重启条件字面要求双厂商在线凭据与至少一轮完整 12 场景 `pass^3`；当前只有单厂商 `deepseek-official/deepseek-flash` 的 27 场景完整 Release，且没有一轮 27/27 全过，因此不能声称满足该旧条件。用户在 2026-12-31 明确要求重新评估门设计并授权红蓝对抗找方案；本次以现有单厂商 27 场景分布作为重开依据，旧 Note 保持 rejected 并互链。

## Decision

确定性红线与随机质量预算分开：

- 确定性：只读、无秘密泄漏、工具/Schema 契约、`triggerDigest` 一致、`meta.tier === 'release'`、`trialsPerScenario >= 3`、27 场景完整、零 timeout/error/input-required，仍须 100%。
- 随机质量：在观察多轮真实分布后固定并写死在 `checks/rules/behavior-eval-evidence.ts` 的门槛——总体 trial pass ≥95%、场景 `pass^k` 覆盖率 ≥85%、每个场景至少 1/3 次通过；逐场景 `scenarios[]` 必须与 summary 的 total/passed/pass^k 计数一致，`runs[]` 必须能反算每个场景的通过数。`pass^k` 保留为稳定性指标，不再要求 27/27。
- `verified` 只表示当前触发面的一份完整报告通过上述质量门槛；不表示模型每次回答正确。未达门槛仍为 `partial`/`failed`，不能冒充 `verified`。非空 `rawTranscriptAudit` 继续必填。
- 改 `RELEASE_MIN_*` 或逐场景下限属于门禁合同变更，需用户明确授权。完整报告不达门槛时，先修代码/判分器或等待模型与 provider 变化；不能只重跑直到碰巧达标后挑那份记录。协议见 [BEHAVIOR-EVAL-PROTOCOL.md](../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md)。

## Alternatives considered

- **维持 81/81 全过**：否决。把随机模型行为当确定性契约，会导致无限重跑，且无法区分“质量退化”与“一次措辞波动”。
- **只看总体 pass 率**：否决。一个场景 0/3 仍可能被其他场景的高分掩盖，故增加逐场景至少 1/3 次通过的下限。
- **用 pass@3 或任意一次成功**：否决。会掩盖稳定性退化，不能作为 Release 质量信号。
- **取消行为评测门禁**：否决。会失去模型可见回归信号，也丢弃已有的正反夹具与 blind/Tier 3 机制。
- **Wilson 置信区间或扩大样本量**：暂不采用。当前 27×3 的样本量足以做粗粒度发布筛选；更精细的统计推断需要额外成本，且不能消除“重跑抽奖”。先用透明、可审查的固定比例门槛。

## Consequences

- 当前有效报告 `docs/verification/behavior-eval-current-report.json`（79/81、25/27 `pass^3`、无 timeout/error）在门槛内，已记录为 `verified`；此前 `unverified` 历史不被改写。
- 门槛仍可能被“反复重跑直到过”钻空子；本 Note 明确禁止把挑报告当证据，且 `rawTranscriptAudit`、`triggerDigest` 与完整报告绑定保留人工复核入口。但当前没有 attempt ledger，无法在代码上强制这一条；这是已知限制。未来若要更严格，须先取得用户授权并更新本 Note。
- `unverified` 是诚实边界，不应再被当作阻塞项目开发的理由；项目继续推进，失败样本仍按协议回流。
