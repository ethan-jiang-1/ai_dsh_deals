# CODING_STANDARDS.md（审查阶段专用判断标尺）

> 仅在独立 Review 阶段由 `Standards` 轴审查代理加载；不写入常驻 `AGENTS.md`。已由 `checks/rules/*` 或 TypeScript 拦截的机械违规，审查时跳过。

## 一、Fowler 12 条坏味道（启发，非硬违规）

- **Mysterious Name**：名称看不出用途/领域含义 → 按 `docs/GLOSSARY.md` 正名。
- **Duplicated Code**：同一逻辑形状重复 → 提炼单一 owner（避免为「长得像」过早跨切片抽象）。
- **Feature Envy**：函数频繁读另一对象数据 → 移到它嫉妒的模块。
- **Data Clumps**：同一组字段反复结伴 → 聚为具名领域类型。
- **Primitive Obsession**：裸字符串/数字承载独立概念 → branded 类型/判别联合（`Cents`、`Bps`、`EvidenceLocator`）。
- **Repeated Switches**：同一类型的 `switch`/`if` 级联重复 → 单一映射表/分派。
- **Shotgun Surgery**：一个逻辑改动被迫改大量分散文件 → 收编进同一深模块。
- **Divergent Change**：一文件因多个无关原因反复改 → 按变化原因拆入 `lib/`（甜点 200–600 行）。
- **Speculative Generality**：为假想场景提前抽象/加 Port → 删并内联。
- **Message Chains**：调用方写 `a.b().c().d()` → 首对象后隐藏游走。
- **Middle Man**：模块只原样转交 → Deletion Test 后删/内联。
- **Refused Bequest**：子类忽略/覆写大部分继承 → 组合替代继承。

## 二、本仓 8 条专属判断标准

1. **Two-Edit Ruler**：测试只断言公开 Seam 的外部可观察契约，不钉局部正则、源码文本、行号或私有函数名；重命名内部实现、行为不变时测试仍绿。
2. **单一事实源 & Deletion Test**：修结构缺陷时删除旧根因，不保留旧洞再叠新表冒充 L1。
3. **禁止双标志优先级协议**：跨层阈值/规则覆盖走统一值对象（如 `EffectivePolicy`），不靠 `respectInput*`/`explicit*Keys` 布尔对维持正确性。
4. **结构化载荷**：引擎原因/定位用 `{ code, params }` 由 `locales.ts` 渲染；禁在非 locale 客户端新增中文正则反译。
5. **Fail-Closed Oracle 与变异证咬合**：新增/改 oracle、E2E 断言或探针，须「故意弄坏→看红→恢复绿」；禁空样本 pass、恒真等待、`undefined` 兜底。
6. **Replace, Don't Layer**：禁建 `bugfix`/`hunt`/`wave`/`phase`/`hardening` 层叠测试文件；深模块合并后用公开 Seam 新测试替换旧浅测。
7. **注释卫生与 6 项接缝自检**：注释只解释反直觉不变量/边界原因/真实 `BUG-NNN`；扫 `DATA_EMPTY`/异常态与 `workspaceBinding`、`数据源映射.json`/`.xlsx`/L1 口径、优先级覆盖链、跨 `asOf` `ledgerSignature`、同名实体/多期回款 `.find()`/React key、`aria-modal` LIFO `Escape`/焦点。
8. **边界相等点先要红**：阈值/区间/排序边界要有「相等点+两侧」断言；比较符翻转须实测会红（`pnpm test:teeth` 或等价）；全绿≠会红。

## 三、Fresh-Context 双轴隔离审查（`Spec ∥ Standards`）

收口前在全新上下文并行派生两个互不污染的只读审查子代理，分栏呈报，**严禁跨轴合并或选「全场最重」**：

- **`## Standards` 轴**：读本文件 + diff，报告 (a) 违反仓库规范（引条款）、(b) 疑似 Fowler 12（引 hunk）；跳过机械门禁项；≤400 词。
- **`## Spec` 轴**：读来源 issue/验收标准 + diff，逐条引原文报告遗漏/部分实现、scope creep、行为不符；≤400 词。
- 审查发现是待核验假设；核实并修完实证 P0/P1（及低成本真实 P2）后收口。

## 四、Engine-in-Container 映射

领域词表 → `docs/GLOSSARY.md`（禁根 `GLOSSARY.md`）；持久决定/负知识 → `notes/implemented/`、`notes/rejected/`（禁 `docs/adr/`）；需求/缺陷/调研 → `_backlog/{issues,bugs,research}/`。

## 五、已内化的高危险经验（Review 必查）

- **进程内运行器模块缓存/ESM 污染**：带模块级单例缓存或动态 ESM `import()` 的变异用例，在进程内复用时会污染后续；依赖全新模块图的变异必须在子进程隔离。
- **Skill 的「粉红大象」禁用词**：括号内点名禁止工具会诱导模型调用；写正向工具路由。
- **无类型 CDP `evaluate` 回漏 any**：复用 `probes/shared/cdp-driver.ts` 的 `evaluate<T>()` 与 `CdpCommandQueue` 超时，不自写 `Promise<any>`。
- **反脆弱映射校验**：映射文档只断言结构覆盖与活链接，不锁精确 `\n` 行数。
- **深模块与浏览器安全传递**：`module-boundaries.ts` Rule 4 从每个浏览器安全入口做传递检查；type-only 环同违规；共享纯契约沉入无反向依赖叶模块；模型可见文件迁出 `src/tools/` 时同步 `BEHAVIOR_EVAL_TRIGGER_PATHS`。
- **有状态 `/g` 正则、`redirect: 'error'`、单源脱敏**：模块级 `/g` 的 `.test()` 会隔次 fail-open（如 `hasResidualSecret` 必须去 `g`）；校验过 URL 的 `fetch()` 必须 `redirect: 'error'`；先 `lstatSync` 查大小/软链，再读并验魔数。
- **结构化 i18n 与会话单源 Store**：`{ code, params }` 后跑「篡改中文→EN 零 CJK」变异证；跨会话 Store 写入按 `sessionId` 隔离，读取端对称调 `*ForSession(sessionId)`，证据缓存键含 `(snapshotVersion, evidenceId, scope)`。
- **只读子集 fail-closed**：`checks/verify.ts --only=<id,...>` 只收闭集规则名，未知/空退出非 0；`gate-negative` mustSpawn 仍各自起子进程；速度结论须同机同命令 before/after。

## 六、Round 4 沉淀的 5 条审查判断准则

1. **反指标刷榜（域级唯一导出与真删除）**：重构拆文件后必看**域级唯一导出数**与调用方迁移是否删掉旧门面/重复 re-export；禁靠分片凑单文件数字达标却留影子转发层。
2. **工具 Schema 与 constrained-decoding 完整性**：模型调用的工具 schema 须保留标量类型、单位/范围、枚举与 `additionalProperties: false` fail-loud；禁压成无类型 `{ type: 'object' }`、用 `{…}` 截断嵌套结构或靠 `relaxSchemaAdditionalProperties` 静默吞拼错字段；`stress`/旁路动作必须走同一套运行态校验。
3. **评测判分 FP/FN 与真引擎正例核验**：自动 Tier 1 判分只验机械可证伪不变量（工具调用/参数忠实度、归一化引擎真值/verdict/条款、禁写工具）；禁靠脆弱中文散文正则代真值；黄金正例须核对真实引擎输出防止事实颠倒；合成 `--self-check` 必须显式标 `NOT live model evidence`。
4. **单源非条件 Hook 与完整 Cache Key**：严禁在分支/条件内切换 Hook 序列（`no-conditional-hook-call`）；客户端异步加载收口单一 Hook，`useRef` 持稳定回调，缓存键必含全部影响结果的维度（`snapshotVersion`、`evidenceId`、`scope`、`asOf`、`quarter`），并正确处理 abort/unmount 与切换 ID 时的错误复位。
5. **禁纯仪式 / 空转记账微卡**：单张有代码变更的新卡（`opened >= 2026-12-29`）不得填写 `审查：跳过`；合并同波次同类修复与文档回写，避免为几行改动重复刷爆元文件或制造纯散文记账提交。
