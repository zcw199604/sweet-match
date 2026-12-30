import type { Color } from './engine.ts'
import cover from '../../art/covers/quicktap.webp'

export function Shapes({ color, boss = false }: { color: Color | null; boss?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      {boss ? <path d="M11 4h10l-1.5 6h-7zM13 12h6l3 10-6 6-6-6z" />
        : color === 'red' ? <circle cx="16" cy="16" r="9.5" />
          : color === 'yellow' ? <path d="M15 6a1.2 1.2 0 0 1 2 0l10 17a1.2 1.2 0 0 1-1 2H6a1.2 1.2 0 0 1-1-2z" />
            : color === 'green' ? <rect x="7" y="7" width="18" height="18" rx="2.5" />
              : color === 'blue' ? <path d="M14.8 5.7a1.7 1.7 0 0 1 2.4 0l9.1 9.1a1.7 1.7 0 0 1 0 2.4l-9.1 9.1a1.7 1.7 0 0 1-2.4 0l-9.1-9.1a1.7 1.7 0 0 1 0-2.4z" />
                : <>
                  <circle cx="9" cy="9" r="5" fill="#f2605c" />
                  <path d="m23 3 6 11H17z" fill="#f3b43c" />
                  <rect x="4" y="18" width="10" height="10" rx="1.5" fill="#22b397" />
                  <path d="m23 17 6 6-6 6-6-6z" fill="#6f7df5" />
                </>}
    </svg>
  )
}

export function QuickTapIntro({ illustrated, sound, showEsc, onStart, onSound }: {
  illustrated: boolean; sound: boolean; showEsc: boolean; onStart: () => void; onSound: () => void
}) {
  return (
    <div className="qt-intro">
      <div className="qt-intro-cover">
        <img src={cover} width="640" height="427" alt="手指灵敏度脑力训练器" />
      </div>
      <div className="qt-intro-copy">
        <header>
          <h2>点击方块，连击成串</h2>
          <p>30 秒的手指与大脑锻炼</p>
        </header>
        <ul className="qt-samples">
          <li><i className="qt-tile" data-qt-color="red">{!illustrated && <Shapes color="red" />}</i>同色成串</li>
          <li><i className="qt-tile qt-rainbow">{!illustrated && <Shapes color={null} />}</i>彩虹百搭</li>
          <li><i className="qt-tile qt-boss">{!illustrated && <Shapes color={null} boss />}</i>别点老板</li>
        </ul>
        <p className="qt-intro-sprint">最后 5 秒，得分双倍</p>
        <div className="qt-actions">
          <button type="button" className="qt-primary" onClick={onStart}>开始训练</button>
          <button type="button" aria-pressed={sound} onClick={onSound}>声音{sound ? '开' : '关'}</button>
        </div>
        {showEsc && <p className="qt-esc">老板来了？连按两下 Esc</p>}
      </div>
    </div>
  )
}
