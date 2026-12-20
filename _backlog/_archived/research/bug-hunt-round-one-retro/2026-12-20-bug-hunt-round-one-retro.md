---
topic: 第一轮深度 bug 猎取 + 67 张缺陷修复 Retro
intent: 用本轮 67 张已修卡、GIT 历史、上轮 Retro 和现行门禁，找出一批缺陷穿过全绿门禁的逃逸类，并排出下一次可执行的预防项。
---

# 第一轮深度 bug 猎取 Retro：多武器抓 bug 很快，真正漏点在哪里

## 30 秒摘要

这一轮从 209 项测试全绿的基线出发，7 个按表面分工的只读探索子任务 + 3 个 P1 补猎子任务，找到 65 张新卡，连同上一步已建的 BUG-025/026 共 **67 张**（P0 1 / P1 12 / P2 54）并全部修复归档。快的原因不是碰巧：按表面分派、每张卡都要有稳定 repro、用独立 oracle 和对抗脚本，而不是只看现有测试。慢的代价和真教训在另一边：

- 最贵的漏点是**真实边界被假边界代替**：fake host、同对象 WeakMap、preset scope 的 `getAll()`、只看 `--dump-config` 文本、字符串形状的路径比较——每一条都在单测里“绿”，在 DSH 里错。
- 门禁**只证明形状**（文件存在、链接前缀、子串包含、非空章节），不证明断言或语义；本轮一半的 P1/P0 类缺陷就藏在这个缝里。
- 有一张 `source=gate` 的卡（应为 audit）不是现有门禁抓到的，而是我们**回头故意变异门禁**才抓到的；`pnpm check:full` 当时全绿。
- 真正有效的不是“多写几条例证”，而是：独立重算的 oracle、CSV↔xlsx 差分、边界/溢出/原型键的对抗输入、真 DSH 请求面、以及把门禁当代码去变异审查。
- 20+ P0/P1 的目标没有达到（实际 13 张 P0/P1）；第二轮 3 个补猎子任务也没找到新 P0/P1。以后应把停止条件改成**风险表面覆盖饱和**，不是凑数量。

## 数据

| 项 | 值 |
|---|---|
| 本轮范围 | `BUG-025`–`BUG-091`，67 张；修复后全部 `已修` 归档（总归档 91 张，活跃 0） |
| 严重级 | P0 1（BUG-025）· P1 12 · P2 54 |
| 来源（卡片 source） | e2e 1 · contract 41 · audit 10 · toolchain 6 · gate 9 |
| 发现前基线 | `pnpm check` 实测：209 项测试 + typecheck + verify + gate-negative 全绿；VERIFICATION 记录 `probe:harness/page/page:states/schedule` 也通过 |
| 修复后 | `pnpm check`：259 项测试全绿；`pnpm check:full`（harness/page/page-states/v2/overlay/schedule/dist）：通过 |
| 测试资产增量 | 新增 7 个 `hunt-*` 测试文件、50 条 `test()`，以及 `tests/helpers/client-hooks.ts`（有状态 React hook 测试运行时） |
| 探索方式 | 7 个表面子任务 + 3 个 P1 补猎；全部只读，候选必须带可执行 repro；lead 复跑后建卡 |
| 过程失误 | 批量归档时真实碰到过：文档链接指向归档卡、bug index 被带 end marker 的标题截断（后来正是 BUG-083 的症状）——由 `pnpm verify` / `backlog:verify` 当场抓出并修 |

> 注：`source` 是每张卡的主要来源（怎么抓到），不是逃逸类的唯一归属。`gate` 类是回审门禁的变异探针，不是原有门禁自动抓到的。本文按逃逸机制重新聚类，与 source 不一一对应。

## 逃逸类（按主类，例子可重叠）

| # | 逃逸类 | 本轮例子 | 本应拦住它的机制 | 为什么没触发 |
|---|---|---|---|---|
| A | **真实边界被假边界代替** | 025（P0）·026·064·065·071·073 | `probe:harness`、`probe:overlay`、fake-host 单测、DSH 0.3.0-rc.4 的 Config/Agent 语义 | harness 只见 preset scope 的 `getAll()`；单测传的是同一对象（DSH 会 detach/copy）；`--dump-config` 不报未知键；`load_tools` 的字段靠记忆写成 `names`；证据路径兼容靠字符串形状而非真实路径 |
| B | **解析器与算账只有例证，没有生成式 oracle** | 027–038 的解析/舍入/边界；051/052/056/057 的求解与溢出 | 合同逐条/数值边界用例 | 例证只覆盖“常见数字”；没有 CSV↔xlsx 对拍、没有最小价/单调性/舍入邻居不变量、没有前导空白/原型键/安全整数溢出的固定表 |
| C | **同一事实多个出口，只钉住一个出口** | 041·047·054·056·059·061·073·074 | same-fact.contract.test.ts 和“同一事实一个 owner” | 断言是逐出口手写的；render 文本漏了新 collections，Evidence 组是手写枚举，`presentationMeta` 从对象身份找 root，链接兼容用形状判断 |
| D | **客户端状态机 / useEffect 依赖没有运行时状态测试** | 058·060·062·059 | client tests、SSR 首屏断言 | 主要是 `ReactDOMServer` 首渲染；没有真实 hook 运行时，刷新后同 quoteId 输入变化、编辑后还原、useEffect 依赖都测不到 |
| E | **门禁只证明形状 / 自证式证据** | 078–091（gate 族）·048/049/079 · 044 | `pnpm verify`、`contract-map`、`gate-negative`、`backlog:verify` | “文件存在/路径前缀/任意包着 pnpm 的字串”就能过；新已结 issue 不写落地记录则条件分支不进入；`moduleSpecifiers` 正则看不到注释；新测试文件名不被扫描；索引/计数手工维护 |
| F | **路径、来源与信任边界按词法/deny list** | 063·065·066·067·084·069·070 | read-boundary / path containment / harness 隔离断言 | `path.resolve()` 词法折叠 vs 内核先跟 symlink 再 `..`；根 `/` 的前缀 `/` 拼接成 `//`；`lstat` 祖先不查；策略文件按 repo demo 而不是 session 数据目录找；错误信息回显疑似密钥 |
| G | **文档/合同/skill 与实现各说各话** | 039·040·042–046·048–050 | 合同指纹、链接检查、skill 校对 | 计数硬编码、contract/skill 表漏列列名、旧能力声明未回收、合同内部自相矛盾、`head 4096` 不是 DSH 的 `headChars`；没有“声明—实现”可执行对拍 |
| H | **错误原因/未知被吞掉或被换成文案** | 053·055·057·054 | 证据降级与 unknowns 断言 | 只断言最终数字/状态，不断言 reason；L1 合并把 CSV 失败改写成“没有 CSV 表”；0 收入文案不是同一 owner |

重叠说明：025/026/064/071 同时是“真实边界”与“同一事实多个出口”；079 同时是“门禁形状”和“合同账证明力”。每卡主类只算一次时，A/D/E/F 是这次最沉重、也最可预防的四类。

## 本应更早拦住的三条黄金断言

1. **“真模型请求里的工具列表”是 `probe:harness` 没看的模型面。** `probe:harness` 只看 preset generation scope 的 `getAll()`；child Agent scope 上 preset 自己的工具会变成 inherited，`ctx.tools.restrict` 把它们一起过滤掉。这个 P0 在 `check:full` 全绿时把主路径全砍掉。
2. **“dsh 接受这个 YAML”不等于“这个 YAML 生效”。** `dsh --dump-config` 对未知键不报错，`apiKey`/`model` 被静默忽略，所以 overlay 探针只能证明语法。必须调用 DSH 的真实 Config schema（或运行中的真实路由）断言 providers/models/apiKeyEnv。
3. **“证据字符串里有测试路径”不等于“测试证了这个条款”。** 合同—测试账只检查 `tests/` 前缀、链接文件存在和非空；`tests/README.md` 是文档、空的行为列能过、夹杂 "pnpm 文档" 的散文能当命令。必须要求可解析的真实 `*.test.ts` / probe 文件和可执行命令，且要有门禁自己的变异反例。

## 上轮 Retro 预防项回访（2026-12-20）

| 上轮预防项 | 状态 | 本轮证据 |
|---|---|---|
| 合同到测试的追踪账 | **已落地，但只证形状** | [CONTRACT-TEST-MAP](../../../../docs/verification/CONTRACT-TEST-MAP.md) 有 21 条 + 指纹；本轮 BUG-079 证明 doc README/空格/空列/散文命令可通过，048/049 证明“已覆盖”的证据文件根本没断言目标行为 |
| 缺表/空/错误/stale 状态矩阵 | **部分落地** | [page-states.ts](../../../../probes/page-states.ts) 从 2 个 fixture 长到 4 个（missing-opportunities/empty-dir/missing-quotes/imperfect-reality）；本轮仍发现 045（文档只写 2 个）、077（DATA_EMPTY 丢掉原因）；客户端刷新/编辑状态（058/060/062）不在这个矩阵里 |
| 边界输入台账 | **有表无 runner** | CONTRACT-TEST-MAP 的边界输入台账存在，但只是表格；本轮在同类里继续冒出 027/051/052（价格求解）、030–038（xlsx/L1 词法）、038（capturedAt 空白）、056（周差额溢出） |
| 同一事实一个 owner | **部分落地** | [same-fact.contract.test.ts](../../../../tests/engine/same-fact.contract.test.ts) 在，但 041/074（render 漏 collections）、071/073（presentationMeta 的 dataDir/兼容路径）、059（证据组手写枚举）说明多出口仍会分叉 |
| 路径、来源与生成物的 fail-closed 检查 | **部分落地** | 本轮抓到 063（symlink+`..` 绕过）、065（策略文件读错目录）、066/084（harness 祖先 symlink）、067（root `/` 判断）、069/070（overlay 参数校验） |
| 批次 Retro 节奏 | **已落地，本次复用** | [retro 方法](../../../methods/retro.md) + 这一篇；本轮仍只能事后补类别与回访 |

结论：上轮六项都“有文件”，但没有一项成为**可执行的类级 oracle**，所以本轮仍在同一批表面里反复发现实例。这是最值得刻在墙上的话：**文档里有表格 != 有门禁；门禁里有检查 != 断言语义。**

## 本轮已补的防线（不是建议，是 2026-12-20 已落地的）

- 67 张卡逐卡有 `## 复现/根因/修法/牵出的失败类/修复判据`、`json fix-evidence`、红→绿命令与永久守卫路径，全部归档于 [fixed_bugs](../../fixed_bugs/README.md)；`pnpm backlog:verify` 全过。
- 新增 50 条 `test()`（7 个 `hunt-*` 测试文件）和一个可复用的有状态 React hook 测试运行时 [client-hooks.ts](../../../../tests/helpers/client-hooks.ts)；覆盖了 058/060/062/059 等原先只有 SSR 首屏的路径。
- 门禁加强：合同账要求真实 `*.test.ts`/probe/checks 证据链接、非空行为列、以 `^node --test|pnpm ...|npx` 开始的命令；新已结 issue 必须有落地记录、验收标准、issue-evidence 与审查；活跃 issue 索引缺行会红；新测试文件名不按 `*.test.ts` 会红；manifest 校验 `files`/`main`/`exports`；`check:runtime` 6 段接线和 CI `check:full` 被测试 pin；`moduleSpecifiers` 识别注释；TS-only 追踪 `lib/` 手写 JS；门禁指纹随文档变化强制更新。证据见 [checks/](../../../../checks) 与 `tests/checks/`。
- 工具链：`bug:new` 并发取号加锁、`--repro-file` 名字安全化并保持标签、`bug:index` 用整行 marker 并转义标题里的 `<!-- bug-index:end -->`、`build-dist` 先重建 lib、harness 祖先 symlink 检查、export-overlay 未匹配映射 fail loud 且不回显密钥。
- 复现资产归位：所有 67 个 BUG 的 repro 已从 `_backlog/bugs/repro` 一路移到 [tests/repro](../../../../tests/repro/README.md)，`bug:new --repro-file` 的新默认路径也改为 `tests/repro/<BUG-ID>/`；`_backlog/bugs` 只留 BUG 卡与 README。`tests/repro` 注明不是 keyless，且不进 `pnpm test`。

## 下一轮预防候选（按杠杆排序，未立卡）

| 优先 | 候选 | 具体做法 | 拦哪类 | 首验方式 |
|---|---|---|---|---|
| 高 | **真实 DSH 请求/Config 语义探针** | 把 DSH 0.3.0-rc.4 实际加载的 Agent 工具列表（child scope）、`llm-deepseek`/`llm-pi-ai` Config schema 和 `load_tools` 真实 arguments 纳入 `probe:harness`/`probe:overlay` 或新的真实边界门；不要只断言 preset scope `getAll()` 或 `--dump-config` exit 0 | A（025/026/064/071/073） | 用 0.3.0-rc.4 真 Loader 构造一个未修复 mutate（去掉 allow/builtin 或换回 apiKey）时探针必须 exit≠0 |
| 高 | **跨出口投影通用 oracle** | 写一个从 home snapshot 递归收集所有 evidence 的 walker；对 render/meta/home/client 每个模型可见/可点击证据断言 100% 对应；新 `collections.*` 字段只要有结构就必须有文本/证据出口 | C（041/074/059/061 等） | 把 renderOverview 里 collections 的循环删掉，oracle 必须红；再加新字段时同测 |
| 高 | **可执行的属性/差分/边界套件** | 把本轮一次性 oracle 固化为固定种子、确定性、无外依赖的 node:test：CSV↔xlsx 同值对拍；求解器 floor/target 的最小价 + p−1 不满足；金额/比例舍入 neighbor；snapshot/日期边界；原型键/空白/前导零 | B（027/030–038/051/052 等） | 每次改 `quote-core`/`xlsx`/`snapshot` 都跑；删掉修好的分支回退必红 |
| 中 | **门禁自己的 mutation 库** | 每加一条 gate 负控就进 `gate-negative`（或同构的临时副本探针）：删 row、空行为列、doc README 当证据、module specifier 注释、失配 files、`check:runtime` 删段、test 名 `.spec.ts`——这些正是 078–091 的测试 | E（078–091/048/049/079） | 在临时副本逐个 mutate，`verify`/`backlog:verify` 必须 exit≠0；没有 mutation 的 gate 不算 guard |
| 中 | **客户端状态机测试协议** | 新 client 状态组件必须有 refresh（同 id 输入变化）、edit→revert→refresh、reset、抽屉开关/焦点四类测试；复用 `tests/helpers/client-hooks.ts`；允许 delay/out-of-order 的 async 断言 | D（058/060/062/059） | 删掉 `quoteInputKey`/`editedRef` 重置后对应测试必须红 |
| 中 | **路径 containment 统一 realpath/kernel 语义** | `path.resolve` 只做词法预检；实际 containment 用 `realpath.native` 或等价内核语义（含祖先链）；登记 `/`、`..`、symlink、dangling symlink、策略文件数据目录等负例 | F（063–067/084） | 临时建 `link..` symlink 的 guard 测试；root workspace 的允许例；两方向都跑 |
| 中 | **文档/合同声明—实现双向对拍** | 让 `VERIFICATION` 的自动检查计数由脚本生成（或去数字，只指向 `pnpm test` 输出）；合同表、skill 字段、ARCHITECTURE 的 DSH 字段名至少在测试里被读到并对照证据 | G（039–050） | 改一个字段/计数后 `verify` 或专门文档测试应红，不是手动更新 |
| 中 | **评审留痕：独立 reviewer 而非自审** | 67 张卡的“审查：通过”都是 Lead 自审；对 P0/P1 恢复上一批的独立对抗验证者（拿到 diff + repro + guard），提前补破口；普通 P2 可以 `审查：跳过 — 理由` | 全类 | 下次任意 P0/P1 修复必须附独立 reviewer 的 2 个反例；不通过不归档 |
| 低 | **用风险覆盖决定停点，不用缺陷配额** | 第二轮 3 个 P1 补猎子任务零新增 P0/P1；今后每个表面列“已覆盖边界/未覆盖风险”而不是写 20+ 目标；连续两轮无新 P0/P1 就收，不留硬凑的压力 | 流程 | 下次探索开始时先写 surface×weapon 矩阵和停点；结束时按矩阵回填 |

## 未决与边界

- 本轮没有新建 issue 卡；以上 9 条候选都还不是授权或实施，只是待用户择优拍板的预防清单（`产出的卡：—`）。如果有 next round，首验方式应成为第一张 issue 的验收标准。
- 没有做独立 reviewer：67 张的 `审查：通过 — Lead 复核` 是同一执行者自审；覆盖到的只有各自 repro 红绿 + `pnpm check`/`check:full`。这本身是一条流程债（见候选 8）。
- 没有真业务数据、真实企业账号、真实 LLM 服务；真实模型面只重跑了 BUG-025 的本地 mock 请求，真实页面只跑现有探针，这不等于人工视觉/可用性验收。
- 测过的 `check:full` 是 2026-12-20 当前环境的; DSH 升级到 0.3.0-rc.5 后最应重跑候选 1 的真实 Config schema 断言。
- `tests/repro` 是历史红状态资产：约 5 个旧脚本仍按“原始 bug 存在”写断言（046/048/049/056/076），修复后会 exit 1 或报旧预期错误；永久守卫是 `tests/**/*.test.ts`。若再动这一区，先读 `tests/repro/README.md`。
- 旧 Retro 的 24 张卡和本轮 67 张卡的来源标签、数字都是复盘时点；后续新增时不要把它们当永久清单。

## 证据索引

- [fixed_bugs/README](../../fixed_bugs/README.md)（91 张已修的索引）
- [CONTRACT-TEST-MAP](../../../../docs/verification/CONTRACT-TEST-MAP.md) · [VERIFICATION](../../../../docs/verification/VERIFICATION.md)
- [检查器](../../../../checks) · [探针](../../../../probes) · [新测试](../../../../tests) · [tests/repro/README](../../../../tests/repro/README.md)
- 上轮 Retro：[2026-12-18-bug-batch-retro](../../research/bug-batch-retro/2026-12-18-bug-batch-retro.md)
