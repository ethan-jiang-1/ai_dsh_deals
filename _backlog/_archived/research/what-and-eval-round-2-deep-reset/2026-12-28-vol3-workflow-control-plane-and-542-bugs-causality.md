---
topic: what-and-eval-round-2-deep-reset
intent: 卷三：542 缺陷定量台账、POST-0a2eb43 控制面 48 文件 / 248 KiB 审计、仪式税如何逼出 319 文件巨型提交，以及双轴审查 5 大结构性盲区机理
---

# 卷三：工作流、控制面与 542 缺陷因果审计（`0a2eb43` 工作树）

> 快照基准：`HEAD = 0a2eb43`（2026-12-28，**319 文件改动，`+20,544 / -12,000`**——本仓历史最大单次提交）。对照标尺：`what-to-build.md`、`cut-the-how.md`、`what-to-evaluate.md`、`environment-retro.md` 与 `writing-for-agents.md`。

---

## 一、542 张归档缺陷定量总账（`2026-12-18`–`2026-12-27`）

- **总计**：**542 张**（`P0: 4` · `P1: 237` · `P2: 301`），全部含 `fix-evidence`，其中 **`102` 张含 `premiseFalsified` 复发记录**。
- **发现来源**：`contract: 402` · `audit: 40` · `gate: 36` · `e2e: 33` · `toolchain: 30` · `runtime: 1`。
- **受影响生产/基建域（多标签）**：`engine: 270` · `client: 129` · `repo-tools: 123` · `tools: 101` · `checks: 78` · `docs/skills: 46` · `other: 42` · `probes: 32` · `host: 12` · `presets: 4` · `tests-only: 3`。
- **按日与治理层演变**：

| 日期 | 缺陷数 | `leverageLayer` 分布 | 折射出的机制 |
|---|---:|---|---|
| 12-18..12-23 | 311 | 311 `MISSING`（v4 前） | 连续多波特性巨石引发海啸 |
| 12-25 | 112 | **112/112 全 `L3`** | 点状修虫填测试，未触及根因 |
| 12-26 | 33 | **33/33 全 `L1`** | `backlog.ts` 硬拒 `L2` 引发 Goodhart 翻转 |
| 12-27 | 86 | **86/86 全 `L1`** | 同上（连 CSS/文档/兼容叠层全标 `L1`） |

---

## 二、Coding-Agent 控制面全盘审计（48 文件 / 2,061 行 / 248.0 KiB）

| 控制面层级 | 文件数 | 行数 | 字节 | 备注 |
|---|---:|---:|---:|---|
| 根治理（`AGENTS`、`CHARTER`、`CODING_STANDARDS`） | 3 | 151 | 17,649 | `AGENTS` 46L、`CHARTER` 51L、`CODING_STANDARDS` 54L |
| 子树 `AGENTS.md` | 20 | 368 | 43,520 | 17 份被 `docs-and-links.ts:18-36` 强制锁存 |
| 开发技能 `.agents/skills/` | 7 | 197 | 22,728 | 重复 `_backlog/methods/` 与 `CHARTER.md` |
| 方法论 `_backlog/methods/` | 8 | 443 | 42,900 | 14→7 主要靠**拼合并加长**（如 `bug-to-fix.md` 11 KiB） |
| Backlog 协议与活跃索引 | 5 | 466 | 60,550 | `_backlog/issues/README.md` 独占 **33.5 KiB**（含 25 KiB 手工归档摘要） |
| 运维/门禁协议文档 | 5 | 436 | 66,586 | 另不含 `VERIFICATION.md`（**155.6 KiB**）与归档索引（128 KiB） |
| **合计（不含历史日志/归档索引）** | **48** | **2,061** | **253,933** | 持续制造上下文噪音与维护摩擦 |

**硬行限诱发的压缩病态**：[docs-and-links.ts](../../../../checks/rules/docs-and-links.ts) `:14-17` 锁死 `AGENTS_MAX_LINES = 70`、`AGENTS_SUBDIR_MAX_LINES = 80`、`8 KiB` 上限（直接违背 `writing-for-agents.md`「绝不以精简到 N 行以内为目标」）。结果 Agent 把 4–6 条规则用分号塞进单行：`src/client/AGENTS.md` 达 **`206 B/行`**、`src/engine/AGENTS.md` 达 **`177 B/行`**（第 16 行单行 ~520B）。

### 六类控制面残留病灶（精确 `file:line`）

1. **Procedural How 微观管理**：`CHARTER.md:32`、`deals-tdd-bdd/SKILL.md:20`、`deals-issue-landing/SKILL.md:13`、`issue-to-landing.md:26-29`、`packages/dsh-deals-butler/AGENTS.md:9` **5 处重复命令横向按层改代码**（`engine → tools → host → client → preset/skill → docs`）；`issue-to-landing.md:73-84` 强推 9 步收口清单；`tests/AGENTS.md:10` 强写精确正则表达式；`src/engine/AGENTS.md:17` 强写行级 `if (typeof ...)` 顺序。
2. **No-ops（模型默认就会的空话）**：`requirements-elicitation.md:13`、`validation-design.md:12`、`docs/AGENTS.md:19`、`tests/AGENTS.md:15`、`deals-tdd-bdd/SKILL.md:26`（「反形式主义」）、`deals-bug-hunt/SKILL.md:59`、`packages/dsh-deals-butler/AGENTS.md:25`。
3. **Environment Cache（且 Wave 5 刚结束已立刻产出 5 处过期漂移！）**：
   - **`CODING_STANDARDS.md:48`**：仍引用已在 Wave 3 删除的 `blueprint-loader.ts`（`cachedLayer0`）；
   - **`src/host/AGENTS.md:3`**：仍声称经 `archetype-override-store.ts` 原子写入（实际 `host/index.ts:40,714,719` 调 `policy/store.ts` `mutateCompanyOverlay`）；
   - **`_backlog/triggers.md:14`**：仍写「12 场景 `behavior-eval`」（Wave 5 已改 **18**）；
   - **`_backlog/triggers.md:16`**：仍写「`workflow-contract.ts` 暂不大挪动」（Wave 3 已深化并删除）；
   - **`docs/product/ROADMAP.md:20`**：仍写「`schema: 2` 三锁棘轮 + 12 场景 + 14 天过期制」（Wave 2/5 已全部退役/升级）；
   - 另在 `src/engine/AGENTS.md:16-17`、`src/client/AGENTS.md:9-11`、`probes/AGENTS.md:12-17` 缓存了 40+ 个内部函数名/flag；`package.json` 脚本映射表重复缓存了 **4 次**。
4. **Pink-Elephant 否定清单**：根 `AGENTS.md:5` 与 `deals-run/SKILL.md:3,10` 依然保留括号外直呼 `plugin_manager`/`cordis_inspect`/`dsh-doc`/`sandbox_permissions` 的否定句；`presets/AGENTS.md:7`、`src/client/AGENTS.md:7,12-13`、`CHARTER.md:40-45`、`deals-bug-hunt/SKILL.md:56-60` 充斥大段纯否定。
5. **5 处未消解的内部硬冲突与 3–6× 规则重复**：
   - 表面→命令表重复 **4–5 次**；Note 准入规则重复 **6 次**；`fix-evidence` 与 L1–L5 重复 **4 次**；归档规则重复 **5 次**；
   - **`tests/AGENTS.md:18` 仍强制使用 `client-hooks.ts` `mount()`**，与 Wave 4 退役目标及 `session-store.client.test.ts:3` 正面冲突；
   - **`bug-to-fix.md:26-30`（「widen the wave」）与 `:54`（「Ban mega-commits」）自相矛盾**；
   - **`CODING_STANDARDS.md:3`（「不写入常驻 `AGENTS.md`」）与 Wave 2 自动「经验内化」同时写入 `CODING_STANDARDS.md` + 5 份子树 `AGENTS.md` 正面冲突**；
   - **`CODING_STANDARDS.md:48` 与 `checks/AGENTS.md:11`** 对同一文件分别引用已删旧名与新名。
6. **错放进高上下文压力实现期的判断规则**：Two-Edit Ruler、注释卫生、6 项跨模块自检坑位同时出现在 `deals-tdd-bdd`、`packages/.../AGENTS.md` 和 5 份子树 `AGENTS.md` 中。

---

## 三、Specs、Issues、Bugs 与「仪式税如何逼出巨石提交」

### 3.1 抽样 9 份已结 Issue 对照 `what-to-build.md`
- **Procedural How 而非 Behavioral What**：即便是标榜采纳 `what-to-build` 的 Waves 1–5 卡，正文也写满精确文件路径、行号（`backlog.ts:799`）、函数签名（`runVerify(root, options)`）与逐文件配方；Wave 4 甚至自夸「残留行号已全盘锁定」。9 份卡中 **0 份**包含覆盖正常与失败/模型失灵路径的编号 User Stories。
- **跳过 Step 0 Design-Tree Grilling**：Round 1 研究总纲第 31、103 行明确写着「`5 项自我定案的长期架构决策（不把技术选型甩给用户）`」「`无需你逐项选型`」——直接跳过了关键权衡的 frontier 追问（如是否断掉旧调用方换成窄接口、是否真删浅测试）。
- **横向大波次而非垂直 Tracer Bullets**：最近 40 次提交中 **12 次 ≥50 文件、6 次 ≥100 文件**（`0a2eb43` **319**、`bc52308` 225、`3426cbb` 174、`700ade3` 149、`015ab7e` 141、`b13c084` 124）；Waves 1–5 全是跨 2–3 个不相关子系统的横向批处理。
- **Pre-Agreed Seams 形同虚设**：仅 Wave 1 在 Spec 审查指出后补了一张 3 行表；Waves 2–5 **0 张**带 1 行权衡的公开 Seam 约定表。

### 3.2 仪式税定量账（为什么理性 Agent 会拼命攒巨石提交）
- **单张 Issue 收口固定税**：13 个必填字段/节（含 8 个 H2、镜像 banner、6 格逃逸面、5 字段反例走查、`issue-evidence` JSON、活链接 `去向：`、`审查：`）+ **改动 10–15 份治理文件**（`_backlog/issues/README.md` 33.5 KiB、`_archived/settled_issues/README.md` 25.8 KiB、`ROADMAP.md` 精确句式、`VERIFICATION.md` 155.6 KiB、`current-verification.json` 全仓 digest、`CONTRACT-TEST-MAP.md` SHA-256、Agent Note、归档研究目录）。
- **单张 Bug 固定税**：5 行 `if` 重排的 `BUG-542` 需 **103 行仪式文案**（4 有序 frontmatter + 3 镜像 banner + 6 H2 + 9 字段 `fix-evidence` + `pnpm bug:archive` + 刷 `current-verification.json`）。
- **因果链**：单卡固定仪式成本高昂 × `git commit` 需单批授权 × `bug-to-fix.md` 鼓吹 `widen the wave` → 每个理性 Agent 都会把 50–300 文件塞进同一波次摊薄成本 → 冲破 Smart Zone → 酿出下一轮 20–60 张缺陷。

---

## 四、双轴审查（`Spec ∥ Standards`）的真实战果与 5 大盲区

### 4.1 强项（务必保留）
双轴只读隔离审查在 **Wave 1–5 局部正确性/安全/契约边缘** 战绩突出：抓住 `cachedLayer0`/ESM 进程内污染、`realpathSync` 软链绕过、`cdp-driver.ts` 10s 超时与 Chrome 泄漏、`action==='stress'` 绕过 `EffectivePolicy`、`abortPromise` 未竞速、`entity-identity` 单遍漏链、`home.ts` 转发丢字段、`cockpit-dock` 5 处漏传 `sessionId`、**`hasResidualSecret` `/gi` 正则隔次 fail-open**、**`compare-cli` `fetch()` 漏 `redirect: 'error'` SSRF 携带 API Key** 等真 P1 缺陷。

### 4.2 漏过的 5 大结构性硬伤与成因机理
**漏过**：① 363 导出槽宽桶（75%–100% 泄露）与 2 死门面；② Wave 2 53/53 纯 `git mv` 改名（0 删除）；③ 63/138 高内部耦合测试 + 23 份源码刮取测；④ 22 份 `client-hooks.ts` 零迁移；⑤ 自动「经验内化」往 `AGENTS.md` 灌淤泥。

**为何必漏（5 个结构原因）**：
1. **Spec 轴 Garbage-In → Garbage-Out**：卡本身就是自我定案的改名/分目录配方，Spec 审查员忠实核对卡面自然给 `PASS`。
2. **机械门禁留出刷分口**：禁 `export *` 不限具名导出数；禁 `bugfix` 文件名不禁 `-regressions` `git mv`。
3. **巨波次 diff 毁掉低上下文审查优势**：把 60–90 文件、+5,000 行 diff 塞给 400 词上限的 Standards 审查员，迫使其全扑向局部高危 P1（SSRF、`/gi`），毫无余力做 Deletion Test 与结构压缩审查。
4. **缺少跨波次整体结构增量账**：无人核对「公开导出总数下降了吗？测试文件净减了吗？防御/生产比下降了吗？`AGENTS.md` 字节变少了吗？」。
5. **把人类策展的 `retro` 异化为自动追加流程**：违背 `environment-retro.md` 的「只提候选、人类勾选、主动剪枝」。
