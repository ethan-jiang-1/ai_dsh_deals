---
status: 已修
severity: P2
opened: 2026-12-27
source: e2e
---

# BUG-486：超长单名把单卡与抽屉横向撑爆（标题 2532px / drawer 2550 vs 680）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

临时 fixture 把 OPP-1101 商机名称改 227 字符无断点 ASCII，实测 card scrollWidth 1898、drawer scrollWidth 2550 vs clientWidth 680

## 症状

超长单名把单卡与抽屉横向撑爆：临时 fixture 把 OPP-1101 商机名称改成 227 字符（汉字 + 6 段无断点 ASCII）后，`.dbt-v8-card-name` scrollWidth=clientWidth=1898、right=2274.8（vw 1440）；打开抽屉 `drawer.scrollWidth 2550` vs `clientWidth 680`，`.dbt-v8-drawer-title` scrollWidth 2532 / clientWidth 464；原文视图 2550/680。文字冲出卡片/抽屉右缘。320/390 窄屏也可能溢出。

## 复现

```sh
node /tmp/deals-hunt-adversarial-ux/probe.ts longname
# run-longname/shots/longname-drawer.png；数值见上
```

## 预期合同及出处

V9 AC-4「390px 零裁切零溢出」+ V9 视觉质量边界；任意合法长度单名不得造成横向溢出。

## 根因（已证）

`styles.ts:1048`（.dbt-v8-card-name）、`:1173`（.dbt-v8-drawer-title）无 overflow-wrap:anywhere；`:1171` 只给 wrap 加了 min-width:0。全文无 overflow-wrap。

## 去重

grep 超长名称/overflow-wrap 无同题。


## 修法

`styles.ts` 给 `.dbt-v8-card-name` 与 `.dbt-v8-drawer-title` 增 `overflow-wrap: anywhere; word-break: break-word;`（原容器 min-width:0 保留）。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——长无断点文本在卡片/抽屉标题统一可断行，不靠临时截断。

## 修复判据

227 字无断点单名真 Chrome 下 home overflow=false；drawer.scrollWidth=clientWidth（680=680）；title scrollWidth=clientWidth（464=464）。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：W4 client 套件 30/30；真 Chrome longname 复核 home overflow false、drawer/title scrollWidth=clientWidth；W4 审查确认。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/styles.ts",
    "tests/client/w4-client-contract-hardening.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/deals-hunt-adversarial-ux/probe.ts longname",
    "exit": 1,
    "output": "旧 longname：card scrollWidth 1898；drawer scrollWidth 2550 vs clientWidth 680；title 2532 vs 464"
  },
  "green": {
    "command": "node --test tests/client/w4-client-contract-hardening.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/w4-client-contract-hardening.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设卡片/抽屉标题无需 overflow-wrap 也能在 390px/1440px 内断行；实测 227 字无断点单名把 card 和 drawer 横向撑爆（2550 vs 680），已加 overflow-wrap:anywhere + word-break。"
}
```
