import { useMemo, useState } from 'react'
import { checkBranch } from '../check'
import type { StudentSession } from '../session'
import { useBranch } from '../store'
import { Editor } from './Editor'
import { Player, type Cursor } from './Player'

const SAVE_TEXT = { saved: '저장됨', saving: '저장 중…', offline: '연결 끊김', error: '저장하지 못했어요' } as const

// 학생의 편집·플레이 화면
export function Workspace({ session, onLeave, onBack }: { session: StudentSession; onLeave: () => void; onBack: () => void }) {
  const { branch, room, saveState, loadError, message, reload, flushNow, updateScene, addScene, deleteScene } = useBranch(
    session,
    onLeave,
  )
  const [mode, setMode] = useState<'edit' | 'play'>('edit')
  const [pane, setPane] = useState<'form' | 'preview'>('form') // 좁은 화면에서만 쓴다
  const [cursor, setCursor] = useState<Cursor>({ sceneId: '', line: 0, atEnd: false })
  const [playKey, setPlayKey] = useState(0)
  const [showInfo, setShowInfo] = useState(false)
  const problems = useMemo(() => (branch ? checkBranch(branch) : []), [branch])

  if (!branch) {
    return (
      <div className="center-page">
        {loadError ? (
          <div className="card">
            <p className="error">{loadError}</p>
            <button className="btn primary" onClick={reload}>
              다시 불러오기
            </button>
            <button className="btn" onClick={onBack}>
              ← 모둠으로
            </button>
          </div>
        ) : (
          <p className="hint">불러오는 중…</p>
        )}
      </div>
    )
  }

  const selectedId = branch.scenes.some((s) => s.id === cursor.sceneId) ? cursor.sceneId : branch.scenes[0].id
  const startCursor: Cursor = { sceneId: branch.scenes[0].id, line: 0, atEnd: false }

  return (
    <div className="app">
      <header className="top">
        <button
          className="btn small"
          onClick={async () => {
            await flushNow()
            onBack()
          }}
        >
          ← 모둠
        </button>
        <nav className="seg" aria-label="화면">
          <button className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>
            편집
          </button>
          <button
            className={mode === 'play' ? 'on' : ''}
            onClick={() => {
              setPlayKey((k) => k + 1)
              setMode('play')
            }}
          >
            플레이
          </button>
        </nav>
        <span className={`save ${saveState}`} role="status">
          {SAVE_TEXT[saveState]}
        </span>
        <button className="btn small who" onClick={() => setShowInfo((v) => !v)} aria-expanded={showInfo}>
          {session.student.group_name} · {session.student.nickname}
        </button>
      </header>

      {showInfo && (
        <div className="info-bar">
          <span>
            {room?.title} · 방 코드 <b>{session.code}</b> · 이어하기 번호 <b>{session.resume_code}</b>
          </span>
          <span className="hint">기기가 바뀌면 별명과 이어하기 번호로 다시 들어와요.</span>
          <button
            className="btn small"
            onClick={() => {
              if (saveState !== 'saved' && !confirm('아직 저장되지 않은 내용이 있어요. 그래도 나갈까요?')) return
              onLeave()
            }}
          >
            나가기
          </button>
        </div>
      )}
      {room?.locked && <div className="info-bar warn">선생님이 편집을 잠갔어요. 지금 고친 내용은 저장되지 않아요.</div>}
      {saveState === 'offline' && (
        <div className="info-bar warn">인터넷 연결이 끊겼어요. 쓴 내용은 이 기기에 두었다가 다시 연결되면 저장해요.</div>
      )}
      {saveState === 'error' && message && !room?.locked && <div className="info-bar warn">{message}</div>}

      {mode === 'edit' ? (
        <>
          <nav className="seg pane-tabs" aria-label="편집과 미리보기">
            <button className={pane === 'form' ? 'on' : ''} onClick={() => setPane('form')}>
              편집
            </button>
            <button className={pane === 'preview' ? 'on' : ''} onClick={() => setPane('preview')}>
              미리보기
            </button>
          </nav>
          <main className={`work show-${pane}`}>
            <div className="work-form">
              <Editor
                branch={branch}
                selectedId={selectedId}
                problems={problems}
                onCursor={setCursor}
                updateScene={updateScene}
                addScene={addScene}
                deleteScene={deleteScene}
              />
            </div>
            <div className="work-preview">
              <Player
                branch={branch}
                start={{ ...cursor, sceneId: selectedId }}
                onScene={(id) => setCursor({ sceneId: id, line: 0, atEnd: false })}
              />
              <p className="hint">화면을 누르면 다음 대사로 넘어가요.</p>
            </div>
          </main>
        </>
      ) : (
        <main className="play">
          <div className="play-stage">
            <Player key={playKey} branch={branch} start={startCursor} />
          </div>
          {problems.length > 0 && (
            <p className="hint">점검할 곳이 {problems.length}개 있어요. 편집 화면 아래 ‘점검’에서 볼 수 있어요.</p>
          )}
        </main>
      )}
    </div>
  )
}
