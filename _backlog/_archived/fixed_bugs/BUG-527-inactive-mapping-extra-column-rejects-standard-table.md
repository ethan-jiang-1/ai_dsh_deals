---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-527：标准表头齐全 + 遗留数据源映射：额外映射源列的 error 格/重复表头仍整表拒绝（xlsx/CSV/remote-cache）

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

只读审计 data.ts:237-288 无条件并入 extraMappedCols；repro 完整标准 xlsx + 遗留 mapping + 额外 deal_code 错误格 → 整表 error

## 症状

标准中文表头齐全时，遗留的 `数据源映射.json`（mapping 实际未激活，`activeMapping=null`）仍把映射源列当「合同列」，把合法表整表拒绝：

- 完整 8 必需列的标准 `商机表.xlsx` + 遗留 mapping（sourceColumn=deal_code…）+ 额外第 9 列 `deal_code` 含 `#N/A` 错误格 → `status error, reason xlsx 读取失败：单元格 I2 含错误值 #N/A`；
- 完整标准表头 CSV + 遗留 mapping + 两个额外 `deal_code` 列 → `status error, reason 表头重复：deal_code`；
- 同样根因在 remote-cache.ts:463-469（hasStandard=true 时 relevantHeaders 仍含 extraMappedCols，重复额外表头整表 skipped）。

DATA-CONTRACT 说「额外列会被忽略」「只对当前数据合同列做单元格类型解析；额外列/空表头列中的错误值…不参与校验」「标准中文表头继续优先直读」——此时 mapping 未激活，这些列就是额外列，不该让整表丢。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node /tmp/deals-hunt2-data/probe-xlsx-mapped-extra.ts
# status error reason xlsx 读取失败：单元格 I2 含错误值 #N/A mappingApplied undefined
node /tmp/deals-hunt2-data/probe-mapped-extra-csv.ts
# status error reason 表头重复：deal_code
node --test /tmp/deals-hunt2-data/repro.test.ts   # P1-B1 / P1-B2 fail
```

## 预期合同及出处

DATA-CONTRACT:42「额外列会被忽略；重复表头、空文件、无法解析为数字的业务值会被报告」；:73「读取时只对当前数据合同列做单元格类型解析；额外列/空表头列中的错误值、公式或日期单元格不参与校验」；:114「标准中文表头继续优先直读」。

## 根因定位

`data.ts:237-241` 无条件按 mapping 算 `extraMappedCols`；`:254` xlsx columns 过滤把它交给 readXlsxTable 做类型解析；`:284-288` relevantHeaders 判重也含它。activeMapping 为 null（missing.length===0）时这些列本该是额外列。BUG-259 只加了 missing.length>0 的激活门；BUG-153/199 的 relevantHeaders 又把 extraMappedCols 无条件并入。

## 去重

已修 BUG-259（修复不完整，同族）、BUG-153/199（相关 relevantHeaders 规则）；无活跃卡。

## 修复判据

- 只有确定激活 mapping（missing.length>0 / !hasStandard 且 core 列齐）时才计算 extraMappedCols 并纳入 columns/relevantHeaders；
- 补「完整标准 xlsx + mapping + 额外列 error 格 → read」「完整标准 CSV + mapping + 重复额外源列 → read」「remote-cache 同款」用例。

## 分诊与授权

- 数据合同/引擎真实加载边界；恢复现有标准表直读、忽略额外列合同，不改公共 schema、权限或既有决定。
- 授权：用户直接要求修活跃缺陷，父 agent 委派 BUG-527；不提交或归档。

## 根因

已证：有效映射选择发生在额外列选择、重复判定及 XLSX 单元格校验之后；选择列和使用映射是两个分离决定，标准表虽最终未映射，仍被遗留映射列阻断。

## 牵出的失败类

与 BUG-153、BUG-199、BUG-259、BUG-491 相邻；`unit-currency-and-scale-guard` 二次熔断已触发（历史 7 次）。待证伪前提「未激活映射仍可安全地提前决定读取/校验哪些列」：红测中标准表被重复额外源列及 XLSX 错误格阻断，前提被证伪。L1 将三入口的实际映射激活判断统一；不改连接器映射计算 owner。

## 修法

由表头与映射配置统一决定实际映射；XLSX 在表头读取后、数据格解析前使用此决定选择列；本地 CSV 与远端缓存使用相同判断选择重复校验列。实际生效映射、标准合同列仍拒绝重复或坏格。

## 修复落地（2026-12-27）

红测第一项在本地 CSV 断言处终止，不能单独声称远端路径也已红；XLSX 红于 `I2 #N/A`。绿测包含远端断言、启用映射、重复合同列和坏格负控。红测后修正了测试生成器错误格字符串并增强负控，不改变原先两个红断言。邻接测试 37/37，`pnpm typecheck` 通过。未跑全仓 build/check、独立审查、真实安装/页面/业务验收；交父 agent 集成审查和收口。

独立审查指出远端原有判重仅涵盖 5 个标准列，漏 `预计签约日`、`已见决策人`、`已见预算口`。补齐三入口逐列守卫后执行 `node --test tests/engine/effective-mapping.contract.test.ts`：修前 exit 1、7 通过 3 失败，三项分别显示远端 sources 1 而预期 0；修后同命令 exit 0、10/10。远端判重改为使用 `requiredHeaders('opportunities')`；已有无关重复列、有效映射与坏格负控保留。修后邻接五文件测试 45/45、`pnpm typecheck` exit 0；未构建。

审查：通过 — review-effective，2026-12-27；首轮发现远端漏判 3 个必需列，补红修复后复审 10/10，并验证非合同额外列不误拦。全仓门禁和真实页面仍待验证。

```json fix-evidence
{
  "changes": ["packages/dsh-deals-butler/src/engine/data.ts", "packages/dsh-deals-butler/src/engine/xlsx.ts", "packages/dsh-deals-butler/src/engine/remote-cache.ts", "tests/engine/effective-mapping.contract.test.ts"],
  "red": { "command": "node --test tests/engine/effective-mapping.contract.test.ts", "exit": 1, "output": "标准 CSV 误报 deal_code 表头重复；标准 XLSX 错误值 I2 #N/A 误阻断" },
  "green": { "command": "node --test tests/engine/effective-mapping.contract.test.ts", "exit": 0 },
  "guard": { "path": "tests/engine/effective-mapping.contract.test.ts" },
  "mistakeClass": "unit-currency-and-scale-guard",
  "leverageLayer": "L1",
  "premiseFalsified": "未激活映射仍可安全地提前决定读取/校验哪些列；标准表红测已反证。"
}
```
