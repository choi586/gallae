import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isIntroScene } from '../intro'
import type { Branch, Button } from '../types'
import { CHAR_MS, SceneView } from './SceneView'

export type Cursor = { sceneId: string; line: number; atEnd: boolean }

// start가 바뀌면 그 자리로 옮겨 간다. 편집기는 고치는 장면과 대사를 start로 넘긴다.
export function Player({
  branch,
  start,
  onScene,
  restartLabel = '처음부터 다시',
  restartTo,
  choiceState,
  full,
  hud,
}: {
  branch: Branch
  start: Cursor
  onScene?: (sceneId: string) => void
  restartLabel?: string
  restartTo?: string // 다시 시작할 장면. 없으면 첫 장면
  // 모둠 작품에서 선택지에 붙이는 표시: ‘만드는 중’, 이미 본 분기
  choiceState?: (button: Button) => { note?: string; seen?: boolean } | null
  full?: boolean // 화면을 가득 채우고 위에 단추 줄을 둔다
  hud?: ReactNode // 단추 줄 왼쪽에 넣을 것
}) {
  const [cur, setCur] = useState<Cursor>(start)
  useEffect(() => {
    setCur(start)
  }, [start.sceneId, start.line, start.atEnd]) // eslint-disable-line react-hooks/exhaustive-deps

  const scene = branch.scenes.find((s) => s.id === cur.sceneId) ?? branch.scenes[0]
  const lines = scene.lines.filter((l) => l.text.trim())
  const lineIdx = Math.min(cur.line, lines.length - 1)
  const line = lineIdx >= 0 ? lines[lineIdx] : null
  const atEnd = cur.atEnd || lines.length === 0
  const lineKey = `${scene.id}:${lineIdx}:${line?.text ?? ''}`

  const [typing, setTyping] = useState(true)
  const [auto, setAuto] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const log = useRef<{ key: string; speaker: string; text: string }[]>([])

  useEffect(() => {
    if (!line) return
    if (log.current[log.current.length - 1]?.key !== lineKey) {
      log.current = [...log.current.slice(-199), { key: lineKey, speaker: line.speaker.trim(), text: line.text }]
    }
    if (!full) return setTyping(false) // 편집기 미리보기에서는 글을 바로 보여 준다
    setTyping(true)
    const t = setTimeout(() => setTyping(false), [...line.text].length * CHAR_MS + 250)
    return () => clearTimeout(t)
  }, [lineKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (sceneId: string) => {
    setCur({ sceneId, line: 0, atEnd: false })
    onScene?.(sceneId)
  }

  const ids = new Set(branch.scenes.map((s) => s.id))
  const next = scene.next && ids.has(scene.next) ? scene.next : null

  const advance = () => {
    if (atEnd) return
    if (typing) return setTyping(false)
    if (lineIdx < lines.length - 1) setCur({ ...cur, line: lineIdx + 1 })
    else if (next) go(next)
    else setCur({ ...cur, atEnd: true })
  }

  // 자동 넘김: 글이 다 나온 뒤 글 길이만큼 기다렸다가 넘긴다. 선택지에서는 멈춘다.
  useEffect(() => {
    if (!auto || typing || atEnd || logOpen || !line) return
    const t = setTimeout(advance, 1400 + [...line.text].length * 60)
    return () => clearTimeout(t)
  }, [auto, typing, atEnd, logOpen, lineKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const home = restartTo && ids.has(restartTo) ? restartTo : branch.scenes[0].id
  const restart = (
    <button className="stage-restart" onClick={() => go(home)}>
      {restartLabel}
    </button>
  )
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()

  return (
    <SceneView scene={scene} line={atEnd ? null : line} onClick={advance} typing={full ? typing : undefined} full={full}>
      {!atEnd && line && !typing && <div className="stage-next">▾</div>}

      {full && (
        <div className="stage-hud" onClick={stop}>
          {hud}
          <span className="stage-hud-gap" />
          {isIntroScene(scene.id) && home !== scene.id && (
            <button onClick={() => go(home)}>앞부분 건너뛰기</button>
          )}
          <button onClick={() => setLogOpen(true)}>지난 글</button>
          <button className={auto ? 'on' : ''} onClick={() => setAuto(!auto)} aria-pressed={auto}>
            자동
          </button>
        </div>
      )}

      {atEnd && (
        <div className="stage-overlay" onClick={stop}>
          {scene.is_ending ? (
            <>
              <div className="stage-ending-label">결말</div>
              <div className="stage-ending-title">{scene.title.trim() || '제목 없는 결말'}</div>
              {restart}
            </>
          ) : scene.buttons.length ? (
            scene.buttons.map((b, i) => {
              const ok = !!b.target_scene_id && ids.has(b.target_scene_id)
              const state = choiceState?.(b)
              return (
                <button
                  key={i}
                  className={`stage-choice${state?.seen ? ' seen' : ''}`}
                  disabled={!ok}
                  onClick={() => ok && go(b.target_scene_id!)}
                >
                  {state?.seen && <span className="stage-choice-note">✓ </span>}
                  {b.label.trim() || '(문구 없음)'}
                  {!ok && <span className="stage-choice-note"> · {state?.note ?? '연결 안 됨'}</span>}
                </button>
              )
            })
          ) : (
            <>
              <div className="stage-ending-label">이어지는 장면이 없어요</div>
              {restart}
            </>
          )}
        </div>
      )}

      {logOpen && (
        <div className="stage-log" onClick={(e) => (stop(e), setLogOpen(false))}>
          <div className="stage-log-box" onClick={stop}>
            <div className="stage-log-head">
              <strong>지난 글</strong>
              <button onClick={() => setLogOpen(false)}>닫기</button>
            </div>
            <div className="stage-log-list" ref={(el) => void (el && (el.scrollTop = el.scrollHeight))}>
              {log.current.map((l, i) => (
                <p key={i}>
                  {l.speaker && <b>{l.speaker}</b>}
                  {l.text}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}
    </SceneView>
  )
}
