# CODING_STANDARDS.md（审查阶段专用判断标尺）

> **加载时机**：本文件**仅在低上下文压力的独立 Review 阶段**由 `Standards` 轴审查代理加载，**不**写入常驻 `AGENTS.md`。凡已由 `checks/rules/*.ts` 或 TypeScript 编译器拦截的机械违规，审查时一律跳过。

## 一、Fowler 12 条坏味道基线（判断启发，非硬违规）

仓库明文标准永远优先于本基线；命中以下条目时标注「疑似 `<Smell>`」并引用具体 diff hunk：

- **Mysterious Name**：名称看不出用途或领域含义 → 改用 `docs/GLOSSARY.md` 正名。
- **Duplicated Code**：相同逻辑形状在多处重复 → 提炼单一 owner（注意：避免为「长得像」而过早跨切片抽象）。
- **Feature Envy**：函数频繁伸手读另一对象数据远多于自身 → 移到它嫉妒的数据所属模块。
- **Data Clumps**：同一组字段/参数反复结伴出现 → 聚为具名领域类型。
- **Primitive Obsession**：用裸字符串/数字承载独立领域概念 → 改用 branded 类型或判别联合（如 `Cents`、`Bps`、`EvidenceLocator`）。
- **Repeated Switches**：针对同一类型的 `switch`/`if` 级联重复出现 → 改单一映射表或分派。
- **Shotgun Surgery**：一个逻辑改动被迫东改西改大量分散文件 → 收编进同一深模块。
- **Divergent Change**：一个文件因多个无关原因被反复修改 → 按变化原因拆入深模块 `lib/`（甜点 200–600 行）。
- **Speculative Generality**：为当前需求未要求的假想场景提前加抽象/参数/单 adapter Port → 删并内联。
- **Message Chains**：调用方被迫写长串 `a.b().c().d()` → 在首对象后隐藏游走。
- **Middle Man**：模块大部分只做原样转交 → 通过 Deletion Test 后删或内联。
- **Refused Bequest**：子类忽略或覆写大部分继承内容 → 放弃继承改用组合。

## 二、本仓 8 条专属判断标准

1. **Two-Edit Ruler（抗重构测试）**：测试必须断言公开 Seam 的外部可观察契约，不得把局部正则、源码文本、行号或私有函数名钉进测试；重命名内部实现而行为不变时，测试须全绿。
2. **单一事实源 & Deletion Test（拒绝兼容叠层）**：修结构缺陷时删除旧根因（如无归属全局单槽 `focusAnchorId`），严禁保留旧洞再叠新表充当「L1 修复」。
3. **禁止双标志优先级协议**：跨层规则/阈值覆盖须经统一值对象解析（如 `EffectivePolicy`），不得靠调用方手传 `respectInput*` + `explicit*Keys` 布尔/集合对维持正确性。
4. **结构化载荷，禁止客户端中文正则反译引擎**：新增/修改引擎报错、原因或定位信息须返回结构化 `{ code, params }`，由 `src/client/locales.ts` 渲染；禁止在非 locale 客户端文件新增中文正则反译。
5. **Fail-Closed Oracle 与变异证咬合**：任何新增/修改的测试 oracle、E2E 断言或探针必须经「故意弄坏目标一次 → 亲眼看红 → 恢复变绿」确认咬合；严禁空样本 pass、恒真等待或 `undefined` 兜底洗绿。
6. **Replace, Don't Layer**：严禁新建 `bugfix`/`hunt`/`wave`/`phase`/`hardening` 命名的层叠测试文件；深模块合并后，用公开 Seam 新测试替换（删除）被覆盖的旧浅层单测。
7. **注释卫生与 6 项跨模块接缝自检**：注释只解释反直觉不变量、边界原因与真实 `BUG-NNN` 外键（禁流水账/死代码）；审查大改时重点扫描：① `DATA_EMPTY`/异常态与 `workspaceBinding` 对称性、② `数据源映射.json`/`.xlsx`/L1 在各消费者口径一致、③ 优先级覆盖链、④ 跨 `asOf` `ledgerSignature` 覆盖、⑤ 同名实体/多期回款 `.find()` 与 React `key`、⑥ 所有 `aria-modal` 叠层 LIFO `Escape` 与焦点陷阱。
8. **边界相等点先要红**：阈值/区间/排序边界要有「相等点 + 两侧」断言；声称已覆盖的边界须以比较符翻转实测证明对应测试会红（`pnpm test:teeth` 或等价红证），全绿不等于会红。

## 三、Fresh-Context 双轴隔离审查协议（`Spec ∥ Standards`）

改动收口前，在全新上下文并行派生两个互不污染的只读审查子代理，分栏呈报、**严禁跨轴合并或选「全场最重」**：

- **`## Standards` 轴**：读取本文件 + diff，报告 (a) 违反仓库规范处（引条款）、(b) 疑似 Fowler 12 坏味道（引 hunk），跳过机械门禁已检项，限 400 词内。
- **`## Spec` 轴**：读取来源 Issue 卡/验收标准 + diff，逐条引原文报告 (a) 遗漏或部分实现、(b) scope creep、(c) 行为不符，限 400 词内。
- 审查发现视为待核验假设而非终审；核实所有实证 P0/P1（及低成本真实 P2）并先红后绿修复后收口。

## 四、Engine-in-Container 映射（零平行文档系统）

- 领域词表 → `docs/GLOSSARY.md`（**禁**在仓库根建 `GLOSSARY.md`，会被 `repo-layout.ts` 拒绝）
- 持久决定 / 负知识 → `notes/implemented/` 与 `notes/rejected/`（**禁**建 `docs/adr/`）
- 需求 / 缺陷 / 调研 → `_backlog/{issues,bugs,research}/`

## 五、已内化的本仓高危经验（Review 必查陷阱）

- **进程内运行器的模块缓存 / ESM 污染**：携带模块级单例缓存（如 `blueprint-loader.ts` 的 `cachedLayer0`）或动态 ESM `import()` 的门禁变异用例，在进程内复用运行器时会静默污染后续变异；凡依赖全新模块图的变异必须在子进程中隔离执行。
- **Skill 中的「粉红大象」禁用词**：在 skill 规则括号内点名禁止工具名会反而诱导模型调用并触发技能卫生门禁；一律写正向工具路由。
- **无类型 CDP `evaluate` 包装回漏 `any`**：浏览器探针严禁自写 `Promise<any>` 包装或复制 WebSocket 队列；一律复用 `probes/shared/cdp-driver.ts` 的强类型 `evaluate<T>()` 与 `CdpCommandQueue` 显式超时。
- **反脆弱映射校验**：映射文档（如 `E2E-ASSET-MAP.md`）只断言结构覆盖与活链接，禁止把精确 `\n` 行数锁进测试制造无意义维护噪音。
- **深模块与浏览器安全传递**：拆分深模块后，`module-boundaries.ts` Rule 4 必须从每个浏览器安全入口（`client/index.ts`、`policy/index.ts`、`workflow/{contract,index}.ts`、`ledger/contract.ts`、`i18n-codes.ts`、`session-store/index.ts`、`deal-clause-text.ts`）做传递检查；`type-only` 环同样违规，共享纯契约必须沉入无反向依赖叶模块；模型可见文件迁出 `src/tools/` 时必须同步更新 `BEHAVIOR_EVAL_TRIGGER_PATHS`。
- **有状态 `/g` 正则、`redirect: 'error'` 与单源脱敏**：模块级 `RegExp` 带 `g` 标志调用 `.test()` 会因 `lastIndex` 隔次 fail-open（如 `hasResidualSecret` 必须去 `g`）；校验过目标 URL 的 `fetch()` 若不设 `redirect: 'error'`，跨域重定向可绕过 SSRF 校验并携带 `x-api-key`；落盘前须先 `lstatSync` 查大小与软链，再读缓冲并验魔数。
- **结构化 i18n 与会话单源 Store**：改用 `{ code, params }` 后必须跑「篡改中文文案 → 断言 EN 渲染零 CJK」变异证（可揪出 `home.ts` 投影白名单丢字段与 `canonicalField` 掩盖 `tableFieldCodeFromHeader`）；跨会话共享 Store 写入按 `sessionId` 隔离时，读取端必须对称调 `*ForSession(sessionId)`，证据缓存键必须同时含 `(snapshotVersion, evidenceId, scope)`。
- **只读子集过滤必须 fail-closed，隔离不因提速回退**：`checks/verify.ts --only=<VerifyRuleId,...>` 只接受闭集规则名，未知或空值退出非 0，不得静默回退全量；`gate-negative` 的 mustSpawn 仍各起新子进程，只是收窄规则集合。速度结论必须同机同命令 before/after；不同负载的数字不能混着当结论。
