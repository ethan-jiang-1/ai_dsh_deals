---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-085：verify 的 bundle manifest 门不校验 files 是否覆盖 presets/locale/patch，也不校验 main/exports["./client"] 可解析

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 07-package-files-coverage.ts（exit 1 = 门禁没拒绝）

## 症状

三个变异都 verify exit 0：(A) files 改成 [lib, icon.svg, README.md]（丢 presets、locale/*.json、cordis.patch.yml；打出的包没有 preset 与 locale）；(B) main 改成 ./lib/host/does-not-exist.js；(C) 删除 exports["./client"]。checkManifest 只对列出的 files 项做 existsSync（反向检查），exports 只检查已列 target 是否存在，main 根本不读。

预期：package.json.files 必须覆盖运行必需 presets、locale、cordis.patch.yml；main 与关键导出必须指向可解析的目标；缺一项即 verify 红，不能等 check:full 的 probe:dist 才发现。

## 分诊与授权

- 严重级：P2 — P2 — 发布内容缺预设/locale/patch 时 `pnpm check` 仍全绿，只能靠 check:full 的 probe:dist 兜底；属于打包/安装主路径的仓门盲区。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/07-package-files-coverage.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：docs/design/ARCHITECTURE.md:29（包清单 main/exports 指向 lib/*.js；files 是发布内容）；checks/README.md:7（bundle 元数据门禁）；checks/verify.ts:262-293

## 根因（假设 → 已证）

checks/verify.ts:287-294（只查 files 中列出的项存在）；:262-272（exports 缺键不查）；checkManifest 无 manifest.main 校验

未真装坏包；只做 verify 文本层自证伪。修法：REQUIRED_FILES_FOR_PACKAGING 必在 files 里；检查 main 与 dsh.client 相关 exports 键存在且 target exists（build 后可解析）。

未验证边界：没有生成/安装丢 files 的 TGZ；按 dist-smoke 的 dump-config 预期会红。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [07-package-files-coverage.ts](../../../tests/repro/BUG-085/07-package-files-coverage.ts)
- [repro-common.ts](../../../tests/repro/BUG-085/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/verify.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-085/07-package-files-coverage.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-085/07-package-files-coverage.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-085/07-package-files-coverage.ts"
  }
}
```
