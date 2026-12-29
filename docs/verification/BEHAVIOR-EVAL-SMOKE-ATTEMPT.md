# Behavior Eval 一手真模型 Smoke 尝试记录（2026-12-29）

- **命令：** `pnpm probe:behavior-eval:live --tier smoke --inherit-default-model --out /tmp/c3-smoke-report.json --concurrency 4`
- **环境：** 本机 `~/.dsh` 存在，但只读继承未找到可用模型凭据；未写 `~/.dsh`。
- **结果：** `EXIT=1`；输出：
  - `behavior-eval-live-runner warning: deals-butler: no credentials for the selected model provider were found in <HOME>/.dsh/.credentials.yaml; no credentials were copied.`
  - `behavior-eval-live-runner: no inherited model overlay or credentials found under ~/.dsh (read-only)`
- **判定：** **blocked（无凭据）**——没有产生真模型 Smoke 记录；`behavior-eval-current.json` 保持 `unverified`；并发执行器已由单测（4 runs/concurrency 2 → maxActive=2、completed=4）验证，但 `<3min` 真模型计时未验证。
- **复跑前置：** 在 `~/.dsh` 配置可用模型凭据（或显式 `--provider/--model`），或由有凭据的人运行上述命令；只读 `--inherit-default-model` 不写全局。
