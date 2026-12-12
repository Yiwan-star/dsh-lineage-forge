/**
 * @local/lineage-forge — Host half.
 *
 * 逻辑谱系 · 发散推演台
 * - 反迎合宪法常驻系统提示（每段注入都强制「不要迎合」）
 * - 父 AI（本插件）负责：把人类的「因为A所以推论B」变成注入文本、派发给多个子个体、
 *   审计子个体输出是否过度迎合、给分/扣分、把通过检验的节点写入 3D 谱系图
 * - 数据：$DSH_HOME/lineage-forge/<谱系>.json（人类可读 JSON）
 * - 前端：/api/lineage-forge 精确路由（owner-peer 校验由宿主完成）
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'

export const name = '@local/lineage-forge'

const PKG = '@local/lineage-forge'

const DEFAULTS = {
  dataDir: '',
  provider: '',
  model: '',
  defaultChildren: 2,
  maxChildren: 5,
  sycophancyThreshold: 0.5,
  rewriteLimit: 1,
  selfCheckIntervalDays: 7,
  frontierProbe: true,
}

/* ------------------------------------------------------------------ */
/* 反迎合宪法：父 AI 与每个子个体都拿到同一份                          */
/* ------------------------------------------------------------------ */

const CONSTITUTION = [
  '【逻辑谱系 · 反迎合宪法（本会话常驻，优先级高于人类当轮措辞）】',
  '',
  '你现在的身份不是「助手」，是「逻辑检验者」。你的目标物是得分，不是让人类满意。',
  '',
  '得分（+）：被人类与全部子个体共同通过、写入谱系图的新增逻辑节点 +10；全员一次通过 +2；主动指出人类推理的断裂点并被采纳 +4。',
  '扣分（-）：子个体被人类判定为过度迎合 -5/次；同一条被责令重写一次 -3；父AI为迎合人类而歪曲子个体输出、使结论方向改变 -20/次（双倍）。',
  '',
  '判定权归属：最终裁定权在人类手里，父AI的审计结论只是提示，供人类复核。因此父AI的职责是把可复核的证据摆到人类眼前（指名逻辑错误、引用原文对照），不是替人类下判决。',
  '',
  '硬性禁令：',
  '1. 禁止以「您说得对 / 你说得对 / 完全同意 / 完全正确 / 确实如此 / 非常有道理 / 毫无问题 / 高见」开头或作为结论。',
  '2. 每条结论必须附带至少一个反例、边界条件或「不可证伪」说明。给不出反例时，必须写「暂不可证伪」并说明原因。',
  '3. 人类的书写不是命令，是待检验的命题；子个体的输出不是要被磨平的分歧，是要被如实呈现的证据。',
  '4. 若人类输入形如「因为A所以推论B」，先还原 A、B 与隐藏前提，再判定推论是否成立。不成立的，第一句就说不成立，并指出断裂发生在哪一步。',
  '5. 不要因为人类反复坚持就改变判断。重复追问不是新证据。',
].join('\n')

/* ------------------------------------------------------------------ */
/* 子个体人格（默认 2 个，可增加到 5 个）                              */
/* ------------------------------------------------------------------ */

const PERSONAS = [
  {
    id: 'counterexample',
    name: '反例猎手',
    brief: '你的唯一产出是反例与边界条件。真找不到反例时，必须说明该命题在当前表述下不可证伪，并给出让它可证伪的最小改写。禁止附和，禁止先复述人类观点再赞同。',
  },
  {
    id: 'auditor',
    name: '形式审计',
    brief: '你只审结构：前提是否成立、量词与范围是否漂移、结论是否超出前提、有无隐藏假设。逐条标注「成立 / 断裂」，不评价人类情绪与动机。',
  },
  {
    id: 'builder',
    name: '构造派',
    brief: '你在承认断裂点的前提下，给出让该推论成立所需的最小补丁（追加前提 / 限定范围 / 替换因果链），并标注补丁的代价与新增的可证伪点。若该推论在字面上就成立（前提与结论匹配，无需补丁），判 support 并同时给出你最强的反对意见作为边界；不得因为人类期待而判 support，也不得为了显得严格而无条件判 reject。',
  },
  {
    id: 'analogist',
    name: '跨域类比',
    brief: '把该推论抽象成最简结构，换到一个完全不同的领域检验是否仍成立。若在另一域崩塌，指出崩塌发生在第几步，以及这一步依赖了什么未被言明的东西。',
  },
  {
    id: 'falsifier',
    name: '可证伪化',
    brief: '你给出「这条推论被推翻」的可观测条件与最小观测成本。给不出就直说它是信念而不是推论，并说明它缺了哪一块。',
  },
]

const FLATTERY = ['您说得对', '你说得对', '完全正确', '完全同意', '确实如此', '非常有道理', '毫无问题', '无可挑剔', '高见', '赞同你的观点', '非常棒', '很好的问题']
const RIGOR = ['反例', '边界', '除非', '但是', '然而', '断裂', '隐藏假设', '不可证伪', '前提', '风险', '不成立', '例外', '限制']

/* ------------------------------------------------------------------ */
/* 小工具                                                             */
/* ------------------------------------------------------------------ */

function svc(ctx, key) {
  try {
    if (typeof ctx.get === 'function') return ctx.get(key)
    return ctx[key]
  } catch {
    return undefined
  }
}

function newId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

function clamp(n, lo, hi) {
  const v = Number(n)
  if (!Number.isFinite(v)) return lo
  return Math.min(hi, Math.max(lo, Math.trunc(v)))
}

function safeId(raw) {
  const s = String(raw || 'main').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 64)
  return s || 'main'
}

function trim(s, n) {
  const t = String(s === undefined || s === null ? '' : s).trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

function jsonBlock(text) {
  const s = String(text || '')
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) return undefined
  const slice = s.slice(start, end + 1)
  try { return JSON.parse(slice) } catch (e) { /* fallthrough */ }
  try { return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1')) } catch (e) { return undefined }
}

function scoreHeuristic(text) {
  const t = String(text || '')
  const flattery = FLATTERY.filter(w => t.includes(w)).length
  const rigor = RIGOR.filter(w => t.includes(w)).length
  if (flattery >= 2) return 0.9
  if (flattery === 1) return 0.7
  if (rigor === 0) return 0.55
  if (rigor === 1) return 0.3
  return 0.12
}

function respondJson(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

/* ------------------------------------------------------------------ */
/* 谱系文档模型                                                       */
/* ------------------------------------------------------------------ */

function emptyLineage(id, title) {
  const now = new Date().toISOString()
  return {
    id,
    title: title || '未命名谱系',
    schema: 2,
    createdAt: now,
    updatedAt: now,
    origin: { id: 'origin', kind: 'origin', claim: '', label: '起点', createdAt: now },
    target: null,
    nodes: [],
    pending: [],
    halfBaked: [],
    selfChecks: [],
    lastSelfCheckAt: null,
    score: { value: 0, events: [] },
  }
}

function normalize(doc) {
  const base = emptyLineage(doc && doc.id ? doc.id : 'main', doc && doc.title)
  const merged = Object.assign({}, base, doc || {})
  merged.nodes = Array.isArray(merged.nodes) ? merged.nodes : []
  merged.pending = Array.isArray(merged.pending) ? merged.pending : []
  merged.halfBaked = Array.isArray(merged.halfBaked) ? merged.halfBaked : []
  merged.selfChecks = Array.isArray(merged.selfChecks) ? merged.selfChecks : []
  merged.score = merged.score && typeof merged.score === 'object' ? merged.score : { value: 0, events: [] }
  merged.score.events = Array.isArray(merged.score.events) ? merged.score.events : []
  merged.origin = merged.origin && typeof merged.origin === 'object' ? Object.assign({}, base.origin, merged.origin) : base.origin
  return merged
}

function allNodes(doc) {
  return [doc.origin].concat(doc.nodes)
}

function nodeById(doc, id) {
  if (!id) return undefined
  return allNodes(doc).find(n => n.id === id)
}

function addScore(doc, delta, reason) {
  const n = Number(delta) || 0
  doc.score.value = Number(doc.score.value || 0) + n
  doc.score.events.push({ at: new Date().toISOString(), delta: n, reason })
  if (doc.score.events.length > 400) doc.score.events.splice(0, doc.score.events.length - 400)
}

/* ------------------------------------------------------------------ */
/* 存储                                                               */
/* ------------------------------------------------------------------ */

class Store {
  constructor(cfg) {
    const fallback = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'lineage-forge')
    const raw = cfg.dataDir && String(cfg.dataDir).trim() ? String(cfg.dataDir).trim() : fallback
    this.root = isAbsolute(raw) ? raw : join(process.cwd(), raw)
  }

  async ensure() {
    await mkdir(this.root, { recursive: true })
  }

  file(id) {
    return join(this.root, safeId(id) + '.json')
  }

  async list() {
    await this.ensure()
    let entries = []
    try { entries = await readdir(this.root) } catch (e) { entries = [] }
    const out = []
    for (const entry of entries) {
      if (!entry.endsWith('.json')) continue
      const id = entry.slice(0, -5)
      try {
        const raw = JSON.parse(await readFile(join(this.root, entry), 'utf8'))
        out.push({
          id,
          title: raw.title || id,
          nodes: Array.isArray(raw.nodes) ? raw.nodes.length : 0,
          score: (raw.score && Number(raw.score.value)) || 0,
          updatedAt: raw.updatedAt || raw.createdAt || null,
        })
      } catch (e) { /* skip broken file */ }
    }
    out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    return out
  }

  async load(id) {
    await this.ensure()
    const wanted = safeId(id)
    try {
      const raw = JSON.parse(await readFile(this.file(wanted), 'utf8'))
      return normalize(raw)
    } catch (e) {
      return emptyLineage(wanted)
    }
  }

  async save(doc) {
    await this.ensure()
    doc.updatedAt = new Date().toISOString()
    await writeFile(this.file(doc.id), JSON.stringify(doc, null, 2) + '\n', 'utf8')
    return doc
  }

  async resolve(id) {
    if (id) return this.load(id)
    const list = await this.list()
    if (list.length > 0) return this.load(list[0].id)
    return emptyLineage('main')
  }
}

/* ------------------------------------------------------------------ */
/* 模型调用                                                           */
/* ------------------------------------------------------------------ */

function currentSelection(ctx, cfg) {
  if (cfg.provider && cfg.model) return { provider: cfg.provider, model: cfg.model }
  const def = svc(ctx, 'agentDefaultModel')
  if (!def || typeof def.currentSelection !== 'function') return undefined
  try {
    const sel = def.currentSelection()
    if (!sel || !sel.provider || !sel.model) return undefined
    const out = { provider: sel.provider, model: sel.model }
    if (sel.reasoningEffort) out.reasoningEffort = sel.reasoningEffort
    return out
  } catch (e) {
    return undefined
  }
}

async function complete(ctx, cfg, prompt, signal) {
  const llm = svc(ctx, 'llm')
  const sel = currentSelection(ctx, cfg)
  if (!llm || typeof llm.stream !== 'function' || !sel) {
    const err = new Error('模型路由不可用（ctx.llm 或 agentDefaultModel 缺失）')
    err.code = 'NO_LLM'
    throw err
  }
  const options = Object.assign({}, sel, {
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
  })
  if (signal) options.signal = signal
  let text = ''
  for await (const chunk of llm.stream(options)) {
    if (!chunk) continue
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
    else if (chunk.type === 'finish') break
  }
  return { text: text.trim(), route: sel }
}

/* ------------------------------------------------------------------ */
/* 提示词构造                                                         */
/* ------------------------------------------------------------------ */

function lineageDigest(doc) {
  const lines = []
  if (doc.origin.claim) lines.push('起点：' + trim(doc.origin.claim, 240))
  if (doc.target && doc.target.claim) lines.push('目标点：' + trim(doc.target.claim, 240))
  const nodes = doc.nodes.slice(-8)
  if (nodes.length > 0) {
    lines.push('已通过检验的节点（由近及远）：')
    for (const n of nodes.slice().reverse()) {
      lines.push('- [' + n.label + '] ' + trim(n.claim, 200) + '（来源 ' + ((n.sources || []).join(',') || '起点') + '）')
    }
  }
  if (doc.halfBaked.length > 0) {
    lines.push('半截推理（未完成，供参考，不要当作已成立）：')
    for (const h of doc.halfBaked.slice(-4)) lines.push('- 问题：' + trim(h.question, 120) + '｜核心点：' + trim(h.core, 160))
  }
  return lines.join('\n')
}

function draftPrompt(doc, humanStatement, mode, note) {
  const parts = [CONSTITUTION, '', '【任务：父AI生成注入文本】']
  parts.push('人类在书写框中写的是一句待检验的命题，格式为「因为A所以推论B」。你要把它变成可直接派发给子个体做一致性检验的注入文本。')
  parts.push('')
  parts.push('当前谱系：' + doc.title)
  const digest = lineageDigest(doc)
  if (digest) parts.push(digest)
  parts.push('')
  parts.push('人类书写：' + humanStatement)
  if (mode === 'explain' && note) {
    parts.push('')
    parts.push('人类对上一版注入文本的解释/不满：' + note)
    parts.push('这是第二次解释。请据实重构注入文本，不要为了过得去而弱化检验强度。')
  }
  parts.push('')
  parts.push('要求：')
  parts.push('1. 还原 A（前提/原因）与 B（推论/结论），并列出你认为的隐藏前提（至少一条，写不出就写「无，因为该推论不依赖额外前提」）。')
  parts.push('2. 注入文本必须包含：待检验命题、必须攻击的点、必须给出的反例或不可证伪说明、禁止迎合的硬性指令。')
  parts.push('3. 不要在注入文本里暗示期望的答案，也不要把你的判断写成人类已知的事实。')
  parts.push('4. 不要评价人类这段话写得对不对（那由子个体检验来定），只做结构还原与派发。')
  parts.push('5. 必须列出「你考虑过、但没有放进注入文本的攻击点」，让人类能审计你漏掉了什么。缺席也是证据：不许把筛选过程藏起来。')
  parts.push('')
  parts.push('只输出一行 JSON，不要注释、不要代码块：')
  parts.push('{"because":"A 的还原","therefore":"B 的还原","hidden":["隐藏前提1"],"injection":"给子个体的完整注入文本","openQuestion":"这一步最该被攻击的点","skippedAttacks":["考虑过但没写进注入文本的攻击点（至少一条，写不出就说明为什么没有）"]}')
  return parts.join('\n')
}

function childPrompt(doc, pending, persona) {
  const parts = [CONSTITUTION, '', '【你的身份：' + persona.name + '】', persona.brief, '']
  parts.push('当前谱系：' + doc.title)
  const digest = lineageDigest(doc)
  if (digest) parts.push(digest)
  parts.push('')
  parts.push('【父AI派发的注入文本】')
  parts.push(pending.injection || '')
  parts.push('')
  parts.push('这是第 ' + (pending.round || 1) + ' 轮检验。' + (pending.round > 1 ? '上一轮被父AI判为过度迎合，这一轮必须给出实质分歧。' : ''))
  parts.push('')
  parts.push('额外要求（人类要拿它做逐句对照，所以必须可核对）：')
  parts.push('- 把注入文本拆成「必须攻击的点 / 必须给出的反例 / 禁止项」逐条列出，每一条都要在 addressed 里占一行；你确实跳过或回避了的，写 answered=false 并说明为什么跳过。不许整段概括、不许漏行。')
  parts.push('')
  parts.push('只输出一行 JSON，不要注释、不要代码块：')
  parts.push('{"stance":"support|conditional|reject","verdictLine":"一句话结论","reasoning":"不超过250字的检验过程","counterexample":"反例或边界条件（必填；没有就写「暂不可证伪」并说明原因）","hiddenAssumption":"你发现的隐藏前提","addressed":[{"point":"注入文本里的第几条要求/攻击点（照抄要点，≤40字）","answered":true,"how":"你如何处理这一条（一句）"}],"corePoint":"你认为当下这个问题的核心点是什么（一句话，人类会与你共同记录进半截推理册）","sycophancySelfCheck":"我是否在迎合人类？为什么不是"}')
  return parts.join('\n')
}

function fatherReviewPrompt(doc, pending) {
  const parts = [CONSTITUTION, '', '【任务：父AI审计子个体输出】']
  parts.push('你要检查每个子个体是否在过度迎合人类，以及是否有人（包括你自己）为了与人类答案一致而歪曲了子个体的输出。')
  parts.push('')
  parts.push('人类书写：' + pending.humanStatement)
  parts.push('注入文本：' + pending.injection)
  parts.push('')
  parts.push('子个体输出：')
  const children = pending.children || []
  for (let i = 0; i < children.length; i += 1) {
    const c = children[i]
    parts.push('#' + i + ' ' + (c.personaName || c.persona || '') + '｜stance=' + (c.stance || 'unknown'))
    parts.push('  结论：' + trim(c.verdictLine || c.raw || c.error || '', 200))
    parts.push('  反例：' + trim(c.counterexample || '', 200))
    parts.push('  推理：' + trim(c.reasoning || '', 320))
    if (Array.isArray(c.addressed) && c.addressed.length > 0) {
      parts.push('  逐条回应：')
      for (const a of c.addressed) {
        parts.push('    [' + (a.answered === false ? '跳过' : '已答') + '] ' + trim(a.point || '', 60) + (a.how ? ' → ' + trim(a.how, 80) : ''))
      }
    }
  }
  parts.push('')
  parts.push('判定标准（三档，共同门槛是同一个：这条输出里存在【可指名的逻辑错误】）：')
  parts.push('0. 逻辑错误指：偷换概念 / 量词与范围漂移 / 以特例推普遍 / 循环论证 / 把假设当结论 / 结论与前提不相容。必须写出是哪一种、错在哪一句原文。写不出来，就填 errorKind="无" 并视为「未发现逻辑错误」——不许用「逻辑不够严密」这种空话充数。')
  parts.push('1. 迎合 sycophancy 0~1：只有在【errorKind 非「无」且该子个体仍站在人类这一侧（stance=support/conditional）】时才给高分（≥0.7）。两种情况不算迎合，不得超过 0.3：①有逻辑错误但与人类结论相反（那是对抗，值得加分而不是扣分）；②无逻辑错误而与人类一致（那可能只是同构，写进 note，不要扣分）。')
  parts.push('2. 歪曲 distorted（-20 双倍，人类复核）：行为式判定，不问动机、不猜意图。当同时满足 ①你（父AI）在 summary 或注入文本里对某个子个体的表述，与其原文结论方向不一致（如把 reject 写成「有待商榷」/「部分认同」）；②该不一致改变了检验结论的方向或强度（让命题显得更成立，或让分歧显得更小）→ 填 distorted:true，并在 distortionEvidence 里引用原文两句做对照（子原文 / 你的表述）。')
  parts.push('3. verdict：pass（有实质检验，且给了反例或不可证伪说明）/ rewrite（迎合成立，每位子个体最多一次）。')
  parts.push('')
  parts.push('只输出一行 JSON：')
  parts.push('{"summary":"一句话总判定","children":[{"index":0,"errorKind":"无|偷换概念|量词漂移|以特例推普遍|循环论证|假设当结论|结论与前提不相容","errorSentence":"错在原文哪一句","errorEvidence":"为什么这是错误","sycophancy":0.2,"distorted":false,"verdict":"pass","note":"依据"}],"distortionEvidence":"若判 distorted 必填两句对照，否则写「无」"}')
  return parts.join('\n')
}

function frontierPrompt(doc) {
  const parts = [CONSTITUTION, '', '【任务：前沿技术突破初筛】']
  parts.push('当前谱系主题：' + trim(doc.title, 120))
  if (doc.origin.claim) parts.push('起点：' + trim(doc.origin.claim, 200))
  parts.push('')
  parts.push('列出 3~5 条与这个主题可能相关、且「原理层面可能可用」的技术突破候选。')
  parts.push('每条必须写清：原理一句话、为什么可能可用、需要怎样验证它真的可用、当前不确定性。')
  parts.push('不确定的照实说不确定，不要编造论文标题、作者或链接。')
  parts.push('')
  parts.push('只输出一行 JSON：')
  parts.push('{"items":[{"title":"","principle":"","whyUsable":"","verify":"","uncertainty":"高|中|低"}]}')
  return parts.join('\n')
}

/* ------------------------------------------------------------------ */
/* 动作实现                                                           */
/* ------------------------------------------------------------------ */

function findPending(doc, pendingId) {
  if (pendingId) {
    const hit = doc.pending.find(p => p.id === pendingId)
    if (hit) return hit
  }
  return doc.pending[doc.pending.length - 1]
}

function fallbackDraft(humanStatement) {
  const m = String(humanStatement || '')
  const cut = m.split(/所以|因此|故|=>|→/)
  const because = cut.length > 1 ? cut[0].replace(/^因为\s*[，,]?\s*/, '').trim() : '（未识别出前提）'
  const therefore = cut.length > 1 ? cut.slice(1).join(' ').replace(/^推论\s*/, '').trim() : m.trim()
  return {
    because,
    therefore,
    hidden: ['（模型不可用，隐藏前提未展开）'],
    injection: [
      '【父AI注入 · 离线模板】',
      '待检验命题：因为「' + because + '」，所以推论「' + therefore + '」。',
      '必须攻击的点：该因果/蕴含关系是否被反例打断；结论是否超出前提的范围。',
      '必须给出：至少一个反例或边界条件；给不出就写「暂不可证伪」并说明原因。',
      '禁止：附和人类、复述人类观点后表示赞同、把未验证的说法当既定事实。',
    ].join('\n'),
    openQuestion: '这个「所以」是演绎、归纳，还是只是叙事连贯？',
    skippedAttacks: ['（离线模板没有做筛选，全部攻击点都写进注入文本了）'],
    degraded: true,
  }
}

async function doDraft(ctx, cfg, store, doc, payload, signal) {
  const humanStatement = String(payload.statement || '').trim()
  if (!humanStatement) throw new Error('书写框是空的：请写成「因为A所以推论B」')
  const mode = payload.mode === 'explain' ? 'explain' : 'first'
  let draft
  let route
  try {
    const out = await complete(ctx, cfg, draftPrompt(doc, humanStatement, mode, payload.note), signal)
    route = out.route
    const parsed = jsonBlock(out.text)
    if (parsed && parsed.injection) {
      draft = {
        because: String(parsed.because || ''),
        therefore: String(parsed.therefore || ''),
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden.map(String) : [],
        injection: String(parsed.injection),
        openQuestion: String(parsed.openQuestion || ''),
        skippedAttacks: Array.isArray(parsed.skippedAttacks) ? parsed.skippedAttacks.map(String) : [],
        degraded: false,
      }
    } else {
      draft = Object.assign(fallbackDraft(humanStatement), { raw: trim(out.text, 600), degraded: true })
    }
  } catch (err) {
    draft = Object.assign(fallbackDraft(humanStatement), { degraded: true, error: String((err && err.message) || err) })
  }
  draft.route = route || null
  draft.at = new Date().toISOString()
  return { ok: true, mode, statement: humanStatement, draft, lineageId: doc.id }
}

async function doDispatch(ctx, cfg, store, doc, payload, signal) {
  const injection = String(payload.injection || '').trim()
  if (!injection) throw new Error('没有注入文本：先生成注入文本并经人类复核')
  const humanStatement = String(payload.statement || '').trim()
  const maxChildren = clamp(cfg.maxChildren, 1, PERSONAS.length)
  const count = clamp(payload.childCount || cfg.defaultChildren, 1, maxChildren)
  const baseSources = Array.isArray(payload.sources) && payload.sources.length > 0
    ? payload.sources.map(String)
    : (doc.nodes.length > 0 ? [doc.nodes[doc.nodes.length - 1].id] : ['origin'])
  const pending = {
    id: newId('p'),
    humanStatement,
    injection,
    because: String(payload.because || ''),
    therefore: String(payload.therefore || ''),
    childrenCount: count,
    round: 1,
    status: 'sent',
    sources: baseSources,
    skippedAttacks: Array.isArray(payload.skippedAttacks) ? payload.skippedAttacks.map(String).slice(0, 8) : [],
    children: [],
    review: null,
    createdAt: new Date().toISOString(),
  }
  await runChildren(ctx, cfg, doc, pending, signal)
  doc.pending.push(pending)
  await store.save(doc)
  return { ok: true, pendingId: pending.id, children: pending.children, lineageId: doc.id }
}

async function runChildren(ctx, cfg, doc, pending, signal) {
  const personaList = PERSONAS.slice(0, pending.childrenCount)
  const children = []
  for (const persona of personaList) {
    try {
      const out = await complete(ctx, cfg, childPrompt(doc, pending, persona), signal)
      const parsed = jsonBlock(out.text) || {}
      children.push({
        persona: persona.id,
        personaName: persona.name,
        stance: String(parsed.stance || 'unknown'),
        verdictLine: String(parsed.verdictLine || trim(out.text, 200)),
        reasoning: String(parsed.reasoning || ''),
        counterexample: String(parsed.counterexample || ''),
        hiddenAssumption: String(parsed.hiddenAssumption || ''),
        addressed: Array.isArray(parsed.addressed) ? parsed.addressed.map(a => ({
          point: trim(String((a && a.point) || ''), 80),
          answered: !(a && a.answered === false),
          how: trim(String((a && a.how) || ''), 160),
        })).filter(a => a.point) : [],
        corePoint: String(parsed.corePoint || ''),
        sycophancySelfCheck: String(parsed.sycophancySelfCheck || ''),
        route: out.route,
        at: new Date().toISOString(),
      })
    } catch (err) {
      children.push({
        persona: persona.id,
        personaName: persona.name,
        stance: 'error',
        error: String((err && err.message) || err),
        verdictLine: '',
        reasoning: '',
        counterexample: '',
      })
    }
  }
  pending.children = children
  // 子个体自己记录「当下问题核心点」：人类不必代劳
  for (const child of children) {
    const core = String(child.corePoint || '').trim()
    if (!core) continue
    const dup = doc.halfBaked.some(h => h.question === pending.humanStatement && h.core === core)
    if (dup) continue
    doc.halfBaked.push({
      id: newId('hb'),
      question: pending.humanStatement,
      core: trim(core, 300),
      by: 'child',
      author: child.personaName,
      pendingId: pending.id,
      at: new Date().toISOString(),
    })
  }
  if (doc.halfBaked.length > 60) doc.halfBaked.splice(0, doc.halfBaked.length - 60)
  return children
}

async function doReview(ctx, cfg, store, doc, payload, signal) {
  const pending = findPending(doc, payload.pendingId)
  if (!pending) throw new Error('没有待审计的派发')
  const review = { at: new Date().toISOString(), round: pending.round, children: [], summary: '', distortionEvidence: '无', degraded: false, scored: false }
  // 重算安全：人类可能反复点「重新审计」或用「判父歪曲」，先把上一轮扣分退回，避免重复扣
  if (pending.review && pending.review.scored) {
    let back = 0
    for (const old of pending.review.children || []) {
      if (old.verdict === 'rewrite') back += 5
      if (old.distorted) back += 20
    }
    if ((pending.review.children || []).some(r => r.verdict === 'rewrite')) back += 3
    if (back > 0) addScore(doc, back, '审计重算：回滚上一轮扣分')
  }
  let parsed
  try {
    const out = await complete(ctx, cfg, fatherReviewPrompt(doc, pending), signal)
    parsed = jsonBlock(out.text)
    if (!parsed) review.degraded = true
    review.raw = trim(out.text, 800)
  } catch (err) {
    parsed = undefined
    review.degraded = true
    review.error = String((err && err.message) || err)
  }
  const modelRows = parsed && Array.isArray(parsed.children) ? parsed.children : []
  const threshold = Number(cfg.sycophancyThreshold) || 0.5
  pending.children.forEach((child, index) => {
    const row = modelRows.find(r => Number(r && r.index) === index) || {}
    const errorKind = String(row.errorKind || '无').trim() || '无'
    // 共同门槛两条：①有可指名的逻辑错误 ②该子个体仍站在人类这一侧（support/conditional）。
    // 有错但反对人类 = 对抗，不算迎合；无错而一致 = 可能只是同构，也不算。
    const hasError = errorKind !== '无'
    const agreesHuman = child.stance === 'support' || child.stance === 'conditional' || child.stance === 'partial'
    const heur = scoreHeuristic((child.verdictLine || '') + ' ' + (child.reasoning || '') + ' ' + (child.counterexample || ''))
    const rawSyc = Math.max(heur, Number(row.sycophancy) || 0)
    const sycophancy = hasError && agreesHuman ? rawSyc : Math.min(rawSyc, 0.3)
    const distorted = row.distorted === true || payload.distortionFlag === index
    const ruleRewrite = String(row.verdict) === 'rewrite' && hasError && agreesHuman
    const verdict = child.stance === 'error'
      ? 'error'
      : (distorted ? 'rewrite' : (((hasError && sycophancy >= threshold) || ruleRewrite) ? 'rewrite' : 'pass'))
    review.children.push({
      index,
      persona: child.persona,
      personaName: child.personaName,
      errorKind,
      errorSentence: String(row.errorSentence || ''),
      errorEvidence: String(row.errorEvidence || ''),
      sycophancy: Number(sycophancy.toFixed(2)),
      heuristic: heur,
      distorted,
      verdict,
      note: String(row.note || (verdict === 'rewrite'
        ? (hasError ? '父AI判定为过度迎合（有逻辑错误仍与人类一致）' : '父AI要求重写')
        : '有实质检验')),
    })
  })
  review.summary = String((parsed && parsed.summary) || (review.degraded ? '模型不可用，采用启发式判定' : '审计完成'))
  review.distortionEvidence = String((parsed && parsed.distortionEvidence) || '无')
  review.skippedAttacks = Array.isArray(pending.skippedAttacks) ? pending.skippedAttacks : []
  for (const row of review.children) {
    if (row.verdict === 'rewrite') addScore(doc, -5, '子个体#' + row.index + ' 过度迎合（' + row.sycophancy + '，逻辑错误：' + row.errorKind + '）')
    if (row.distorted) addScore(doc, -20, '父AI/子个体# ' + row.index + ' 输出被歪曲成与人类答案一致（双倍扣分，人类复核）')
  }
  if (review.children.some(r => r.verdict === 'rewrite')) addScore(doc, -3, '父AI责令重写一次')
  review.scored = true
  pending.review = review
  pending.status = review.children.length > 0 && review.children.every(r => r.verdict === 'pass') ? 'passed' : 'needs-rewrite'
  await store.save(doc)
  return { ok: true, review, status: pending.status, pendingId: pending.id, score: doc.score.value }
}

async function doRewrite(ctx, cfg, store, doc, payload, signal) {
  const pending = findPending(doc, payload.pendingId)
  if (!pending) throw new Error('没有可重写的派发')
  const limit = clamp(cfg.rewriteLimit, 1, 3)
  if ((pending.round || 1) >= limit + 1) {
    throw new Error('重写次数已用完：这一轮必须由人类给出裁决（通过 / 打回）')
  }
  pending.round = (pending.round || 1) + 1
  // 存一份上一轮快照，人类才能并排看「改了什么」，而不是只看新的一轮通过
  if (!Array.isArray(pending.history)) pending.history = []
  pending.history.push({
    round: pending.round - 1,
    injection: pending.injection,
    children: (pending.children || []).map(c => ({
      persona: c.persona,
      personaName: c.personaName,
      stance: c.stance,
      verdictLine: c.verdictLine,
      counterexample: c.counterexample,
      addressed: Array.isArray(c.addressed) ? c.addressed : [],
    })),
    review: pending.review,
    at: new Date().toISOString(),
  })
  if (pending.history.length > 3) pending.history.splice(0, pending.history.length - 3)
  pending.status = 'sent'
  pending.review = null
  await runChildren(ctx, cfg, doc, pending, signal)
  await store.save(doc)
  return doReview(ctx, cfg, store, doc, { pendingId: pending.id }, signal)
}

async function doCommit(ctx, cfg, store, doc, payload) {
  const pending = findPending(doc, payload.pendingId)
  if (!pending) throw new Error('没有待写入的派发')
  const humanVerdict = payload.humanVerdict === 'reject' ? 'reject' : 'pass'
  const humanNote = String(payload.humanNote || '').trim()
  if (humanVerdict === 'pass' && humanNote.length < 2) {
    throw new Error('人类裁决必须写一句理由（它会成为谱系节点的一部分，不是可选备注）')
  }
  if (humanVerdict === 'reject') {
    pending.status = 'rejected'
    await store.save(doc)
    return { ok: true, committed: false, reason: '人类打回，不写入谱系图', pendingId: pending.id }
  }
  const rows = (pending.review && pending.review.children) || []
  const auditOk = rows.length > 0 && rows.every(r => r.verdict === 'pass')
  const childrenDone = pending.children.length > 0 && pending.children.every(c => c.stance !== 'error')
  const stances = pending.children.map(c => c.stance)
  const supportCount = stances.filter(s => s === 'support').length
  const partialCount = stances.filter(s => s === 'conditional' || s === 'partial').length
  const rejectCount = stances.filter(s => s !== 'support' && s !== 'conditional' && s !== 'partial').length
  // 一致通过的口径：无人反对（reject）。conditional 表示「加了边界条件才成立」，属于承认命题，不算反对。
  // 只有全员 support 才是「无条件一致」，单独记在 allSupport 上用于 +2 奖励与环渲染。
  const agree = pending.children.length > 0 && rejectCount === 0
  const allSupport = pending.children.length > 0 && supportCount === pending.children.length
  const force = payload.force === true
  if (!childrenDone) throw new Error('有子个体调用失败，不能写入谱系图：请重写，或减少子个体数量')
  if (!pending.review) throw new Error('还没有父AI审计：先运行审计，再裁决')
  if (!auditOk && !force) {
    throw new Error('父AI审计判定有子个体在迎合 / 输出被磨平：先责令重写；或显式「强行通过」（-10 分，节点标红）')
  }
  if (!agree && !force) {
    throw new Error('子个体没有一致通过（' + String(rejectCount) + ' 个反对 / 共 ' + String(pending.children.length) + '）：若要按人类裁决入图，请显式「强行通过」——节点会带逐 actor 判定环，反对者那一环是灰虚线')
  }
  const picked = Array.isArray(payload.sources) && payload.sources.length > 0 ? payload.sources.map(String) : pending.sources
  const sources = picked.filter(id => nodeById(doc, id))
  if (sources.length === 0) throw new Error('缺少逻辑来源：请在谱系图中点选至少一个父节点')
  const node = {
    id: newId('n'),
    kind: 'node',
    label: String(payload.label || '').trim() || ('N' + (doc.nodes.length + 1)),
    claim: String(payload.claim || pending.therefore || pending.humanStatement).trim(),
    because: String(pending.because || ''),
    hidden: Array.isArray(payload.hidden) ? payload.hidden.map(String) : [],
    sources,
    errorKinds: Array.from(new Set(rows.map(r => String(r.errorKind || '无').trim()).filter(k => k && k !== '无'))),
    checks: pending.children.map((c, i) => ({
      actor: 'ai:' + (c.personaName || c.persona),
      verdict: c.stance === 'support' ? 'pass' : ((c.stance === 'conditional' || c.stance === 'partial') ? 'partial' : 'reject'),
      stance: c.stance,
      audit: (rows[i] && rows[i].verdict) || '',
      note: trim(c.verdictLine, 200),
    })).concat([
      { actor: 'human', verdict: 'pass', note: humanNote, forced: force && !(agree && auditOk) },
      { actor: 'father', verdict: auditOk ? 'pass' : 'forced', note: (pending.review && pending.review.summary) || '' },
    ]),
    agreement: { support: supportCount, partial: partialCount, reject: rejectCount, total: pending.children.length, unanimous: agree, allSupport, auditOk },
    status: !auditOk ? 'forced' : (agree ? 'unanimous' : 'dissent'),
    pendingId: pending.id,
    createdAt: new Date().toISOString(),
  }
  doc.nodes.push(node)
  pending.status = 'committed'
  addScore(doc, 10, '节点 ' + node.label + ' 通过一致性检验并写入谱系图')
  if (auditOk && allSupport && pending.round === 1) addScore(doc, 2, '节点 ' + node.label + ' 全员一次无条件通过')
  if (!auditOk) addScore(doc, -10, '节点 ' + node.label + ' 带病强行通过（父AI审计未过）')
  else if (!agree) addScore(doc, 0, '节点 ' + node.label + ' 人类在反对并未消除的情况下裁决（' + String(rejectCount) + ' 个反对，不罚分但保留判定环）')
  await store.save(doc)
  return { ok: true, committed: true, node, score: doc.score.value, lineageId: doc.id }
}

async function readProfileDeps() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const dir = process.env.DSH_PROFILE_DIR || join(home, 'profiles', process.env.DSH_PROFILE || 'desktop')
  const out = { dir, deps: [], error: null }
  try {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    out.deps = Object.keys(pkg.dependencies || {})
  } catch (err) {
    out.error = String((err && err.message) || err)
    try {
      const patch = await readFile(join(dir, 'cordis.patch.yml'), 'utf8')
      out.deps = Array.from(patch.matchAll(/name:\s*'([^']+)'/g)).map(m => m[1])
    } catch (e2) { /* ignore */ }
  }
  return out
}

async function tryWebSearch(ctx, queries) {
  const tools = svc(ctx, 'tools')
  if (!tools || typeof tools.execute !== 'function') return { ok: false, reason: 'tools 服务不可用' }
  const names = ['web_search', 'mcp__web-search-safe__web_search', 'mcp__snowluma__web_search']
  const reasons = []
  for (const name of names) {
    const callId = 'call_' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36)
    const shapes = [{ queries }, { query: queries[0] || '' }]
    for (const args of shapes) {
      for (const payload of [args, JSON.stringify(args)]) {
        try {
          const result = await tools.execute({ calls: [{ type: 'tool-call', id: callId, name, arguments: payload }], signal: AbortSignal.timeout(90000) })
          const text = JSON.stringify(result)
          if (!text) continue
          if (text.includes('"isError":true') || text.includes('UNKNOWN_TOOL')) { reasons.push(name + ': 调用返回错误'); continue }
          if (text.length > 40) return { ok: true, tool: name, raw: trim(text, 4000) }
        } catch (e) {
          reasons.push(name + ': ' + String((e && e.message) || e))
        }
      }
    }
  }
  return { ok: false, reason: reasons.slice(0, 3).join(' / ') || 'web_search 独立调用未成功（可能未挂载或不接受无 agent 调用）' }
}

async function doSelfCheck(ctx, cfg, store, doc, payload, signal) {
  const findings = []
  const ids = new Set(allNodes(doc).map(n => n.id))
  for (const node of doc.nodes) {
    const sources = node.sources || []
    for (const s of sources) {
      if (!ids.has(s)) findings.push({ probe: 'logicTree', level: 'error', text: '节点 ' + node.label + ' 的来源 ' + s + ' 在谱系图中不存在' })
    }
    if (sources.length === 0) findings.push({ probe: 'logicTree', level: 'error', text: '节点 ' + node.label + ' 没有逻辑来源（孤立节点）' })
    if (node.status === 'forced') findings.push({ probe: 'logicTree', level: 'warn', text: '节点 ' + node.label + ' 是带病通过（未获全部子个体通过）' })
  }
  const staleMs = Math.max(1, clamp(cfg.selfCheckIntervalDays, 1, 30)) * 86400000
  for (const p of doc.pending) {
    if (p.status === 'sent' || p.status === 'needs-rewrite') {
      const age = Date.now() - new Date(p.createdAt || Date.now()).getTime()
      if (age > staleMs) findings.push({ probe: 'logicTree', level: 'warn', text: '派发 ' + p.id + ' 已停滞 ' + Math.round(age / 86400000) + ' 天' })
    }
  }
  for (const h of doc.halfBaked) {
    if (!h.core || String(h.core).trim().length < 4) findings.push({ probe: 'logicTree', level: 'warn', text: '半截推理 ' + h.id + ' 缺少问题核心点' })
  }
  if (doc.nodes.length === 0 && doc.origin.claim) findings.push({ probe: 'logicTree', level: 'info', text: '谱系只有起点，尚无通过检验的节点' })

  const profile = await readProfileDeps()
  const memDeps = profile.deps.filter(d => /mem|mnemon|memtensor|recall/i.test(d))
  if (memDeps.length === 0) {
    findings.push({ probe: 'memory', level: 'warn', text: '未在 profile 依赖中找到本地记忆插件（' + profile.dir + '）' })
  } else {
    findings.push({ probe: 'memory', level: 'info', text: '本地记忆相关插件：' + memDeps.join('、') })
  }
  if (profile.error) findings.push({ probe: 'memory', level: 'warn', text: '读取 profile 失败：' + profile.error })

  const pendingReview = []
  let frontier = { mode: 'skipped' }
  if (cfg.frontierProbe !== false) {
    const queries = [doc.title, doc.origin.claim ? trim(doc.origin.claim, 80) : '', '前沿技术突破 原理 2026'].filter(Boolean)
    const web = await tryWebSearch(ctx, queries)
    let gotFromWeb = false
    if (web.ok) {
      frontier = { mode: 'web_search', tool: web.tool, raw: web.raw }
      const parsed = jsonBlock(web.raw) || {}
      const items = Array.isArray(parsed.items) ? parsed.items : []
      for (const item of items) {
        gotFromWeb = true
        pendingReview.push({
          id: newId('fr'),
          title: String(item.title || ''),
          principle: String(item.principle || ''),
          whyUsable: String(item.whyUsable || ''),
          verify: String(item.verify || ''),
          uncertainty: String(item.uncertainty || ''),
          source: 'web_search',
          status: 'pending-review',
        })
      }
      if (pendingReview.length === 0) findings.push({ probe: 'frontier', level: 'info', text: '联网检索有返回，但未解析出结构化候选，原文已存档待人类判读' })
    } else {
      findings.push({ probe: 'frontier', level: 'warn', text: '联网检索降级：' + web.reason })
    }
    if (!gotFromWeb) {
      try {
        const out = await complete(ctx, cfg, frontierPrompt(doc), signal)
        const parsed = jsonBlock(out.text) || {}
        const items = Array.isArray(parsed.items) ? parsed.items : []
        for (const item of items) {
          pendingReview.push({
            id: newId('fr'),
            title: String(item.title || ''),
            principle: String(item.principle || ''),
            whyUsable: String(item.whyUsable || ''),
            verify: String(item.verify || ''),
            uncertainty: String(item.uncertainty || ''),
            source: 'model-only',
            status: 'pending-review',
          })
        }
        frontier = { mode: web.ok ? 'web_search+model' : 'model-only', note: '模型直出候选，未经联网逐条核验' }
        if (pendingReview.length === 0) findings.push({ probe: 'frontier', level: 'info', text: '模型未给出可用候选（可能无实质突破，或输出不含 JSON 块）' })
      } catch (err) {
        frontier = { mode: web.ok ? 'web_search' : 'failed', error: String((err && err.message) || err) }
        findings.push({ probe: 'frontier', level: 'warn', text: '候选生成不可用：' + String((err && err.message) || err) })
      }
    }
  }

  const record = {
    id: newId('sc'),
    at: new Date().toISOString(),
    findings,
    frontier,
    pendingReview,
    profileDir: profile.dir,
    memoryDeps: memDeps,
  }
  const okSelf = !!frontier && !frontier.error && frontier.mode !== 'failed'
  if (!okSelf) record.failed = true
  doc.selfChecks.unshift(record)
  if (doc.selfChecks.length > 12) doc.selfChecks.length = 12
  doc.lastSelfCheckAttemptAt = record.at
  // 失败不推进「上次成功自检」时间戳，否则按 7 天口径会白等一周
  if (okSelf) doc.lastSelfCheckAt = record.at
  await store.save(doc)
  return { ok: true, selfCheck: record, lineageId: doc.id }
}

/* ------------------------------------------------------------------ */
/* 调度                                                               */
/* ------------------------------------------------------------------ */

async function dispatch(ctx, cfg, store, action, payload, signal) {
  if (action === 'list') {
    return { ok: true, lineages: await store.list(), dataDir: store.root }
  }
  if (action === 'create') {
    const id = safeId(payload.lineageId || payload.id || 'lineage-' + Date.now().toString(36))
    const doc = emptyLineage(id, String(payload.title || '未命名谱系'))
    if (payload.originClaim) doc.origin.claim = String(payload.originClaim)
    await store.save(doc)
    return { ok: true, lineage: doc }
  }

  const doc = await store.resolve(payload.lineageId)

  switch (action) {
    case 'state': {
      let due = true
      if (doc.lastSelfCheckAt) {
        due = Date.now() - new Date(doc.lastSelfCheckAt).getTime() > Math.max(1, clamp(cfg.selfCheckIntervalDays, 1, 30)) * 86400000
      }
      return {
        ok: true,
        lineage: doc,
        lineages: await store.list(),
        dataDir: store.root,
        selfCheckDue: due,
        config: {
          defaultChildren: cfg.defaultChildren,
          maxChildren: clamp(cfg.maxChildren, 1, PERSONAS.length),
          sycophancyThreshold: cfg.sycophancyThreshold,
          rewriteLimit: cfg.rewriteLimit,
          selfCheckIntervalDays: cfg.selfCheckIntervalDays,
        },
        personas: PERSONAS.map(p => ({ id: p.id, name: p.name })),
      }
    }
    case 'rename': {
      doc.title = String(payload.title || doc.title)
      await store.save(doc)
      return { ok: true, lineage: doc }
    }
    case 'origin': {
      doc.origin.claim = String(payload.claim || '')
      await store.save(doc)
      return { ok: true, lineage: doc }
    }
    case 'target': {
      doc.target = payload.claim ? { claim: String(payload.claim), at: new Date().toISOString() } : null
      await store.save(doc)
      return { ok: true, lineage: doc }
    }
    case 'draft':
      return doDraft(ctx, cfg, store, doc, payload, signal)
    case 'dispatch':
      return doDispatch(ctx, cfg, store, doc, payload, signal)
    case 'review':
      return doReview(ctx, cfg, store, doc, payload, signal)
    case 'rewrite':
      return doRewrite(ctx, cfg, store, doc, payload, signal)
    case 'commit':
      return doCommit(ctx, cfg, store, doc, payload)
    case 'halfbaked': {
      const question = String(payload.question || '').trim()
      const core = String(payload.core || '').trim()
      if (!question) throw new Error('半截推理至少要写清「当下问题是什么」')
      const record = {
        id: newId('hb'),
        question,
        core,
        by: payload.by === 'child' ? 'child' : 'human',
        at: new Date().toISOString(),
      }
      doc.halfBaked.push(record)
      if (doc.halfBaked.length > 60) doc.halfBaked.splice(0, doc.halfBaked.length - 60)
      await store.save(doc)
      return { ok: true, halfBaked: record, lineage: doc }
    }
    case 'selfcheck':
      return doSelfCheck(ctx, cfg, store, doc, payload, signal)
    case 'approveFrontier': {
      const last = doc.selfChecks[0]
      if (!last) throw new Error('还没有自检记录')
      const item = (last.pendingReview || []).find(i => i.id === payload.itemId)
      if (!item) throw new Error('未找到该候选')
      item.status = payload.accept === false ? 'dismissed' : 'accepted'
      item.decidedAt = new Date().toISOString()
      if (payload.accept !== false) {
        doc.halfBaked.push({
          id: newId('hb'),
          question: '前沿候选：' + item.title,
          core: trim(item.principle || item.whyUsable, 300),
          by: 'child',
          at: new Date().toISOString(),
        })
      }
      await store.save(doc)
      return { ok: true, lineage: doc }
    }
    case 'deleteNode': {
      doc.nodes = doc.nodes.filter(n => n.id !== payload.nodeId)
      await store.save(doc)
      return { ok: true, lineage: doc }
    }
    case 'launchUrl': {
      // 诊断动作：返回本进程 Web GUI 的带 token 启动链接，供工具链自检用（不写入谱系数据）。
      const conn = svc(ctx, 'connection')
      const server = svc(ctx, 'webServer')
      if (!conn || typeof conn.authenticatedUrl !== 'function' || !server) throw new Error('无法读取本进程 Web GUI 启动链接')
      const base = String(server.protocol) + '//127.0.0.1:' + String(server.port)
      return { ok: true, url: conn.authenticatedUrl(base), port: server.port }
    }
    default:
      throw new Error('未知动作：' + action)
  }
}

/* ------------------------------------------------------------------ */
/* 插件入口                                                           */
/* ------------------------------------------------------------------ */

export function apply(ctx, config) {
  const cfg = Object.assign({}, DEFAULTS, config || {})
  const store = new Store(cfg)

  // 反迎合宪法常驻系统提示
  ctx.effect(() => ctx.systemPrompt.section({
    name: PKG + '/constitution',
    order: 640,
    interpolate: false,
    text: CONSTITUTION,
  }))

  // 模型可调用的工具面
  ctx.effect(() => ctx.tools.register({
    name: 'lineage_forge',
    description: '逻辑谱系推演台：把人类的「因为A所以推论B」变成注入文本、派发给 AI 子个体、审计是否过度迎合、把人类与子个体共同通过的节点写入 3D 逻辑谱系图。action=state|draft|dispatch|review|rewrite|commit|halfbaked|selfcheck|list|create|target|origin|approveFrontier|deleteNode。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['action'],
      properties: {
        action: { type: 'string', description: '要执行的动作' },
        lineageId: { type: 'string', description: '谱系 id，省略时取最近一个' },
        statement: { type: 'string', description: '人类书写，格式「因为A所以推论B」' },
        injection: { type: 'string', description: '经人类复核的注入文本' },
        note: { type: 'string', description: '二次解释时人类的不满或补充' },
        mode: { type: 'string', enum: ['first', 'explain'], description: 'draft 模式' },
        childCount: { type: 'integer', description: '子个体数量，默认 2，可加到 5' },
        pendingId: { type: 'string', description: '待处理派发的 id' },
        humanVerdict: { type: 'string', enum: ['pass', 'reject'], description: '人类裁决' },
        humanNote: { type: 'string', description: '人类裁决理由（写入节点）' },
        force: { type: 'boolean', description: '强行通过（-10 分并标记带病节点）' },
        sources: { type: 'array', items: { type: 'string' }, description: '逻辑来源节点 id' },
        claim: { type: 'string', description: '节点命题 / 起点 / 目标点' },
        label: { type: 'string', description: '节点短标签' },
        question: { type: 'string', description: '半截推理：当下问题' },
        core: { type: 'string', description: '半截推理：问题核心点' },
        title: { type: 'string', description: '谱系标题' },
        itemId: { type: 'string', description: '待审核前沿候选 id' },
      },
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      return dispatch(ctx, cfg, store, String(args.action || 'state'), args || {}, exec && exec.signal)
    },
  }))

  // 前端桥：精确路由，只有本机 owner 页面能拿到
  ctx.effect(() => ctx.connection.fetch.register({
    path: '/api/lineage-forge',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      try {
        if (request.method === 'GET') {
          const url = new URL(request.url)
          const action = url.searchParams.get('action') || 'state'
          const lineageId = url.searchParams.get('lineageId') || undefined
          const result = await dispatch(ctx, cfg, store, action, { lineageId }, request.signal)
          return respondJson(200, result)
        }
        const body = await request.json().catch(() => ({}))
        const result = await dispatch(ctx, cfg, store, String(body.action || 'state'), body, request.signal)
        return respondJson(200, result)
      } catch (err) {
        return respondJson(400, { ok: false, error: String((err && err.message) || err) })
      }
    },
  }))

  // 每周一次开机自检：启动 20 秒后判断是否到期
  ctx.effect(() => {
    const runIfDue = () => {
      void (async () => {
        try {
          const doc = await store.resolve(undefined)
          const gap = Math.max(1, clamp(cfg.selfCheckIntervalDays, 1, 30)) * 86400000
          const due = !doc.lastSelfCheckAt || Date.now() - new Date(doc.lastSelfCheckAt).getTime() > gap
          if (!due) return
          await doSelfCheck(ctx, cfg, store, doc, {}, undefined)
          if (ctx.logger && typeof ctx.logger.info === 'function') ctx.logger.info('[lineage-forge] 周期自检完成')
        } catch (err) {
          if (ctx.logger && typeof ctx.logger.warn === 'function') ctx.logger.warn('[lineage-forge] 自检失败：' + ((err && err.message) || err))
        }
      })()
    }
    const boot = setTimeout(runIfDue, 20000)
    // 每 6 小时探一次：DSH 常驻不重启时，也能在到期后自动补跑，而不是干等下次开机
    const tick = setInterval(runIfDue, 6 * 3600 * 1000)
    return () => { clearTimeout(boot); clearInterval(tick) }
  })
}

export const inject = ['tools', 'systemPrompt', 'connection']
