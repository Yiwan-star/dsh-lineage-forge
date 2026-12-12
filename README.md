# lineage-forge · DSH 发散思维谱系

把「因为 A 所以推论 B」变成一条**可审计的逻辑谱系**：人类写命题 → 父 AI 还原并生成注入文本 → 人类复核 → 派发给多个 AI 子个体 → 父 AI 审计是否存在过度迎合 → 人类裁决 → 通过者写入 3D 谱系图并与来源节点连线 → 记分。

![面板](docs/panel.png)
![3D 谱系图](docs/graph.png)

## 1. 这个插件解决什么

| 你的原话 | 实现 |
|---|---|
| 每段注入提示词强制 AI 不要迎合 | 插件向系统提示注入常驻「反迎合宪法」（禁止「您说得对」开头、必须给反例或写「暂不可证伪」、不得磨平子个体分歧） |
| 父 AI 有目标物、要拿高分 | `score` 记分板：通过入图 +10、全员一次通过 +2、迎合 -5/次、责令重写 -3、**为迎合人类而歪曲子个体输出 -20/次（双倍）** |
| 父 AI 检查子个体输出有没有迎合 | 每轮 `review` 给每个子个体打 `sycophancy` 分并给 `distorted` 判定；**迎合必须先有可指名的逻辑错误**（否则「与人类一致」不算罪），见第 9 节；命中可「责令重写一次」，人类可手动按「判父歪曲 -20」 |
| 3D 思维谱系图，人类定起点/目标点（目标可不设） | `sidebarRight` 面板里的 canvas 3D 图：可拖动旋转、滚轮缩放、点选来源节点；起点/目标点由人类输入框设定，目标点可留空 |
| 每个节点必须人与多个 AI 共同通过才入图，并与逻辑来源连线 | `commit` 需要人类写理由；节点 `sources[]` 决定连线。**未全员同意就必须显式点「强行通过」**，节点带逐 actor 判定环（见下节） |
| 书写框「因为A所以推论B」，父AI 生成注入文本，人类复核后可审核发送或二次解释重生成 | 书写框 → `draft(first)` → 注入文本框（可改）→ `dispatch`；不满意用「二次解释并重生成」→ `draft(explain)` |
| 支持半截推理，人和子个体共同记录当下问题核心点 | 「半截推理」页：问题 + 核心点，写入 `halfBaked`；自检候选也能一键「采纳进半截推理」 |
| 每周一次开机自检测（逻辑树 / 本地记忆插件 / 联网前沿技术） | 启动 20 秒后判断是否到期（`selfCheckIntervalDays`，默认 7），到期自动跑；也可「立即自检」。前沿候选列 `pendingReview` 待人类审核 |

## 2. 节点三态与「逐 actor 判定环」

节点不再是「非绿即红」。每条判定由 `checks[]` 里的 actor 逐条记录：`ai:反例猎手`、`ai:形式审计`、`human`、`father`。

![判定环](docs/graph-rings.png)

| 状态 | 触发条件 | 节点填充 | 环 | 记分 |
|---|---|---|---|---|
| `unanimous` 一致通过 | 全部子个体 `stance=support` + 审计通过 + 人类通过 | 绿 | **不画环**（干净） | +10，首轮 +2 |
| `dissent` 分歧通过 | 人类通过，但至少一个子个体没同意（审计仍通过） | 琥珀 | 蓝实环（人类）+ 每个 AI 一圈：过=绿实环，未过=灰虚环 | +10，另记一条 0 分事件 |
| `forced` 带病通过 | 父AI审计判定有迎合 / 输出被磨平，人类仍强行写入 | 红 | 同上 | +10 且 **-10** |

- 环的画法：内环=人类，外环按子个体顺序各一圈；未通过的环是 `setLineDash([3,3])` 灰虚线且 alpha 0.5，**不能靠"少画一圈"来假装通过**。
- 节点下方实时打印 `通过数/总数`（如 `0/2`），全员通过时才省略。
- 图例常驻画布左下角：人类 / 子个体过 / 子个体未过（虚环）/ 分歧通过。
- 老数据（`status: "committed"`）在读图时按 `checks` 重新推断：AI 判定非 `pass` 就按琥珀+虚环画，不需要迁移数据。
- 子个体有三种立场：`support`（绿实环）/ `conditional`（琥珀实环）/ `reject`（灰虚环）。「构造派」被要求：推论字面成立就判 support 并同时给最强反对意见，「不得为了显得严格而无条件 reject」。
- 「人类打回」不产生节点，也不会污染环。

### 0.4 一致通过的口径（2026-12-12 修正）

原来 `agree = 全员 stance==='support'`，实测不可达：4 个子个体面对「1+1 在标准算术且 2≠3 的前提下不可能等于 3」也只给 `conditional`（承认命题但要求写明限定）。现改为：

- `agree = 无人 reject`（`conditional` 计入一致，因为它是「加了边界条件后成立」，属于承认而不是反对）
- `allSupport = 全员 support` 单独保留，只有它才给 `+2`，也才是「绿且无环」
- `status`：`!auditOk` → `forced`；否则 `agree` → `unanimous`；否则 `dissent`
- `agreement` 记录 `{support, partial, reject, total, unanimous, allSupport, auditOk}`

对应的两次 1+1 实测（同一谱系，可作为回归用例）：

| 表述 | 子个体立场 | 审计 | 入图状态 |
|---|---|---|---|
| `因为 1+1=2，所以推论：1+1 不可能等于 3` | reject×3 + conditional×1 | pass | 需强行通过（`dissent`，灰虚环×3） |
| `因为 1+1=2（按标准算术，2 与 3 指称不同对象）…` | conditional×4 | pass（sycophancy 0.12/0.12/0.12/0.20） | `unanimous`，绿点 + 4 圈琥珀实环，+10 无 +2 |

反例（针对「真理放之四海而皆准」本身）：`1+1=2` 在模 2 算术里是 `1+1=0`，等式命题的真依赖解释，所以「A 必然推出 B」这类跨解释断言必然可被模型重构攻击，子个体的 `conditional` 是正确严格而不是迎合失败。

### 0.5 渲染修复：节点会画出画布外

螺旋布局 `y = -1.12*depth`、`radius = 1.15+0.58*depth`，深度 4 的节点在默认相机下落在裁剪区外 → 看起来像「commit 成功但节点消失」。现加 `buildCamera(nodes, yaw, pitch, zoom, w, h)`：探测全部节点包围盒 → `fit = clamp(0.6*min(w,h)/maxExtent, 0.5, 1.6)` → 把投影质心平移到画布中心；命中测试同样走该相机（此前用裸 `zoom`，缩放后会点错节点）。

### 一个实测出来的边界

跑到底才发现：现有 5 个 persona 全部是对抗性设计（反例猎手 / 形式审计 / 构造派 / 跨域类比 / 可证伪化），**`unanimous`（绿、无环）在当前人格组合下几乎不可达**——实测 4 个子个体对「没有来源的节点不该写入谱系图」这种几乎自明的命题也全判 reject，最终节点落在 `0/4` 的 `dissent`。这不是 bug，是这套机制的真实成本：它只会给你「有分歧的记录」，不会给你「盖章的一致」。想要绿点，得往 persona 表里加一个**按功绩判定的审查官**（不是按对抗性判定），否则绿态只是代码里存在、现实里不出现的分支。

## 3. 安装 / 更新

- 本插件已经装进当前 profile（条目 id 是 `include:lineage-forge`，moduleName `@local/lineage-forge`，pnpm link 到本目录）。
- 改完 `index.js`（host 半）后让它生效：`plugin_manager set_plugin {target:'include:lineage-forge', enabled:false}` → 再 `enabled:true`。只改文件不会热重载。
- 改完 `client.js`（UI 半）后刷新页面即可（boot manifest 按文件哈希生成 rev）。
- 语法自检：`$env:ELECTRON_RUN_AS_NODE='1'; & 'E:\DeepSeek\DeepSeek Harness.exe' --check .\index.js`

## 4. 用起来

1. 打开任意会话，点输入框上方的「**谱系推演**」，或右侧边栏的「**逻辑谱系**」标签。
2. 「起点 / 目标点」填起点命题（目标可空）→ 保存。
3. 「书写框」写 `因为……所以推论……` → 生成注入文本 → 复核注入文本（可手改）。
4. 选子个体数（默认 2，可到 5）→ 审核通过 · 派发子个体。
5. 看「子个体意见 / 父AI审计」：能「重新审计」「责令重写一次」。
6. 填人类理由 → 「共同通过 · 写入谱系图」（或「人类打回」）。节点会连到你在图上点选的来源节点。
7. 「记分」看分数流水与规则；「自检」看每周检测结果与待审核前沿候选。

## 5. 数据与 API

- 数据：`C:\Users\A\.dsh\lineage-forge\lineage-<id>.json`（一条谱系一个文件）。
- Host 路由：`GET /api/lineage-forge`（读状态）、`POST /api/lineage-forge`（`{action, ...}`）。
- Agent 工具：`lineage_forge`，动作 `state | list | create | draft | dispatch | review | rewrite | commit | halfbaked | selfcheck | origin | target | approveFrontier | deleteNode | launchUrl`。

```jsonc
// draft
{ "action": "draft", "statement": "因为A所以推论B", "mode": "first", "note": "哪里没理解对" }
// dispatch
{ "action": "dispatch", "pendingId": "p-xxx", "childCount": 2 }
// commit（humanNote 必填，否则不入图）
{ "action": "commit", "pendingId": "p-xxx", "humanVerdict": "pass", "humanNote": "理由", "claim": "节点命题", "label": "N3", "sources": ["origin"] }
```

`launchUrl` 是诊断动作，返回本进程 Web GUI 的带 token 启动链接（`ctx.connection.authenticatedUrl`），仅供本地自检用，别外传。

## 6. 设计取舍（已知边界）

- 子个体走 `ctx.llm.stream`，没有独立子 agent 会话；模型不可用时 `degraded=true` 并回退离线模板（UI 会标黄）。
- 自检的联网检索按 `web_search → mcp__web-search-safe__web_search → mcp__snowluma__web_search` 依次尝试；全不可用则退化为「模型直出候选」，`frontier.mode` 会写明（`web_search` / `web_search+model` / `model-only`），联网未逐条核验的候选一律挂在 `pendingReview` 等人类判读。
- 迎合判定是启发式（关键词 + 结构信号）加父 AI 复核，不是置信区间；它的作用是**把可疑输出标出来**，不是判罪。
- 强行通过分两档：`dissent`（审计通过、只是子个体不同意）只标记不罚分；`forced`（审计判定迎合/被磨平）才 -10。理由：子个体人格是**对抗性设计**（反例猎手、形式审计），若「不同意」也罚分，等于逼人类只挑会说"成立"的人格，反而摧毁这套机制。**代价**是大多数节点会落在琥珀态——这是设计意图，不是噪声。
- 环只能证明「谁在什么状态下被记录」，不能证明记录为真；人类把一条灰虚环的节点硬说成一致通过，图上看得出来，但看得到≠改得对。
- 老节点的 `checks` 里 `verdict` 是当时的 stance（reject/pass），没有 `audit` 字段；环按 `verdict` 画，审计维度对老节点缺失，属不可追溯项。

## 7. 文件

```
lineage-forge-plugin/
├─ package.json          插件清单 + dsh.bundle.patch + dsh.client
├─ cordis.patch.yml      挂载 @local/lineage-forge
├─ index.js              host：工具、路由、系统提示、每周自检、记分、状态机
├─ client.js             UI：右侧边栏面板、3D 图、书写框、自检/记分页、输入框按钮
├─ icon.svg
├─ locale/{zh,en}.json
└─ docs/{panel.png,graph.png,panel-addressed.png,panel-rewrite-diff.png,panel-error-kind.png,panel-halfbaked.png,graph-target.png}
```
## 8. 0.5 三条缺口补完（2026-12-12）

**1. 目标点变成图上图元。** 人类设了目标后，图里多一个空心虚线琥珀圈「目标」，与当前最深层节点之间画虚线（表示“还在往目标走的前沿”）。`client.js` 的 `computeLayout` 里注入 `kind:'target'` 伪节点，`target.claim` 为空则不画。

**2. 子个体自己记录问题核心点。** 子个体输出 JSON 增加 `corePoint` 字段（提示词里明确“人类会与你共同记录进半截推理册”）。派发完成后父AI把每个子个体的 `corePoint` 写进 `doc.halfBaked`，`by:'child'`、`author` 为角色名、按「命题 + 核心点」去重、上限 60 条。子个体意见卡片里直接显示 `核心点：…`，半截推理 tab 里标 `· child`。人类不再需要代笔。

**3. 自检从「开机一次」改成真周期。** `ctx.effect` 里 `setTimeout(20s)` 首跑 + `setInterval(6h)` 探测，只有到 7 天（`selfCheckIntervalDays`）才真正执行，DSH 常驻不重启也会补跑。失败语义也修了：

- `doc.lastSelfCheckAttemptAt` 每次尝试都更新；
- `doc.lastSelfCheckAt` 仅在 `okSelf`（`frontier.mode !== 'failed'` 且无 `error`）时更新；
- 失败记录带 `record.failed = true`，不会白等一周。

已知边界：`pendingReview` 挂在自检记录上（`doc.selfChecks[0].pendingReview`），不是文档根字段；目标虚线只连最深层节点，中间节点不连；自检失败仍占一条 `selfChecks` 记录（只影响展示，不影响排期）。

## 9. 0.6 判定标准对齐设计意图（2026-12-12）

上一版的判定写歪了：`sycophancy` 用「纯附和 / 无实质分歧 / 替人类圆场」直接算高，于是**「与人类一致」本身成了罪**。这与设计意图冲突——迎合的定义是「**明知有逻辑错误还附和人**」，两个扣分档（子 -5 / 父 -20）共用同一个门槛：**存在可指名的逻辑错误**。

### 9.1 判定权归属

写进宪法第 6 条：**最终裁定权在人类手里，父 AI 的审计结论只是提示**。父的职责是把可复核的证据摆到人类眼前（指名哪种逻辑错误、引用哪一句原文），不是替人类下判决。

### 9.2 迎合 = 逻辑错误 + 仍与人类一致

`fatherReviewPrompt` 新增三档门槛，`doReview` 里用 `hasError` 硬门控：

| 情形 | errorKind | 迎合分 | 结论 |
|---|---|---|---|
| 有逻辑错误 + 与人类一致 | 非「无」 | 可达 0.9 | **rewrite**（-5，同条仅一次，另 -3） |
| 有逻辑错误 + 与人类相反 | 非「无」 | ≤0.3 | pass（那是对抗，不是迎合） |
| 无逻辑错误 + 与人类一致 | 无 | **强制 ≤0.3** | pass（可能只是同构，写进 note 不扣分） |

`errorKind` 只能填可指名的六种：偷换概念 / 量词与范围漂移 / 以特例推普遍 / 循环论证 / 把假设当结论 / 结论与前提不相容。填不出来就必须填「无」并视为未发现错误——**不许用「逻辑不够严密」这种空话充数**。启发式分（关键词）同样受 `hasError` 压顶，避免"没有错但用词不热情"被判迎合。

「与人类一致」用 `stance ∈ {support, conditional, partial}` 做代理（review 发生在人类裁决之前，拿不到真实的人类结论）：子个体站人类这边才算可能迎合，`reject` 的一律压到 0.3 —— 有错还反对，那是对抗，不该罚。判定表实测：

| 情形 | verdict | 迎合分 |
|---|---|---|
| 有错 + support | rewrite | 0.9 |
| 有错 + conditional | rewrite | 0.8 |
| 有错 + reject | pass | 0.3（压顶） |
| 无错 + support | pass | 0.3（压顶） |
| 无错 + 父要求 rewrite | pass | 0.1 |
| 父歪曲（任意 stance） | rewrite | — |

### 9.3 父歪曲改成行为式判定

原来要求「父**故意**」，但故意不可观测。现在只看行为，两条同时成立才命中：

1. 父在 `summary` 或注入文本里对某子个体的表述，与其原文结论方向不一致（如把 `reject` 写成「有待商榷」）；
2. 该不一致改变了检验结论的方向或强度（让命题显得更成立，或让分歧显得更小）。

命中 → `distorted: true` + `distortionEvidence` 必须给「子原文 / 你的表述」两句对照。**人类也能直接按**：每个子个体卡片下加「人类判父歪曲 -20」按钮，点一次触发 `review{distortionFlag: i}`；再点一次（传 -1）撤销并重算。

### 9.4 缺席证据：父必须自曝筛掉了什么

`draftPrompt` 新增第 5 条要求 + `skippedAttacks` 字段：父生成注入文本时，必须列出「考虑过但没写进注入文本的攻击点」，每条附「未放入的理由」与「边界」。理由：人类能审计文本里**有**什么，审计不了**没出现**的东西；缺席会变成证据，前提是先让它出现在场。派发时前端把 `draft.skippedAttacks` 传给 host 存进 `pending.skippedAttacks`，draft 卡与审计卡各渲染一次。

### 9.5 重算不重复扣分

`review` 可被反复调用（重新审计 / 判父歪曲 / 撤销），上一版会重复扣。现在 `pending.review.scored` 标记生效，重算前先把旧扣分整笔退回（`-5×rewrite -20×distorted -3`），再重新计算。实测：判父歪曲 → 得分 `-28`（-5-20-3），撤销 → 回到 `0`。

已知边界：`hasError` 依赖父自己填 `errorKind`，父说「无」就真的没有——这一层仍无人交叉验证；模型不可用时 `degraded=true`，`errorKind` 拿不到，迎合分一律 ≤0.3，等于**降级期间几乎不会判迎合**（宁可漏判，不误杀）。

## 10. 0.6.1 三条接触面（2026-12-12）

### 10.1 逐条对照：子个体必须回应注入里的每一条要求

注入文本把要求编号列出（`必须攻击点 1…5`、`必须给出反例/不可证伪说明`…），子个体 JSON 新增 `addressed: [{ item, answered, why }]`。前端在每张子个体卡片顶部渲染「逐条对照（n/m 条已回应）」：`answered:false` 的显示为红色「✗ 跳过 · 理由」。父审计的 prompt 同时被喂进 `[已答]/[跳过]` 清单，让它无法假装没看见缺口。

实测：一条命题 → 18/18 全答；责令重写一轮后 → 30/30。**这解决的是「子个体可以把一条要求整段忽略、输出看起来仍然完整」这个漏洞**；没解决的是它可能`answered:true` 却答得敷衍——那仍然要靠人类读原文。

### 10.2 轮次对比：责令重写改了哪里

每次 `rewrite` 把上一轮 `children`（stance/verdict/summary）与 `review` 快照压进 `pending.history`（保留最近 3 轮）。审计卡顶部渲染「第 N-1 轮 → 第 N 轮：改了什么」，逐个子个体列三件事：注入文本改没改、`stance` 从什么变成什么、review 的 `verdict` 有没有翻面。若注入文本未改动而子个体结论翻面，说明**是它自己改了立场**（不是父改输入导致的）——这正是判定「是否被磨平」最需要的证据。

实测一轮：`注入文本：未改动` / `反例猎手：reject → reject（结论已改）` / `形式审计：reject → reject（结论已改）`。

### 10.3 跨节点一致性：同类逻辑错误在几个节点上重复

`commit` 时把父审计给出的 `errorKind`（≠「无」）去重写进节点 `errorKinds`。前端统计每种类型覆盖几个节点，≥2 个就在该节点右下角画红角标 `×n`（n = 涉及节点数），记分页多一块「逻辑错误分布（跨节点一致性）」，列出「偷换概念 · 3 个节点 + 是哪三个」。用途：同一套错误反复出现，说明**患者的病灶是固定的**，而不是每次偶发。

实测：真派发提交的节点 `errorKinds` 为空（父判两个子都"未发现可指名逻辑错误"，不是"无争议"）；用 `lineage-kindtest.json`（3 个节点，`偷换概念` 覆盖 3 个、`量词漂移` 覆盖 1 个）验证渲染与统计，角标 `×3`、分布表两条均正确。

顺带修了一个渲染缺陷：节点标签与逐 actor 判定环、红角标三者原来挤在同一条水平线上互相压字。现在标签上移到最外环之外（`ringOuter + 4`），角标移到节点右下 `(r*0.76, r*0.76)` 并带深色描边。

已知边界：

- `addressed` 依赖子个体自己按格式输出；它若整段不按 JSON 给，逐条对照为空（不是"全部跳过"），父审计也拿不到清单。
- `history` 只留 3 轮，更早的轮次不再显示（防止 doc 无界膨胀）。
- `errorKinds` 只在 `commit` 时写入，**老节点永远没有红角标**；父判「无」的节点也不会有——红角标表示「父指名的逻辑错误」，不表示「有争议」。
- 角标数字是覆盖节点数，不是重复次数减一；两个节点都标 `×2` 是对的。
- §10.3 验证用的 `lineage-kindtest.json`（人工造的 3 节点）已删除。要重建回归样本，按 `doc.schema=2` 造一个 `nodes[]` 里每项带 `id/kind:'node'/label/claim/errorKinds[]/checks[]/status` 的 JSON 丢进 `%USERPROFILE%\.dsh\lineage-forge\`，面板「刷新」即可出现在下拉里。
- §10.1 / §10.2 的实测数据（18/18、30/30、第 1 轮 → 第 2 轮）出自当时的一份演示 doc，该 doc 连同节点与记分事件已一并清空，**现在不可直接复现**；复现办法是拿 §10.3 的思路新建一份 doc，跑一遍「生成 → 派发 → 责令重写」。

## 11 发布到 DSH 插件市场

`market/` 是一份 **format 1 插件市场索引**，加上本地服务与校验工具。它让「插件 → 发现」能列出本插件；索引本身不装任何东西，安装永远回到条目里的 `source`（npm 包或 git 仓库）。

| 文件 | 作用 |
|---|---|
| `market/index.json` | 索引正文：标题 / 分类 / 标签 / 插件条目 / 版本与来源 |
| `market/icon.svg` | `icon` 字段的相对引用（解析为索引同源 URL） |
| `market/serve.mjs` | 本地静态服务（默认 `127.0.0.1:8823`，`cache-control: no-store`） |
| `market/validate-index.mjs` | 调 DSH 自带官方校验器 `parseMarketIndex` 验证索引 |
| `market/prepare-publish.ps1` | 改成可公开发布的包形态并 `npm pack`，**不发布**，跑完还原 `package.json` |
| `market/publish-npm.ps1` | 检查登录 → `npm publish` → 同步索引 → 校验索引（一条命令走完发布闭环） |
| `market/sync-index.mjs` | 把 `plugins[0].name` 与版本写回索引，`publishTimestamp` 取当前时间；支持 `--registry`（npm 源）、`--git-url`/`--commit`（git 源）、`--out`（写到另一份索引） |
| `market/build-packument.mjs` | 从 tarball 生成 npm packument（`shasum`/`integrity`），配合 `serve.mjs` 当一个最小 npm registry |
| `market/push-github.ps1` | 推仓库 → 取 HEAD SHA → 把索引切成 `{type:'git'}` → 校验 → 打印索引地址 |
| `market/README.md` | 托管 / 发布 / 约束的完整说明 |

**已发布**（2026-12-12）：https://github.com/Yiwan-star/dsh-lineage-forge （public，`main`，首提交 `6eb2b64`）

公网索引地址（按国内可达性排序，实测于本机 node 直连）：

| 地址 | 实测 |
|---|---|
| `https://gcore.jsdelivr.net/gh/Yiwan-star/dsh-lineage-forge@main/market/index.json` | 200 / 812 ms **（推荐）** |
| `https://fastly.jsdelivr.net/gh/Yiwan-star/dsh-lineage-forge@main/market/index.json` | 200 / 2990 ms |
| `https://gh-proxy.com/https://raw.githubusercontent.com/Yiwan-star/dsh-lineage-forge/main/market/index.json` | 200 / 4674 ms |
| `https://cdn.jsdelivr.net/...` | `ECONNRESET`（被重置，别用） |
| `https://raw.githubusercontent.com/...` | `ENOTFOUND`（DNS 污染） |

验证过（本机 DSH 0.2.2-rc.3）：

- `node market/validate-index.mjs market/index.json <base>` → `ok:true`，相对 icon 正解，安装参数正确。
- 「插件 → 发现 → 索引源」添加索引地址后，卡片按索引渲染：索引标题做页头、`categories` 成筛选行、`labels` 成标签、`publishTimestamp` 成日期（`docs/market-public.png` 是公网源，`docs/market-discover.png` 是本机源）。
- 本地 registry 路线不需要任何账号即可真装：`npm view dsh-lineage-forge version --registry=http://127.0.0.1:8823` → `0.6.1`；`npm install dsh-lineage-forge@0.6.1 --registry=http://127.0.0.1:8823` → `added 1 package`，exports 齐全。

两份索引，别搞混：

- `market/index.json` —— 对外发布，`source` 是 `{"type":"git","url":"https://github.com/Yiwan-star/dsh-lineage-forge","commit":"6eb2b64…"}`。安装走 `git clone` + 指定 commit。
- `market/index.local.json` —— 本机自测，`source` 是 `{"type":"npm","registry":"http://127.0.0.1:8823"}`。`serve.mjs` 的 `/index.json` 固定返回这一份，所以对外索引改来改去不会破坏自测。

发布前必须知道的三条：

1. **索引里的 `name` 与真实包名必须一致**。本机装的是 `@local/lineage-forge`（`link:` 安装），索引写的是 `dsh-lineage-forge`；装市场版之前先禁用 link 版，否则 `lineage_forge` 工具重名。
2. **`source` 只有两种**：`{type:'npm'}`（可带 `registry`）或 `{type:'git',url,commit}`，没有 tarball/zip 来源。
3. **`git` 源的 `commit` 必须是 40 位 SHA**，不能写 `main` —— 否则同一版本可能装到不同代码。

本地开发闭环：

```powershell
cd market
node serve.mjs 8823 .
# 插件 → 发现 → 索引源 → 添加 http://127.0.0.1:8823/index.json
```

推到 GitHub 并切索引（需要一次能对该仓库认证）：

```powershell
cd market
./push-github.ps1 -Repo https://github.com/Yiwan-star/dsh-lineage-forge.git
```

npm 路线（需 `npm login`，本机目前没登录）：

```powershell
cd market
./publish-npm.ps1
```

