---
status: 排查中
severity: P2
opened: 2026-12-26
source: e2e
---

# BUG-453：ArchetypeHubView 的 peakCashCapCents（max=1e14）与 fundingDaysAlert（max=100000）滑块量程失真不可拖调

> 严重级别：P2｜发现：2026-12-26｜状态：排查中

## 抓法

隔离 harness 实测 pnpm e2e:run --scenario US-V8-12 并目检 02-studio-dark.png 截图

## 症状

在后台规程工作室「定制本类规矩」中，`02-trade-epc` 的「峰值垫资上限」（`peakCashCapCents`，默认 ¥5,000,000）滑块直接以 `max=100000000000000`（¥1 万亿元）为上限，圆点死死贴在最左端 0.0005% 处，拖动 1 像素就跳变数十亿元；`01-fixed-delivery` 的 `fundingDaysAlert` 同理（`max=100000` 天 ≈ 274 年，默认值贴死左端 0.12%）。

## 复现

1. 运行 `pnpm e2e:run --scenario US-V8-12` 并检查 `02-studio-dark.png`。
2. 实测输出：`peakCashCapCentsSlider(max=100000000000000,val=500000000,step=100000,sane=false)`。

## 根因定位

`packages/dsh-deals-butler/src/client/archetype-hub-view.ts:911-931` 直接把 `ARCHETYPE_THRESHOLD_LIMITS` 的极端校验硬上限（`declarative-eval.ts:160, 166`）用作 `<input type="range" max=...>`，没有区分「校验安全上限」与「交互滑块常用区间」。

## 预期合同

校验上限可保留防溢出边界，但滑块轨道应采用合理业务区间（例如垫资上限 0–5,000 万或对数刻度、垫资天数 0–365 天），数值输入框仍支持输入更大合法值。

## 牵出的失败类

mistakeClass: ui-control-range-unusable

将服务端反溢出硬上限直接绑定到 UI 滑块控件的视觉量程，导致核心定制滑块形同虚设。

## 证据面与未验证边界

- 已证：隔离 harness + 真实浏览器 `US-V8-12` DOM 读数与暗色截图目检。
- 未证：未逐一审计全部 7 类原型下每个阈值的滑块体验。

## 修复判据

1. 为 `peakCashCapCents`、`fundingDaysAlert` 等极端量程字段配置合理的 UI `sliderMax`，滑块默认值处于轨道可视中间区域而非 <1% 极左端。
