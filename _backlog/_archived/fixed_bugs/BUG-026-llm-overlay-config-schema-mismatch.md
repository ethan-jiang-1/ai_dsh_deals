---
status: 已修
severity: P1
opened: 2026-12-20
source: contract
---

# BUG-026：导出 LLM overlay 的 apiKey/model 字段不符合 DSH 0.3.0-rc.4 schema，自定义网关/模型不生效

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

读 DSH 0.3.0-rc.4 的 dsh-llm-pi-ai 与 dsh-llm-deepseek-api-key Config schema，并用生成器输出跑真实 Config 归一化验证；对照 overlay-dump-smoke 的 --dump-config 假绿。

## 症状

`node tools/export-overlay.ts`（以及它调用的 `generateCordisOverlayYaml`）生成的 LLM overlay 在 DSH `0.3.0-rc.4` 下不是有效配置，模型/网关选项实际不生效：

- `--provider openai-compatible --model gpt-4.1-mini --api-key-env OPENAI_API_KEY --base-url https://api.example.com/v1` 生成：
  `- id: llm-pi-ai` 下 `config: { apiKey, model, baseURL }`。DSH `@deepseek-ai/dsh-llm-pi-ai` 的 `Config` 是 `{ providers: dict(profile) }`；用 `Config(generated)` 解析后 `providers.get()` 为 `{}`，`apiKey`/`model` 只是被保留的未知键。该行不会配置任何自定义网关或模型。
- `--provider deepseek --model deepseek-chat --api-key-env CUSTOM_DS_KEY` 生成 `config: { apiKey, model }`。DSH `@deepseek-ai/dsh-llm-deepseek-api-key` 的 `Config` 里没有 `apiKey`/`model`；解析后 `apiKeyEnv.get()` 仍是默认 `DEEPSEEK_API_KEY`，`models.get()` 仍是默认的 `["deepseek-flash","deepseek-v4-pro"]`，请求的 `CUSTOM_DS_KEY` 与 `deepseek-chat` 都没有生效。

`probes/overlay-dump-smoke.ts` 只跑 `dsh --profile web --patch <tmp> --dump-config` 并查字符串是否存在；DSH 的 schema 对未知顶层字段不报错，所以这项门禁全绿。管理员照文档执行 `tools/export-overlay.ts` 部署后，自定义模型/网关根本不通（llm-pi-ai 完全没有 route）；带 `--api-key-env` 的 DeepSeek 配置也继续读取默认 key 并只能选择默认模型。

## 分诊与授权

- 严重级：P1 — 管理员的模型/网关配置路径整体失效；未影响基础 Demo 首页，且不泄露数据。
- 表面 / 边界：`tools/export-overlay.ts` + `generateCordisOverlayYaml` 的 DSH LLM overlay 合同 / ④ 真挂载 + 真实配置
- DSH 不变量：`--dump-config` 解析成功 ≠ 插件 Config 生效；配置生成器必须在真实 schema 上自证 provider/model/apiKeyEnv 生效，而不是检查文本。
- 触及面：无（只读测试；本卡只报告，未改产品源码）
- 授权：P1 属可自授权的修理型，但本次用户要求先报 bug，状态保持 `排查中`。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node _backlog/repro/BUG-026/repro-overlay-llm-schema.ts
# exit 1
# llm-pi-ai generated config keys: ["apiKey","model","baseURL"]
# llm-pi-ai validated providers: {}
# llm-deepseek validated apiKeyEnv: DEEPSEEK_API_KEY models: ["deepseek-flash","deepseek-v4-pro"]
```

脚本动态解析本机 `dsh` 安装路径，直接导入 DSH `0.3.0-rc.4` 的 `dsh-llm-pi-ai` 和 `dsh-llm-deepseek-api-key` 的 `Config` 来验证（未联网，不写任何 profile）。同一仓库也附 `node runtime/e2e-v2-05/repro-overlay-llm-schema.ts` 的等价开发期脚本。

## 根因（假设 → 已证）

- 已证：`generateCordisOverlayYaml`（`packages/dsh-deals-butler/src/engine/guard-policy.ts` 约 350 行）为 `llm-deepseek` 写入 `apiKey` / `model`，为 `llm-pi-ai` 写入 `apiKey` / `model` / `baseURL`。DSH 的真实 schema：
  - `dsh-llm-pi-ai` `Config = z.object({ providers: z.dict(profile).default({}).volatile() })`；profile 字段为 `apiKeyEnv`、`api`、`baseURL`、`models: [{ id, ... }]`。
  - `dsh-llm-deepseek-api-key` `Config = { ...deepSeekConfigFields, apiKeyEnv, ... }`，模型通过 `models: [...]` 指定。
- 已证：`dsh --profile web --patch <file> --dump-config` 不拒绝上述未知键，`probes/overlay-dump-smoke.ts` 的断言只查行存在与密钥零回显，因此没捕获此缺陷。
- 未包含/待验证：`llm-deepseek` 的默认 catalog 中不含 `deepseek-chat`；正确改写时需按当前 DSH 的模型 id 规则选默认模型还是自定义 `models`。

## 牵出的失败类

同机制第 1 次（V2-04 报告导出）｜处置：用 dump-config 的 YAML 语法通过冒充实装的 schema/语义验证。本卡是「导出配置只做字符串/语法门禁、没在 DSH Config 上验证生效」的失败类探针。

## 修法

- 按 DSH 0.3.0-rc.4 真实 schema 生成：
  - `llm-pi-ai` 用 `config.providers.<route>`，包含 `displayName`、`apiKeyEnv`、`api`、`baseURL`、`models: [{id,...}]`（或现有 pi-ai provider 目录里的官方 provider key）。
  - `llm-deepseek` 用 `apiKeyEnv` 与 `models: [{ id: <requested model> }]`（对照现有内置默认 catalog 支持的名字），不要写 `apiKey` / `model`。
- 把 `overlay-dump-smoke` 的断言升级为「用 DSH 导出的 Config schema 解析并断言 provider/model/apiKeyEnv 生效」，并保留一条真正的 `--dump-config` 校验。

## 修复判据

- `repro-overlay-llm-schema.ts` exit 0：`llm-pi-ai` 的 providers 非空且包含请求的网关/模型；`llm-deepseek` 的 `apiKeyEnv` 为请求的环境变量名、`models` 包含请求的模型；无未知顶层 `apiKey`/`model` 残留。
- 反例：原有默认 `deepseek` 无 custom key 流程不回归；`--dump-config` 仍通过；密钥零回显保留。
- 增补永久守卫：至少覆盖 openai-compatible + deepseek 两种 provider 的 schema 断言。

## 复现文件

- [repro-overlay-llm-schema.ts](../../repro/BUG-026/repro-overlay-llm-schema.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（DSH Config schema 与 probe:overlay 复核）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "tests/engine/customization-ports.contract.test.ts"
  ],
  "red": {
    "command": "node _backlog/repro/BUG-026/repro-overlay-llm-schema.ts",
    "exit": 1,
    "output": "reproduced"
  },
  "green": {
    "command": "node _backlog/repro/BUG-026/repro-overlay-llm-schema.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/customization-ports.contract.test.ts"
  }
}
```
