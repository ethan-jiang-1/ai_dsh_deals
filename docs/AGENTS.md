# AGENTS.md — 文档标准（`docs/` 子树）

本文件约束 `docs/` 下的人读文档。Agent Note 的格式由 [notes/README.md](../notes/README.md) 拥有；backlog 由 [_backlog/AGENTS.md](../_backlog/AGENTS.md) 拥有。标准对照 DSH 上游的 `docs/AGENTS.md`；上游文档不在本仓，只作来源，本仓规则以本文件为准。

## 一个事实一个家

- 现行产品意图、架构、数据合同、证据规则和运行方式写在 `docs/`。
- 决定理由、被否决的方案和长期代价写进 `notes/`；`docs/` 用链接指向它，不复述理由。
- 「要不要做、还没定」写在 `_backlog/`；不要用一条待定事项冒充现行合同。
- 一条事实只在一个页面讲透，其他页面链接过去，不维护副本。

## 分层

目录分层、子目录索引与文件归属见 [README.md](README.md)；复杂合同子目录先读 [design/AGENTS.md](design/AGENTS.md)。本页只放事实归属与写作规则。

## 写作规则

- 用现在时描述现在真实的行为；历史变化由 git 与 Agent Notes 承载，不在合同里写变更日志。
- 写清边界、失败方式和未验证的表面。没有验证到的事不能写成已支持。
- 数字和规则以 [design/DATA-CONTRACT.md](design/DATA-CONTRACT.md) 为准；证据降级规则以 [design/EVIDENCE.md](design/EVIDENCE.md) 为准；安装与运行以 [operations/OPERATIONS.md](operations/OPERATIONS.md) 为准。
- 命令必须可复制执行；相对链接必须指向真实文件（`pnpm verify` 检查）。不要粘贴运行 token、密钥或真实经营数据。
- 文档按读者和层次组织：`product/PRODUCT` 讲意图，`design/ARCHITECTURE` 讲结构与 DSH 映射，`design/DATA-CONTRACT`/`design/EVIDENCE` 讲硬合同，`operations/OPERATIONS` 讲运行，`product/ROADMAP` 讲边界，`verification/VERIFICATION` 是这一次交付的证据记录，`GLOSSARY` 是稳定术语。

## 更新义务

- 改公开行为、数据结构、证据规则、工具、preset、skill 或安装路径时，同一次变更更新对应文档和 Note；测试与仓库检查负责把明显漂移挡住。
- [verification/VERIFICATION.md](verification/VERIFICATION.md) 只在真有验证时写，必须说明验证面、环境与没验证到的部分。不能把它当成愿望清单或替代测试。
- 新增 Note 时按 [notes/AGENTS.md](../notes/AGENTS.md) 查重与取代；不要为机械改动制造设计文档。
- 文档里不写无来源的「应该」「预计」；没有证据就写缺口并链接到 backlog。
