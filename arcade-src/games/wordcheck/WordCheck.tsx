import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactGameProps } from '../../lib/mountReact.tsx'
import {
  buildDeck,
  evaluateRank,
  formatKeywords,
  INITIAL_LOYALTY,
  judgeAnswer,
  keywordRanges,
  PENALTY_WRONG,
  questionDurationMs,
  ROUND_SIZE,
  scoreAnswer,
  type AnswerVerdict,
  type JudgeKind,
} from '../../shared/games/wordcheck/engine.ts'
import type { WordCheckQuestion } from '../../shared/games/wordcheck/questions.ts'
import type { WordCheckView as OnlineViewState } from '../../shared/games/wordcheck/adapter.ts'
import { certShareText, downloadCertImage, type CertSummary } from './share.ts'
import { playAlarm, playGood, playStamp, playTap } from './sound.ts'
import { OfficeStage } from './office/OfficeStage.tsx'
import { useOfficeFx } from './office/fx.ts'
import type { OfficeEnding } from './office/types.ts'

const RECENT_KEY = 'pao-wordcheck-recent'
const SOLVED_KEY = 'pao-wordcheck-solved'
const FEEDBACK_MS = 950

export interface ReviewItem {
  question: WordCheckQuestion
  verdict: AnswerVerdict
  correct: boolean
  kind: JudgeKind
  label: string
  points: number
}

interface ActiveFeedback {
  correct: boolean
  label: string
  stampText: string
  revealIndices: Set<number>
  tip?: string
}

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

function writeIds(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list))
  } catch {
    // 隐私模式下忽略本地存储失败
  }
}

function expectedIndexSet(question: WordCheckQuestion): Set<number> {
  const out = new Set<number>()
  for (const r of keywordRanges(question)) {
    if (r.optional) continue
    for (const span of r.spans) {
      for (let i = span.start; i <= span.end; i += 1) out.add(i)
    }
  }
  return out
}

function pickHighlight(records: readonly ReviewItem[]): { text: string; keywords: string[] } {
  const dirty = records.filter((r) => r.question.keywords.length > 0)
  const sorted = [...dirty].sort(
    (a, b) =>
      (b.question.keywords.length - a.question.keywords.length) ||
      (b.question.difficulty - a.question.difficulty) ||
      (Number(b.correct) - Number(a.correct)),
  )
  const top = sorted[0] ?? records[0]
  return top
    ? { text: top.question.text, keywords: top.question.keywords }
    : { text: '', keywords: [] }
}

/** 渲染带红色高亮违禁词的复盘文本。 */
function HighlightedSentence({ question }: { question: WordCheckQuestion }) {
  const targets = useMemo(() => expectedIndexSet(question), [question])
  return (
    <span className="wc-review-text">
      {[...question.text].map((ch, idx) => (
        <span key={idx} className={targets.has(idx) ? 'wc-hit' : undefined}>{ch}</span>
      ))}
    </span>
  )
}

/** 在 OfficeStage 内把阶段变化转成场景演出：intro → idle，结算 → 结局动画。 */
function OfficeCue({ cue }: { cue: 'idle' | OfficeEnding | null }) {
  const fx = useOfficeFx()
  useEffect(() => {
    if (cue === 'idle') fx.idle()
    else if (cue) fx.finish(cue)
  }, [fx, cue])
  return null
}

function endingOf(loyalty: number, correct: number, total: number): OfficeEnding {
  if (loyalty <= 0) return 'fail'
  if (correct >= total) return 'gold'
  return 'normal'
}

const ENDING_CAPTION: Record<OfficeEnding, string> = {
  gold: '全科室起立撒花',
  fail: '工位已被 AI 顶岗',
  normal: '审完收工，准点下班',
}

interface DocumentDeskProps {
  question: WordCheckQuestion
  index: number
  total: number
  durationMs: number
  loyalty: number
  score: number
  combo: number
  docNo: string
  rivalBar?: { doneCount: number; total: number; score: number; done: boolean }
  onSubmit: (verdict: AnswerVerdict, selected: number[], remainingMs: number) => {
    correct: boolean
    label: string
    nextCombo: number
  }
  onAfterFeedback: () => void
}

/** 审核工位核心组件：红头文件纸张、点选/拖选字符、倒计时、盖章/放行与即时反馈。 */
function DocumentDesk({
  question,
  index,
  total,
  durationMs,
  loyalty,
  score,
  combo,
  docNo,
  rivalBar,
  onSubmit,
  onAfterFeedback,
}: DocumentDeskProps) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [remainingMs, setRemainingMs] = useState(durationMs)
  const [feedback, setFeedback] = useState<ActiveFeedback | null>(null)
  const [shaking, setShaking] = useState(false)

  const dragging = useRef<'add' | 'remove' | null>(null)
  const locked = useRef(false)
  const startAt = useRef(0)
  const feedbackTimer = useRef<number | undefined>(undefined)
  const fx = useOfficeFx()
  const deskRef = useRef<HTMLDivElement>(null)

  // 组件通过 key 切题重新挂载，此处只记录开题时间戳并在卸载时清定时器。
  useEffect(() => {
    startAt.current = performance.now()
    fx.docIn(durationMs)
    return () => {
      window.clearTimeout(feedbackTimer.current)
    }
  }, [fx, durationMs])

  useEffect(() => {
    fx.status({ loyalty, combo, index, total })
  }, [fx, loyalty, combo, index, total])

  // 3D 模式开局时把整块工位滚到吸顶导航下方，手机上一屏看全文件纸、桌面和按钮
  // （等两帧：开局后外壳标题会换行，先让它排完版再算位置）
  useEffect(() => {
    if (index !== 0 || typeof requestAnimationFrame !== 'function') return
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const office = deskRef.current?.closest('.wc-office[data-office="3d"]')
        if (office && typeof office.scrollIntoView === 'function') office.scrollIntoView({ block: 'start', behavior: 'smooth' })
      })
    })
    return () => cancelAnimationFrame(raf)
  }, [index])

  const commit = useCallback((verdict: AnswerVerdict) => {
    if (locked.current) return
    locked.current = true
    const elapsed = performance.now() - startAt.current
    const left = Math.max(0, durationMs - elapsed)

    if (verdict === 'stamp') playStamp()
    const outcome = onSubmit(verdict, [...selected].sort((a, b) => a - b), left)
    fx.verdict(verdict, outcome.correct)
    if (outcome.correct) {
      playGood(outcome.nextCombo)
    } else {
      playAlarm()
      setShaking(true)
    }

    const stampText = verdict === 'timeout'
      ? '超时'
      : verdict === 'stamp'
        ? (outcome.correct ? '违禁拦截' : '误杀警告')
        : (outcome.correct ? '准予放行' : '漏放警告')

    setFeedback({
      correct: outcome.correct,
      label: outcome.label,
      stampText,
      revealIndices: expectedIndexSet(question),
      tip: question.tip,
    })

    window.clearTimeout(feedbackTimer.current)
    feedbackTimer.current = window.setTimeout(() => {
      onAfterFeedback()
    }, FEEDBACK_MS)
  }, [durationMs, fx, onAfterFeedback, onSubmit, question, selected])

  // 3D 印章、放行键与 DOM 按钮走同一个 commit
  const canStamp = selected.size > 0 && !feedback
  useEffect(() => {
    fx.setActions({ canStamp, stamp: () => commit('stamp'), pass: () => commit('pass') })
  }, [fx, commit, canStamp])
  useEffect(() => () => fx.setActions(null), [fx])

  // 倒计时刷新与超时触发
  useEffect(() => {
    if (feedback) return
    const timer = window.setInterval(() => {
      const left = Math.max(0, durationMs - (performance.now() - startAt.current))
      setRemainingMs(left)
      if (left <= 0) {
        window.clearInterval(timer)
        commit('timeout')
      }
    }, 60)
    return () => window.clearInterval(timer)
  }, [commit, durationMs, feedback, question.id, index])

  // 结束拖选监听
  useEffect(() => {
    const up = () => { dragging.current = null }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  // 键盘快捷键：Enter 盖章（已选字时），Space / P 放行
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (locked.current) return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'Enter' && selected.size > 0) {
        event.preventDefault()
        commit('stamp')
      } else if (event.key === ' ' || event.key.toLowerCase() === 'p') {
        event.preventDefault()
        commit('pass')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [commit, selected.size])

  const applyChar = (charIndex: number, mode: 'add' | 'remove') => {
    if (locked.current) return
    setSelected((prev) => {
      const has = prev.has(charIndex)
      if ((mode === 'add' && has) || (mode === 'remove' && !has)) return prev
      const next = new Set(prev)
      if (mode === 'add') next.add(charIndex)
      else next.delete(charIndex)
      return next
    })
  }

  const ratio = Math.max(0, Math.min(1, remainingMs / durationMs))
  const urgent = ratio < 0.28 && !feedback

  return (
    <div ref={deskRef} className="wc-desk">
      <div className="wc-statusbar">
        <div className="wc-stat">
          <span>进度</span>
          <strong>{index + 1} / {total}</strong>
        </div>
        <div className="wc-stat wc-loyalty">
          <span>绩效 {loyalty}%</span>
          <div className="wc-meter" aria-label={`绩效 ${loyalty}%`}>
            <i style={{ width: `${Math.max(0, Math.min(100, loyalty))}%` }} data-low={loyalty <= 25 || undefined} />
          </div>
        </div>
        <div className="wc-stat">
          <span>得分</span>
          <strong>{score}</strong>
        </div>
      </div>

      {rivalBar && (
        <div className="wc-rival-bar" role="status">
          <span>对手进度：{rivalBar.doneCount}/{rivalBar.total}</span>
          <strong>{rivalBar.score} 分{rivalBar.done ? ' · 已完成' : ''}</strong>
        </div>
      )}

      <article className={`wc-paper${shaking ? ' wc-shake' : ''}`} aria-live="polite">
        <header className="wc-paper-head">
          <div className="wc-redhead">泡姆防误伤审核科</div>
          <div className="wc-docmeta">
            <span>某审〔2026〕{docNo}号</span>
            <span className="wc-cat-tag">待检稿件</span>
          </div>
        </header>
        <div className="wc-rule" />

        <div className="wc-chars" role="group" aria-label="点击或滑动圈选违禁字词">
          {[...question.text].map((ch, idx) => {
            const isPicked = selected.has(idx)
            const isReveal = Boolean(feedback && feedback.revealIndices.has(idx))
            return (
              <button
                key={idx}
                type="button"
                className={`wc-char${isPicked ? ' is-sel' : ''}${isReveal ? ' is-reveal' : ''}`}
                aria-pressed={isPicked}
                disabled={Boolean(feedback)}
                onPointerDown={(event) => {
                  event.preventDefault()
                  if (locked.current) return
                  const mode: 'add' | 'remove' = selected.has(idx) ? 'remove' : 'add'
                  dragging.current = mode
                  playTap()
                  applyChar(idx, mode)
                }}
                onPointerEnter={() => {
                  if (dragging.current) applyChar(idx, dragging.current)
                }}
              >
                {ch}
              </button>
            )
          })}
        </div>

        <div className="wc-paper-foot">
          <span className={`wc-feedback-line${feedback ? (feedback.correct ? ' is-ok' : ' is-bad') : ''}`}>
            {feedback
              ? `${feedback.label}${feedback.tip ? `（${feedback.tip}）` : ''}`
              : selected.size > 0
                ? `已圈选 ${selected.size} 字，点击下方「盖章拦截」`
                : '点选或拖选藏匿的违禁词后盖章；通篇清白按「清白放行」'}
          </span>
        </div>

        <div className="wc-timer" aria-hidden="true">
          <i style={{ width: `${Math.round(ratio * 100)}%` }} data-urgent={urgent || undefined} />
        </div>

        {combo >= 2 && (
          <div className={`wc-combo${combo >= 5 ? ' is-gold' : ''}`} aria-label={`连审 ${combo} 题`}>
            <b>×{combo}</b>
            <span>连审</span>
          </div>
        )}

        {feedback && (
          <div
            className={`wc-seal-overlay${feedback.correct ? ' is-ok' : ' is-bad'}`}
            aria-hidden="true"
          >
            {feedback.stampText}
          </div>
        )}
      </article>

      <div className="wc-controls">
        <button
          type="button"
          className="wc-btn-stamp"
          disabled={Boolean(feedback) || selected.size === 0}
          onClick={() => commit('stamp')}
        >
          盖章拦截
        </button>
        <button
          type="button"
          className="wc-btn-pass"
          disabled={Boolean(feedback)}
          onClick={() => commit('pass')}
        >
          清白放行
        </button>
        {selected.size > 0 && !feedback && (
          <button
            type="button"
            className="wc-btn-clear"
            onClick={() => setSelected(new Set())}
          >
            重选
          </button>
        )}
      </div>
    </div>
  )
}

interface CertResultProps {
  docNo: string
  score: number
  correct: number
  total: number
  loyalty: number
  maxCombo: number
  falseKills: number
  leaks: number
  records: readonly ReviewItem[]
  boardNotice?: string
  rivalSummary?: string
  onReplay?: () => void
}

/** 结算绩效鉴定书 + 本轮复盘 + 保存图片/复制文字。 */
function CertResult({
  docNo,
  score,
  correct,
  total,
  loyalty,
  maxCombo,
  falseKills,
  leaks,
  records,
  boardNotice,
  rivalSummary,
  onReplay,
}: CertResultProps) {
  const [showReview, setShowReview] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const fx = useOfficeFx()
  const certRef = useRef<HTMLElement>(null)
  const caption = ENDING_CAPTION[endingOf(loyalty, correct, total)]

  // 3D 模式：结算时把鉴定书滚到顶部，一屏截下「鉴定书 + 工位现场」方便分享
  useEffect(() => {
    const el = certRef.current
    if (!el?.closest('.wc-office[data-office="3d"]') || typeof el.scrollIntoView !== 'function') return
    el.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [])
  const rank = useMemo(
    () => evaluateRank({ correct, total, loyalty, falseKills, leaks }),
    [correct, total, loyalty, falseKills, leaks],
  )
  const highlight = useMemo(() => pickHighlight(records), [records])
  const cert: CertSummary = {
    docNo,
    rank,
    score,
    correct,
    total,
    loyalty,
    maxCombo,
    highlightText: highlight.text,
    highlightKeywords: highlight.keywords,
  }

  return (
    <div className="wc-end">
      <section ref={certRef} className="wc-cert" aria-label="审核员绩效鉴定书">
        <div className="wc-cert-head">泡姆防误伤审核科</div>
        <div className="wc-cert-sub">审 核 员 绩 效 鉴 定 书</div>
        <div className="wc-cert-no">某审〔2026〕{docNo}号</div>
        <div className="wc-rule" />
        <div className="wc-cert-label">鉴定结论</div>
        <h2 className="wc-cert-title">{rank.title}</h2>
        <p className="wc-cert-tag">{rank.tag}</p>
        <div className="wc-cert-stats">
          <span><b>{score}</b> 分</span>
          <span>答对 <b>{correct}/{total}</b></span>
          <span>连审 <b>×{maxCombo}</b></span>
          <span>绩效 <b>{loyalty}%</b></span>
        </div>
        {rivalSummary && <p className="wc-cert-rival">{rivalSummary}</p>}
        {highlight.text && (
          <div className="wc-cert-best">
            <span className="wc-cert-label">本轮最离谱跨词句</span>
            <p>「{highlight.text}」</p>
            {highlight.keywords.length > 0 && (
              <small>命中：{formatKeywords(highlight.keywords)}</small>
            )}
          </div>
        )}
        <div className="wc-cert-verdict-row">
          <p className="wc-cert-verdict">{rank.verdict}</p>
          <span className="wc-cert-seal">{rank.seal}</span>
        </div>
        {boardNotice && <p className="wc-cert-board" role="status">{boardNotice}</p>}
      </section>

      <div className="wc-end-stage" aria-hidden="true">
        <span className="wc-end-stage-caption">工位现场 · {caption}</span>
        <span className="wc-end-stage-mark">泡姆街机厅</span>
      </div>

      <div className="wc-end-actions">
        {onReplay && (
          <button type="button" className="wc-btn-stamp" onClick={onReplay}>再审一轮</button>
        )}
        <button type="button" className="wc-btn-ghost" onClick={() => setShowReview((v) => !v)}>
          {showReview ? '收起复盘' : `本轮复盘 (${records.length})`}
        </button>
        <button
          type="button"
          className="wc-btn-ghost"
          onClick={() => {
            const shot = fx.snapshot(960, 400)
            const ok = downloadCertImage(cert, shot ? { image: shot, caption } : null)
            setShareNote(ok ? '鉴定书已保存为图片' : '当前设备暂不支持图片导出')
          }}
        >
          保存鉴定书
        </button>
        <button
          type="button"
          className="wc-btn-ghost"
          onClick={() => {
            void navigator.clipboard?.writeText(certShareText(cert)).then(
              () => setShareNote('成绩文字已复制'),
              () => setShareNote('复制失败，请手动截图'),
            )
          }}
        >
          复制成绩
        </button>
      </div>
      {shareNote && <p className="wc-share-note" role="status">{shareNote}</p>}

      {showReview && (
        <ol className="wc-review-list" aria-label="本轮题目复盘">
          {records.map((rec, i) => (
            <li key={`${rec.question.id}-${i}`} data-ok={rec.correct || undefined}>
              <div className="wc-review-top">
                <span className="wc-review-cat">{rec.question.category}</span>
                <span className={rec.correct ? 'is-ok' : 'is-bad'}>
                  {rec.label}{rec.points > 0 ? ` +${rec.points}` : ''}
                </span>
              </div>
              <HighlightedSentence question={rec.question} />
              {rec.question.tip && <small className="wc-review-tip">{rec.question.tip}</small>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function buildSoloRound(): { deck: WordCheckQuestion[]; docNo: string } {
  const seed = (Date.now() ^ Math.floor(Math.random() * 1_000_000)) >>> 0
  const deck = buildDeck(seed, {
    rounds: ROUND_SIZE,
    recentIds: readIds(RECENT_KEY),
    solvedIds: readIds(SOLVED_KEY),
  })
  const recent = [...readIds(RECENT_KEY), ...deck.map((q) => q.id)].slice(-60)
  writeIds(RECENT_KEY, recent)
  return { deck, docNo: String(1000 + (seed % 9000)) }
}

/** 单人冲榜模式组件（挂在 SoloShell 中；重开时由外层换 key 触发全新挂载）。 */
export function WordCheckSolo({
  autoStart = false,
  onHud,
  onFinish,
}: {
  autoStart?: boolean
  onHud: (text: string) => void
  onFinish: (score: number) => Promise<string>
}) {
  const [initial] = useState(() => (autoStart ? buildSoloRound() : null))
  const [phase, setPhase] = useState<'intro' | 'playing' | 'done'>(initial ? 'playing' : 'intro')
  const [deck, setDeck] = useState<WordCheckQuestion[]>(() => initial?.deck ?? [])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [loyalty, setLoyalty] = useState(INITIAL_LOYALTY)
  const [combo, setCombo] = useState(0)
  const [maxCombo, setMaxCombo] = useState(0)
  const [falseKills, setFalseKills] = useState(0)
  const [leaks, setLeaks] = useState(0)
  const [records, setRecords] = useState<ReviewItem[]>([])
  const [docNo, setDocNo] = useState(() => initial?.docNo ?? '0404')
  const [boardNotice, setBoardNotice] = useState('')

  const stateRef = useRef({
    score: 0,
    loyalty: INITIAL_LOYALTY,
    combo: 0,
    index: 0,
    total: initial?.deck.length ?? ROUND_SIZE,
  })
  const submittedScore = useRef(false)

  const startRound = useCallback(() => {
    const next = buildSoloRound()
    stateRef.current = { score: 0, loyalty: INITIAL_LOYALTY, combo: 0, index: 0, total: next.deck.length }
    submittedScore.current = false
    setDeck(next.deck)
    setIndex(0)
    setScore(0)
    setCorrect(0)
    setLoyalty(INITIAL_LOYALTY)
    setCombo(0)
    setMaxCombo(0)
    setFalseKills(0)
    setLeaks(0)
    setRecords([])
    setBoardNotice('')
    setDocNo(next.docNo)
    setPhase('playing')
  }, [])

  useEffect(() => {
    if (phase === 'intro') {
      onHud('等待打卡 · 每轮 10 份文件')
    } else if (phase === 'playing') {
      onHud(`第 ${Math.min(index + 1, deck.length)}/${deck.length} 份 · ${score} 分 · 绩效 ${loyalty}%`)
    } else {
      onHud(`本轮结束 · ${score} 分 · 答对 ${correct}/${deck.length}`)
    }
  }, [phase, index, deck.length, score, loyalty, correct, onHud])

  const finishRound = useCallback((finalScore: number) => {
    setPhase('done')
    if (submittedScore.current || finalScore <= 0) return
    submittedScore.current = true
    void onFinish(finalScore).then((msg) => setBoardNotice(msg))
  }, [onFinish])

  const handleSubmit = useCallback((verdict: AnswerVerdict, selected: number[], remainingMs: number) => {
    const q = deck[stateRef.current.index]
    const judged = judgeAnswer(q, verdict, selected)
    const duration = questionDurationMs(stateRef.current.index)
    const nextCombo = judged.correct ? stateRef.current.combo + 1 : 0
    const pts = scoreAnswer({
      correct: judged.correct,
      remainingRatio: duration > 0 ? remainingMs / duration : 0,
      combo: nextCombo,
      difficulty: q.difficulty,
    })
    const nextScore = stateRef.current.score + pts
    const nextLoyalty = judged.correct
      ? stateRef.current.loyalty
      : Math.max(0, stateRef.current.loyalty - PENALTY_WRONG)

    stateRef.current = {
      ...stateRef.current,
      score: nextScore,
      loyalty: nextLoyalty,
      combo: nextCombo,
    }

    setScore(nextScore)
    setLoyalty(nextLoyalty)
    setCombo(nextCombo)
    setMaxCombo((prev) => Math.max(prev, nextCombo))
    if (judged.correct) {
      setCorrect((prev) => prev + 1)
      const solved = new Set(readIds(SOLVED_KEY))
      solved.add(q.id)
      writeIds(SOLVED_KEY, [...solved].slice(-200))
    } else {
      if (judged.kind === 'false_kill') setFalseKills((prev) => prev + 1)
      if (judged.kind === 'leak' || judged.kind === 'timeout') setLeaks((prev) => prev + 1)
    }
    setRecords((prev) => [...prev, { question: q, verdict, correct: judged.correct, kind: judged.kind, label: judged.label, points: pts }])

    return { correct: judged.correct, label: judged.label, nextCombo }
  }, [deck])

  const handleNext = useCallback(() => {
    const nextIdx = stateRef.current.index + 1
    if (stateRef.current.loyalty <= 0 || nextIdx >= stateRef.current.total) {
      finishRound(stateRef.current.score)
      return
    }
    stateRef.current.index = nextIdx
    setIndex(nextIdx)
  }, [finishRound])

  if (phase === 'intro') {
    return (
      <OfficeStage>
      <OfficeCue cue="idle" />
      <section className="wc-card wc-intro" aria-label="防误伤审核科上班须知">
        <div className="wc-dept">泡姆 · 第四防误伤审核科</div>
        <h2>今天也要抓出离谱跨词</h2>
        <div className="wc-rules">
          <p><b>查</b>正常句子里可能因为跨词断句撞出违禁词（如「细<b>微信</b>息」「油<b>炸弹</b>牙」），点选或拖选所有违禁字再按「盖章拦截」。</p>
          <p><b>放</b>通篇清白无违禁词，果断按「清白放行」。</p>
          <p><b>惩</b>误杀、漏放或超时扣 25% 绩效，绩效归零即移交复训；审完计分自动冲榜！</p>
        </div>
        <button type="button" className="wc-btn-stamp wc-start-btn" onClick={startRound}>上班打卡</button>
      </section>
      </OfficeStage>
    )
  }

  if (phase === 'done') {
    return (
      <OfficeStage>
      <OfficeCue cue={endingOf(loyalty, correct, deck.length)} />
      <section className="wc-card">
        <CertResult
          docNo={docNo}
          score={score}
          correct={correct}
          total={deck.length}
          loyalty={loyalty}
          maxCombo={maxCombo}
          falseKills={falseKills}
          leaks={leaks}
          records={records}
          boardNotice={boardNotice}
          onReplay={startRound}
        />
      </section>
      </OfficeStage>
    )
  }

  const current = deck[index]
  if (!current) return <OfficeStage>{null}</OfficeStage>

  return (
    <OfficeStage>
    <section className="wc-card">
      <DocumentDesk
        key={`${current.id}-${index}`}
        question={current}
        index={index}
        total={deck.length}
        durationMs={questionDurationMs(index)}
        loyalty={loyalty}
        score={score}
        combo={combo}
        docNo={docNo}
        onSubmit={handleSubmit}
        onAfterFeedback={handleNext}
      />
    </section>
    </OfficeStage>
  )
}

/** 双人同题竞速联机视图（挂在 OnlineShell / InlineGame 中）。 */
export function WordCheckView({ context, state }: ReactGameProps) {
  const view = state.snapshot.view as OnlineViewState | null
  const seat = state.snapshot.seat
  const result = state.snapshot.result
  const pendingAction = useRef<{
    type: 'answer'
    index: number
    verdict: AnswerVerdict
    selected: number[]
    remainingMs: number
  } | null>(null)
  const docNo = useMemo(() => String(2000 + ((view?.total ?? 10) * 137) % 7999), [view?.total])

  useEffect(() => {
    if (!view) {
      context.setHud('防误伤审核科 · 正在分发文件')
      return
    }
    if (result.over) {
      const outcome = result.winner === null
        ? '双方平手'
        : result.winner === seat ? '你赢下了本轮审核竞速！' : '对手赢下了本轮审核竞速'
      context.setHud(`${outcome} · ${view.score} vs ${view.rival.score}`)
      return
    }
    if (view.done) {
      context.setHud(`已完成 (${view.score} 分) · 等待对手审完 (${view.rival.doneCount}/${view.rival.total})`)
      return
    }
    context.setHud(`第 ${view.index + 1}/${view.total} 份 · ${view.score} 分 · 对手 ${view.rival.score} 分`)
  }, [view, result.over, result.winner, seat, context])

  if (!view) {
    return <OfficeStage><section className="wc-card">正在分发本轮待检文件…</section></OfficeStage>
  }

  const activeQuestion = view.current
  if (!view.done && activeQuestion) {
    return (
      <OfficeStage>
      <section className="wc-card" aria-label="防误伤审核科联机竞速">
        <DocumentDesk
          key={`${activeQuestion.id}-${view.index}`}
          question={activeQuestion}
          index={view.index}
          total={view.total}
          durationMs={view.durationMs}
          loyalty={view.loyalty}
          score={view.score}
          combo={view.combo}
          docNo={docNo}
          rivalBar={view.rival}
          onSubmit={(verdict, selected, remainingMs) => {
            const judged = judgeAnswer(activeQuestion, verdict, selected)
            const nextCombo = judged.correct ? view.combo + 1 : 0
            pendingAction.current = {
              type: 'answer',
              index: view.index,
              verdict,
              selected,
              remainingMs: Math.round(remainingMs),
            }
            return { correct: judged.correct, label: judged.label, nextCombo }
          }}
          onAfterFeedback={() => {
            const action = pendingAction.current
            pendingAction.current = null
            if (action) context.send(action)
          }}
        />
      </section>
      </OfficeStage>
    )
  }

  const rivalSummary = result.over
    ? result.winner === null
      ? `双方打平：你 ${view.score} 分 vs 对手 ${view.rival.score} 分`
      : result.winner === seat
        ? `竞速获胜：你 ${view.score} 分 vs 对手 ${view.rival.score} 分`
        : `惜败对手：你 ${view.score} 分 vs 对手 ${view.rival.score} 分`
    : `你已完成全部审核，等待对手提交（对手进度 ${view.rival.doneCount}/${view.rival.total} · ${view.rival.score} 分）…`

  return (
    <OfficeStage>
    <OfficeCue cue={result.over ? endingOf(view.loyalty, view.correct, view.total) : null} />
    <section className="wc-card" aria-label="防误伤审核科联机结算">
      <CertResult
        docNo={docNo}
        score={view.score}
        correct={view.correct}
        total={view.total}
        loyalty={view.loyalty}
        maxCombo={view.maxCombo}
        falseKills={view.falseKills}
        leaks={view.leaks}
        records={view.records}
        rivalSummary={rivalSummary}
      />
    </section>
    </OfficeStage>
  )
}
