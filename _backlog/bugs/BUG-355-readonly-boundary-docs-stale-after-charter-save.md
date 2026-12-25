---
status: 排查中
severity: P2
opened: 2026-12-25
source: audit
---

# BUG-355：多处现行文档仍称只读/唯一写动作是 deals_snapshot，未同步 V7.2 的 owner-only 规程保存写通道

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane H（文档对拍）：grep 只读写边界表述，对照 ARCHITECTURE.md:181 与 owner-override Note 的写通道

## 症状

V7.2 新增 owner-only POST 写 `<dataDir>/定制叠加/...override.json` 后，多处现行文档仍称「唯一写动作是 deals_snapshot / 本地文件只写周快照」：`packages/dsh-deals-butler/README.md:44`、`README.md:131`、`ARCHITECTURE.md:67`、`DATA-CONTRACT.md:186`、`PRODUCT.md:44`；而 `ARCHITECTURE.md:181` 自己已写该 Host POST 写盘 → 同文件自相矛盾。

## 分诊与授权

- 严重级：P2 — 文档合同漂移（只读边界表述与「唯一写动作」口径），误导授权/审计判断。
- 表面 / 边界：docs / README / PRODUCT 的写边界声明 / ④ 文档
- DSH 不变量：文档合同与现行实现一致
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

`grep -rn "唯一.*写\|只写\|写动作" README.md docs/design/*.md docs/product/PRODUCT.md packages/dsh-deals-butler/README.md` 对照 `ARCHITECTURE.md:181` 与 BUG 引用的 owner Note（POST /deals-butler/archetype-override）。

## 根因（假设 → 已证）

V7.2 加写通道时只更新了 Owner Note / DATA-CONTRACT 新段，未同步这些旧表述。

## 牵出的失败类

写边界文档在新增写通道后未全局同步｜处置：本轮仅建卡。
