import { rngFrom } from '../../../../rng-core.js'
import { QUESTIONS, type WordCheckQuestion } from './questions.ts'

export const ROUND_SIZE = 10
export const INITIAL_LOYALTY = 100
export const PENALTY_WRONG = 25
export const BASE_TIME_MS = 12_000

export type AnswerVerdict = 'stamp' | 'pass' | 'timeout'

export type JudgeKind = 'caught' | 'passed' | 'false_kill' | 'leak' | 'wrong_span' | 'timeout'

export interface KeywordSpan {
  start: number
  end: number
}

export interface KeywordRange {
  keyword: string
  display: string
  optional: boolean
  start: number
  end: number
  spans: KeywordSpan[]
}

export interface JudgeResult {
  correct: boolean
  kind: JudgeKind
  label: string
}

export interface RankInfo {
  title: string
  tag: string
  verdict: string
  seal: string
}

function parseKeyword(raw: string): { optional: boolean; variants: string[]; display: string } {
  const optional = raw.startsWith('?')
  const body = optional ? raw.slice(1) : raw
  const variants = body.split('|').map((v) => v.trim()).filter(Boolean)
  return { optional, variants, display: variants[0] ?? body }
}

/** 格式化关键词列表用于界面展示（去掉 ? 可选标记与 | 内部语法）。 */
export function formatKeywords(keywords: readonly string[]): string {
  return keywords
    .map((raw) => {
      const { optional, display } = parseKeyword(raw)
      return optional ? `${display}(可选)` : display
    })
    .join(' / ')
}

/** 计算题中每个违禁词在句中命中的全部合法区间（支持 ? 可选词、| 多变体及同词多处出现）。 */
export function keywordRanges(question: WordCheckQuestion): KeywordRange[] {
  const lower = question.text.toLowerCase()
  return question.keywords.map((raw) => {
    const { optional, variants, display } = parseKeyword(raw)
    const spans: KeywordSpan[] = []
    const seenSpan = new Set<string>()
    for (const variant of variants) {
      const target = variant.toLowerCase()
      if (!target) continue
      let from = 0
      while (from <= lower.length - target.length) {
        const idx = lower.indexOf(target, from)
        if (idx < 0) break
        const key = `${idx}:${idx + target.length - 1}`
        if (!seenSpan.has(key)) {
          seenSpan.add(key)
          spans.push({ start: idx, end: idx + target.length - 1 })
        }
        from = idx + 1
      }
    }
    spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))
    const primary = spans[0]
    return {
      keyword: raw,
      display,
      optional,
      start: primary ? primary.start : -1,
      end: primary ? primary.end : -1,
      spans,
    }
  })
}

/** 第 index 题（0-based）的答题时长：前 2 题满时长热身，之后逐步加速。 */
export function questionDurationMs(index: number): number {
  const speed = index < 2 ? 1 : Math.min(1.85, 1 + (index - 1) * 0.11)
  return Math.round(BASE_TIME_MS / speed)
}

/**
 * 确定性组卷：给定 seed 生成一轮题目（默认 10 题 = 2 道热身 + 5 道违规 + 3 道清白）。
 * 可传入 recentIds / solvedIds 给单人模式做防重复降权；联机模式不传即可保证双方 100% 同题。
 */
export function buildDeck(
  seed: number,
  options?: {
    rounds?: number
    recentIds?: Iterable<string>
    solvedIds?: Iterable<string>
  },
): WordCheckQuestion[] {
  const total = Math.max(5, Math.min(15, options?.rounds ?? ROUND_SIZE))
  const cleanCount = Math.max(1, Math.round(total * 0.3))
  const dirtyCount = total - cleanCount
  const nextRand = rngFrom({ s: seed | 0 })

  const recent = new Set(options?.recentIds ?? [])
  const solved = new Set(options?.solvedIds ?? [])
  const picked: WordCheckQuestion[] = []
  const usedIds = new Set<string>()
  const usedKeywords = new Set<string>()

  const canPick = (q: WordCheckQuestion): boolean => {
    if (usedIds.has(q.id)) return false
    return q.keywords.every((kw) => parseKeyword(kw).variants.every((v) => !usedKeywords.has(v.toLowerCase())))
  }

  const take = (pool: WordCheckQuestion[], count: number) => {
    for (let i = 0; i < count; i += 1) {
      const candidates = pool.filter(canPick)
      if (candidates.length === 0) return
      const weights = candidates.map((q) => {
        const base = q.weight ?? 1
        const recFactor = recent.has(q.id) ? 0.04 : 1
        const solvedFactor = solved.has(q.id) ? 0.45 : 1
        return base * recFactor * solvedFactor
      })
      const sum = weights.reduce((acc, w) => acc + w, 0)
      let roll = nextRand() * sum
      let chosen = candidates[candidates.length - 1]
      for (let j = 0; j < candidates.length; j += 1) {
        roll -= weights[j]
        if (roll <= 0) {
          chosen = candidates[j]
          break
        }
      }
      picked.push(chosen)
      usedIds.add(chosen.id)
      for (const kw of chosen.keywords) {
        for (const v of parseKeyword(kw).variants) usedKeywords.add(v.toLowerCase())
      }
    }
  }

  const dirty = QUESTIONS.filter((q) => q.keywords.length > 0)
  const clean = QUESTIONS.filter((q) => q.keywords.length === 0)
  const warmupPool = dirty.filter((q) => q.difficulty === 1 && q.keywords.length === 1)
  const multiPool = dirty.filter((q) => q.keywords.length >= 2)

  // 前 2 题热身：难度 1 的单违禁词题
  const warmupCount = Math.min(2, dirtyCount)
  take(warmupPool, warmupCount)
  const warmup = picked.slice(0, warmupCount)

  // 若总数 >= 8，优先抽 1 道复合双词题增加节奏变化
  if (total >= 8 && picked.length < dirtyCount) {
    take(multiPool, 1)
  }
  take(dirty, dirtyCount - picked.length)
  take(clean, cleanCount)

  // 打乱热身之后的题目，使清白题和违规题自然混排
  const rest = picked.slice(warmup.length)
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1))
    const tmp = rest[i]
    rest[i] = rest[j]
    rest[j] = tmp
  }

  return [...warmup, ...rest]
}

/** 判题：校验玩家的「拦截/放行/超时」决策和所选字符下标。 */
export function judgeAnswer(
  question: WordCheckQuestion,
  verdict: AnswerVerdict,
  selectedIndices: readonly number[],
): JudgeResult {
  if (verdict === 'timeout') {
    return {
      correct: false,
      kind: 'timeout',
      label: question.keywords.length === 0 ? '超时未放行' : '超时漏审',
    }
  }

  const isClean = question.keywords.length === 0

  if (verdict === 'pass') {
    if (isClean) {
      return { correct: true, kind: 'passed', label: '准确放行' }
    }
    return { correct: false, kind: 'leak', label: `漏放「${formatKeywords(question.keywords)}」` }
  }

  // verdict === 'stamp'
  if (isClean) {
    return { correct: false, kind: 'false_kill', label: '过度敏感，误杀清白句' }
  }

  const ranges = keywordRanges(question)
  const picked = new Set(selectedIndices.filter((n) => Number.isInteger(n) && n >= 0 && n < question.text.length))
  if (picked.size === 0) {
    return {
      correct: false,
      kind: 'wrong_span',
      label: `未圈选违禁字，应拦「${formatKeywords(question.keywords)}」`,
    }
  }

  // 允许选中的所有字符下标 = 所有违禁词（含可选词与多变体、多处出现）的并集。
  const allowed = new Set<number>()
  for (const r of ranges) {
    for (const span of r.spans) {
      for (let i = span.start; i <= span.end; i += 1) allowed.add(i)
    }
  }

  // 不能选中任何非违禁词字符
  for (const idx of picked) {
    if (!allowed.has(idx)) {
      return {
        correct: false,
        kind: 'wrong_span',
        label: `圈选有误，应拦「${formatKeywords(question.keywords)}」`,
      }
    }
  }

  // 每个非可选关键词至少完整命中一个合法变体/位置区间
  const requiredRanges = ranges.filter((r) => !r.optional)
  const requiredOk = requiredRanges.every((r) =>
    r.spans.some((span) => {
      for (let i = span.start; i <= span.end; i += 1) {
        if (!picked.has(i)) return false
      }
      return true
    }),
  )

  if (requiredOk) {
    return { correct: true, kind: 'caught', label: `精准拦截「${formatKeywords(question.keywords)}」` }
  }

  return {
    correct: false,
    kind: 'wrong_span',
    label: `圈选有误，应拦「${formatKeywords(question.keywords)}」`,
  }
}

/** 单题计分：基础分 + 难度加成 + 速度奖励 + 连击加成。 */
export function scoreAnswer(args: {
  correct: boolean
  remainingRatio: number
  combo: number
  difficulty: 1 | 2 | 3
}): number {
  if (!args.correct) return 0
  const ratio = Math.max(0, Math.min(1, args.remainingRatio))
  const base = 100 + (args.difficulty - 1) * 30
  const speedBonus = Math.round(ratio * 80)
  const comboBonus = Math.min(args.combo, 10) * 15
  return base + speedBonus + comboBonus
}

/** 根据一局表现评定「绩效鉴定书」头衔。 */
export function evaluateRank(args: {
  correct: number
  total: number
  loyalty: number
  falseKills: number
  leaks: number
}): RankInfo {
  if (args.loyalty <= 0) {
    return {
      title: '被 AI 顶岗的实习生',
      tag: '绩效归零 · 已移交复训室',
      verdict: '审核失误过多，系统已自动切换为更离谱的正则脚本代班。',
      seal: '待复训',
    }
  }
  if (args.correct === args.total) {
    return {
      title: '人形正则首席审核官',
      tag: '十全十美 · 零误伤零漏网',
      verdict: '眼里自带分词引擎，任何跨词双关都逃不过你的红印章。',
      seal: '特等优秀',
    }
  }
  if (args.correct >= args.total - 1) {
    return {
      title: '金牌防误伤质检员',
      tag: '火眼金睛 · 科室中流砥柱',
      verdict: '既能精准识破荒诞跨词，又不会轻易把正常人送进小黑屋。',
      seal: '优秀',
    }
  }
  if (args.falseKills >= 2 && args.falseKills >= args.leaks) {
    return {
      title: '草木皆兵灭霸章',
      tag: '宁错杀不放过 · 玩家公敌',
      verdict: '见字就想盖章，连番茄炒蛋都差点被你按违禁品拦截。',
      seal: '过度敏感',
    }
  }
  if (args.leaks >= 2) {
    return {
      title: '佛系放水摸鱼王',
      tag: '心慈手软 · 漏网有点多',
      verdict: '看啥都觉得挺正常，建议少摸鱼、多戴老花镜上班。',
      seal: '待观察',
    }
  }
  return {
    title: '合格值班审核员',
    tag: '稳扎稳打 · 准点下班',
    verdict: '表现稳定，虽然偶尔被中文断句晃花了眼，但总体靠谱。',
    seal: '合格',
  }
}
