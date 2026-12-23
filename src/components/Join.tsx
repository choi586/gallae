import { useState } from 'react'
import { call, errorText } from '../api'
import type { StudentSession } from '../session'

type Group = { id: string; name: string; members: number; full: boolean }

// 학생 입장: 방 코드 → 별명과 모둠 → 이어하기 번호 안내
export function Join({ onJoined }: { onJoined: (s: StudentSession) => void }) {
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('code')?.replace(/\D/g, '').slice(0, 6) ?? '')
  const [room, setRoom] = useState<{ title: string; groups: Group[] } | null>(null)
  const [mode, setMode] = useState<'new' | 'resume'>('new')
  const [nickname, setNickname] = useState('')
  const [groupId, setGroupId] = useState('')
  const [resumeCode, setResumeCode] = useState('')
  const [joined, setJoined] = useState<StudentSession | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    }
    setBusy(false)
  }

  const findRoom = () =>
    run(async () => {
      setRoom(await call('roomInfo', { code }))
    })

  const enter = () =>
    run(async () => {
      if (mode === 'new') {
        const res = await call('join', { code, nickname, group_id: groupId })
        setJoined({ ...res, code }) // 이어하기 번호를 보여 준 뒤 들어간다.
      } else {
        const res = await call('resume', { code, nickname, resume_code: resumeCode })
        onJoined({ ...res, code })
      }
    })

  if (joined) {
    return (
      <div className="center-page">
        <div className="card">
          <h1>이어하기 번호</h1>
          <p className="big-code">{joined.resume_code}</p>
          <p>
            기기가 바뀌면 별명 <b>{joined.student.nickname}</b>과 이 번호로 다시 들어와요. 적어 두세요.
          </p>
          <button className="btn primary" onClick={() => onJoined(joined)}>
            적었어요, 시작하기
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="center-page">
      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault()
          if (busy) return
          void (room ? enter() : findRoom())
        }}
      >
        <h1>갈래</h1>
        {!room ? (
          <>
            <label className="field">
              <span>방 코드 (숫자 6자리)</span>
              <input
                className="code-input"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </label>
            <button className="btn primary" disabled={busy || code.length !== 6}>
              다음
            </button>
          </>
        ) : (
          <>
            <p className="room-title">
              {room.title}
              <button type="button" className="link" onClick={() => setRoom(null)}>
                방 코드 바꾸기
              </button>
            </p>
            <div className="seg" role="group" aria-label="입장 방법">
              <button type="button" className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
                처음 들어와요
              </button>
              <button type="button" className={mode === 'resume' ? 'on' : ''} onClick={() => setMode('resume')}>
                이어하기
              </button>
            </div>
            <label className="field">
              <span>별명</span>
              <input value={nickname} maxLength={10} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />
            </label>
            {mode === 'new' ? (
              <>
                <p className="hint">실명 대신 별명을 쓰세요.</p>
                <div className="field">
                  <span>모둠</span>
                  <div className="group-grid">
                    {room.groups.map((g) => (
                      <button
                        type="button"
                        key={g.id}
                        disabled={g.full}
                        className={`group-btn${groupId === g.id ? ' on' : ''}`}
                        onClick={() => setGroupId(g.id)}
                      >
                        {g.name}
                        <small>{g.full ? '가득 참' : `${g.members}명`}</small>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <label className="field">
                <span>이어하기 번호 (숫자 4자리)</span>
                <input
                  className="code-input"
                  inputMode="numeric"
                  autoComplete="off"
                  value={resumeCode}
                  onChange={(e) => setResumeCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              </label>
            )}
            <button
              className="btn primary"
              disabled={busy || !nickname.trim() || (mode === 'new' ? !groupId : resumeCode.length !== 4)}
            >
              들어가기
            </button>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  )
}
