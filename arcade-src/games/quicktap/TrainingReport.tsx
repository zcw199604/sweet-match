import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { decodeArt, tallUrl } from './art.ts'
import { Shapes } from './QuickTapIntro.tsx'
import { downloadReport, REPORT_BRAND, REPORT_GAME, REPORT_NOTE, REPORT_TITLE, reportMetrics, reportStats, shareText, type Report } from './share.ts'

const motionQuery = '(prefers-reduced-motion: reduce)'

function subscribeMotion(onChange: () => void) {
  const media = window.matchMedia?.(motionQuery)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}

function Score({ score }: { score: number }) {
  const reduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia?.(motionQuery).matches ?? false)
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (reduced || score === 0) return
    const start = performance.now()
    let frame = requestAnimationFrame(function animate(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / 600))
      setDisplay(Math.round(score * (1 - (1 - progress) ** 3)))
      if (progress < 1) frame = requestAnimationFrame(animate)
    })
    return () => cancelAnimationFrame(frame)
  }, [reduced, score])

  return (
    <p className="qt-total">
      <span className="qt-score-final">{score} 分</span>
      <span aria-hidden="true"><strong>{reduced ? score : display}</strong> 分</span>
    </p>
  )
}

export function TrainingReport({ report, rank, atlas, onRestart }: {
  report: Report; rank: string; atlas: HTMLImageElement | null; onRestart: () => void
}) {
  const [status, setStatus] = useState('')
  const scene = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    let cancelled = false
    void decodeArt(tallUrl).then((image) => {
      if (!cancelled) scene.current = image
    })
    return () => { cancelled = true }
  }, [])

  async function copyScore() {
    try {
      await navigator.clipboard.writeText(shareText(report, rank))
      setStatus('已复制成绩')
    } catch {
      setStatus('复制失败，请手动截图')
    }
  }

  return (
    <>
      <section className="qt-report" aria-label={REPORT_TITLE}>
        <header className="qt-report-heading">
          <div className="qt-report-decoration" aria-hidden="true">
            <i className="qt-tile" data-qt-color="red">{!atlas && <Shapes color="red" />}</i>
          </div>
          <div>
            <h2>{REPORT_GAME}</h2>
            <p className="qt-report-subtitle">{REPORT_TITLE}</p>
          </div>
          <div className="qt-report-decoration" aria-hidden="true">
            <i className="qt-tile" data-qt-color="blue">{!atlas && <Shapes color="blue" />}</i>
          </div>
        </header>
        <strong className="qt-title">{report.title}</strong>
        <Score score={report.score} />
        <p>{report.comment}</p>
        <div className="qt-metrics">
          {reportMetrics(report).map(([label, value]) => (
            <div key={label}>
              <span>{label}<b>{value}</b></span>
              <div className="qt-meter" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
                <i style={{ width: `${value}%` }} />
              </div>
            </div>
          ))}
        </div>
        <dl className="qt-stats">
          {reportStats(report).map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <p className="qt-rank" role="status">{rank}</p>
        <footer>{REPORT_BRAND}<small>{REPORT_NOTE}</small></footer>
      </section>
      <div className="qt-actions">
        <button type="button" className="qt-primary" onClick={onRestart}>再来一局</button>
        <button type="button" onClick={() => {
          setStatus(downloadReport(report, rank, scene.current, atlas) ? '' : '保存失败，请手动截图')
        }}>保存图片</button>
        <button type="button" onClick={() => void copyScore()}>复制成绩</button>
      </div>
      {status && <p className="qt-share-status" role="status">{status}</p>}
    </>
  )
}

