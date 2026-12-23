import { useEffect, useState } from 'react'
import { ApiError, call, errorText } from '../api'
import type { StudentSession } from '../session'
import { LIMITS, type Scene } from '../types'
import { findIntro } from '../intro'
import { IntroPlay } from './IntroPlay'
import { Player } from './Player'

type Choice = {
  id: string
  label: string
  reason: string
  created_by: string | null
  claimed_by: string | null
  mine: boolean
  can_delete: boolean
  scenes: number
  ready: boolean
}
type Member = { id: string; nickname: string; choice: string | null; scenes: number; saved_at: string | null }
type GroupData = {
  room: { title: string; common_scene: Scene; locked: boolean; intro?: string | null }
  group_name: string
  me: string
  choices: Choice[]
  members: Member[]
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''

// 모둠 화면: 공통 장면 읽기, 선택지와 이유 올리기, 선택지 하나 맡기, 모둠원 진행 상태
export function Group({
  session,
  onEdit,
  onStory,
  onLeave,
}: {
  session: StudentSession
  onEdit: () => void
  onStory: () => void
  onLeave: () => void
}) {
  const auth = { student: session.token }
  const [data, setData] = useState<GroupData | null>(null)
  const [label, setLabel] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [showIntro, setShowIntro] = useState(false)
  const [error, setError] = useState('')
  const [showInfo, setShowInfo] = useState(false)

  const load = async () => {
    try {
      setData(await call('getGroup', {}, auth))
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onLeave()
      if (!data) setError(errorText(e))
    }
  }

  // 모둠 화면은 5초마다 조회한다.
  useEffect(() => {
    void load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onLeave()
      setError(errorText(e))
    }
    await load()
    setBusy(false)
  }

  if (!data) {
    return <div className="center-page">{error ? <p className="error">{error}</p> : <p className="hint">불러오는 중…</p>}</div>
  }

  const mine = data.choices.find((c) => c.mine)
  const common = { ...data.room.common_scene, is_ending: false, buttons: [] }
  const intro = findIntro(data.room.intro)

  return (
    <div className="app">
      {intro && showIntro && <IntroPlay intro={intro} common={common} onClose={() => setShowIntro(false)} />}
      <header className="top">
        <h1>갈래</h1>
        <span className="tag">{data.group_name}</span>
        <button className="btn small push who" onClick={() => setShowInfo((v) => !v)} aria-expanded={showInfo}>
          {session.student.nickname}
        </button>
      </header>
      {showInfo && (
        <div className="info-bar">
          <span>
            {data.room.title} · 방 코드 <b>{session.code}</b> · 이어하기 번호 <b>{session.resume_code}</b>
          </span>
          <span className="hint">기기가 바뀌면 별명과 이어하기 번호로 다시 들어와요.</span>
          <button className="btn small" onClick={onLeave}>
            나가기
          </button>
        </div>
      )}

      {data.room.locked && <div className="info-bar warn">선생님이 편집을 잠갔어요. 지금은 볼 수만 있어요.</div>}

      <main className="page wide group-page">
        <div className="editor">
          <section className="panel">
            <div className="panel-head">
              <h2>공통 장면</h2>
              {intro && (
                <button className="btn small" onClick={() => setShowIntro(true)}>
                  앞부분부터 보기
                </button>
              )}
            </div>
            <Player branch={{ scenes: [common] }} start={{ sceneId: common.id, line: 0, atEnd: false }} restartLabel="처음부터 다시 읽기" />
            <p className="hint">화면을 눌러 끝까지 읽고, 그다음에 어떻게 할지 모둠에서 이야기해요.</p>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>모둠원</h2>
              <span className="count">{data.members.length}명</span>
            </div>
            <ul className="student-list">
              {data.members.map((m) => (
                <li key={m.id}>
                  <b>
                    {m.nickname}
                    {m.id === data.me && ' (나)'}
                  </b>
                  <span className="hint">
                    {m.choice !== null ? `‘${m.choice}’ · 장면 ${m.scenes}개${m.saved_at ? ` · 저장 ${time(m.saved_at)}` : ''}` : '아직 맡은 선택지 없음'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="editor">
          <section className="panel">
            <div className="panel-head">
              <h2>선택지</h2>
              <span className="count">
                {data.choices.length}/{LIMITS.groupChoices}
              </span>
            </div>
            {data.choices.length === 0 ? (
              <p className="hint">아직 없어요. 공통 장면 다음에 할 수 있는 일을 올려 보세요.</p>
            ) : (
              <ul className="choice-list">
                {data.choices.map((c) => (
                  <li key={c.id} className={`choice-card${c.mine ? ' mine' : ''}`}>
                    <div>
                      <b>{c.label}</b>
                      {c.reason && <span>{c.reason}</span>}
                      <span className="hint">
                        {c.created_by ? `${c.created_by} 올림` : ''}
                        {c.claimed_by ? ` · ${c.claimed_by} 맡음${c.ready ? '' : ' · 만드는 중'}` : ' · 아직 아무도 안 맡음'}
                      </span>
                    </div>
                    {c.mine ? (
                      <button className="btn primary" onClick={onEdit}>
                        {data.room.locked ? '내 분기 보기' : '내 분기 만들기'}
                      </button>
                    ) : !c.claimed_by && !mine && !data.room.locked ? (
                      <button className="btn primary" disabled={busy} onClick={() => run(() => call('claimChoice', { id: c.id }, auth))}>
                        맡기
                      </button>
                    ) : null}
                    {c.can_delete && (
                      <button
                        className="icon"
                        aria-label="선택지 지우기"
                        disabled={busy}
                        onClick={() => run(() => call('deleteChoice', { id: c.id }, auth))}
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {!mine && data.choices.some((c) => !c.claimed_by) && (
              <p className="hint">한 사람이 선택지 하나를 맡아요. 맡으면 바꿀 수 없으니 모둠에서 정한 뒤 눌러요.</p>
            )}
            {error && <p className="error">{error}</p>}

            {data.choices.length < LIMITS.groupChoices && !data.room.locked && (
              <form
                className="add-choice"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (busy || !label.trim()) return
                  void run(async () => {
                    await call('addChoice', { label, reason }, auth)
                    setLabel('')
                    setReason('')
                  })
                }}
              >
                <label className="field">
                  <span>선택지 문구 ({label.length}/{LIMITS.buttonChars})</span>
                  <input value={label} maxLength={LIMITS.buttonChars} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label className="field">
                  <span>이 선택지를 고른 이유 ({reason.length}/{LIMITS.reasonChars})</span>
                  <input value={reason} maxLength={LIMITS.reasonChars} onChange={(e) => setReason(e.target.value)} />
                </label>
                <button className="btn" disabled={busy || !label.trim()}>
                  ＋ 선택지 올리기
                </button>
              </form>
            )}
          </section>

          <section className="panel">
            <h2>모둠 작품</h2>
            <p className="hint">공통 장면에 모둠원이 만든 분기를 이어 붙여 보여 줘요.</p>
            <button className="btn primary" onClick={onStory}>
              모둠 작품 플레이
            </button>
          </section>
        </div>
      </main>
    </div>
  )
}
