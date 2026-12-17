# tests/ · keyless 回归

这里的测试只依赖 Node 内置模块和仓库夹具，不调模型、不连网、不启真实 DSH。

| 目录 | 覆盖 |
|---|---|
| [engine/](engine/) | CSV、金额/基点、M1/M2/M5、证据降级、周快照 |
| [tools/](tools/) | `deals_*` 工具注册、输出可渲染、参数边界、harness profile 保护与数据默认值 |
| [host/](host/) | Host 只读路由、owner 校验、数据目录解析 |
| [client/](client/) | client 模块的 slot 注册、本地化键与纯 view-model（空态/风险排序） |

演示/测试夹具在根 [deals-workspace/](../deals-workspace/README.md)。测试入口 = 根 `package.json` 的 `test`（`node --test tests/*/*.test.js`）。

keyless 测试不能证明真实浏览器渲染、真实 DSH 会话或真模型回答；这些表面记录在 [docs/VERIFICATION.md](../docs/VERIFICATION.md)。
