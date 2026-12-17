# _archived/ · 已离开活跃区的记录

归档按最终状态分池。本仓目前只启用工作树归档（L0）与 Git 历史；参考仓的 `ledger.json` 冷账本与 `backlog:gc` 尚未启用。归档量增长到需要出树时，再引入并保持 `BUG` 编号水位单调。

| 池 | 内容 | 索引 |
|---|---|---|
| [settled_issues](settled_issues/README.md) | 已有结论的问题卡 | 归档时保留文件名与正文，更新索引 |
| [suspended_issues](suspended_issues/README.md) | 用户明确叫停、尚无结论的问题卡 | 常驻工作树 |
| [fixed_bugs](fixed_bugs/README.md) | 已修复缺陷 | 保留 BUG 编号与 fix-evidence |
| [suspended_bugs](suspended_bugs/README.md) | 已确认但暂停的缺陷 | 保留编号，不重开已修卡 |
| [research](research/README.md) | 不再服务活跃消费者的研究题 | 整题目录迁入 |

搬迁用 `git mv`，文件名保持不变、正文不重写；更新来源索引与目标池索引。归档卡是历史证据，不是实施授权；引用归档不使其「复活」。
