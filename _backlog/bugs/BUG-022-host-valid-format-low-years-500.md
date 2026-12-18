---
status: 排查中
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-022：Host 对四位年份小于 1000 的合法格式 quarter/asOf 返回 500 而不是 400 或正常处理

> 严重级别：P2｜发现：2026-12-18｜状态：排查中

## 抓法

临时 Host/引擎脚本用 0050Q4、0100-01-01 等低年份输入，检查 route 状态码与内部异常。

## 症状

Host `?quarter=0050Q4&asOf=2026-12-17` 返回 HTTP 500 `SNAPSHOT_FAILED`「季度格式必须是 YYYYQ1..YYYYQ4」；`?asOf=0999-12-31`、`?asOf=0100-01-01` 同样 500。`parseQuarter("0050Q4")` 返回 `{"label":"50Q4",...}`（前导零丢失），Host 的预校验却先接受了这个格式。约 1100 个年份 0100–1200 中约 900 个可复现 500。`tools` 的 `deals_overview({quarter:'0050Q4'})` 也抛出同一错误。

`packages/dsh-deals-butler/src/host/AGENTS.md` 要求「`asOf`/`quarter` 校验失败要 400」；错误不在输入格式，而在 parseQuarter 归一化丢失四位年份后，再由 `computeOverview` 重新 parse 时炸成 500。

## 分诊与授权

- 严重级：P2 — 极端年份输入；但处理路径应该是确定性 400 或正常结果，而不是内部 500。
- 表面 / 边界：engine/dates（`parseQuarter`）+ Host 路由 + tools / ② 行为与 Host 响应
- DSH 不变量：fail-loud（输入校验失败应与内部错误分开）
- 触及面：现有 asOf/quarter 校验约定
- 授权：自授权（P1/P2 修理型；本轮只报不修）

## 复现

复现状态：稳定 — 临时 Host/引擎脚本

```sh
node /tmp/host-tools-quarter-zero.ts
node /tmp/host-tools-year-ms-asof.ts
node /tmp/host-tools-valid-date-fuzz.ts
```

代表输出：

```text
parseQuarter("0050Q4") => {"label":"50Q4","startMs":-607564800000,"endMs":-599616000000}
host /snapshot?quarter=0050Q4 => 500 {"ok":false,"code":"SNAPSHOT_FAILED","message":"季度格式必须是 YYYYQ1..YYYYQ4"}
```

边界：四位年份在 `0000`–`0999` 的输入；普通四位年份（如 2026）正常。`asOf` 被 parseIsoDate 接受后，`quarterOfDate`/`parseQuarter` 丢失年份格式；`Date.UTC` 对 0–99 年还有 1900 年映射。

## 根因（已证）

`parseQuarter` 用 `Number(year)` 重建 label（`${year}Q${quarter}`），前导零消失；之后 `runOverview` 的 `parseQuarter(options.quarter)` 看到少于 4 位的字符串又抛错。`quarterOfDate` 走同一函数，因此有效 asOf 也能触发 500。Host 只做了一次形式校验，没有使用归一化后的 label 或统一 400 出口。

## 牵出的失败类

同一机制第 1 次：日期/季度归一化丢字面格式，校验与计算使用不同形式；年份 <1000 全部共享。

## 修法（初步）

保留四位年份（或明确只接受 1000–9999 并对低年份返回 400），`parseQuarter` 的 label 与输入保证同一形式；补 Host 400/正常路径测试，确保不出现内部 500。
