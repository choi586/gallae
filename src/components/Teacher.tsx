import QRCode from 'qrcode'
import { useEffect, useRef, useState } from 'react'
import { ApiError, call, errorText, teacherLogin } from '../api'
import { setImageAuth } from '../images'
import { loadTeacher, saveTeacher } from '../session'
import { branchScene, findIntro, INTROS } from '../intro'
import type { Scene } from '../types'
import { Editor } from './Editor'
import { IntroPlay } from './IntroPlay'
import { Player, type Cursor } from './Player'
import { Story } from './Story'
import { BranchView, PhotoReview, Progress, type RoomGroup } from './TeacherTools'

type RoomRow = { id: string; code: string; title: string; group_count: number; last_class_date: string; students: number }
type RoomDetail = {
  room: {
    id: string
    code: string
    title: string
    common_scene: Scene
    intro: string | null
    group_count: number
    last_class_date: string
    delete_at: string
    locked: boolean
    share_enabled: boolean
    share_token: string | null
    keep_days: number
  }
  pending_images: number
  groups: RoomGroup[]
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '-'
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })

export function Teacher() {
  const [token, setToken] = useState(loadTeacher)
  const [roomId, setRoomId] = useState<string | null>(null)

  const signOut = () => {
    saveTeacher(null)
    setToken(null)
    setRoomId(null)
  }

  if (!token) {
    return (
      <Login
        onDone={(t) => {
          saveTeacher(t)
          setToken(t)
        }}
      />
    )
  }
  return (
    <div className="app">
      <header className="top">
        <h1>갈래</h1>
        <span className="tag">선생님</span>
        {roomId && (
          <button className="btn small" onClick={() => setRoomId(null)}>
            ← 수업방 목록
          </button>
        )}
        <button className="btn small push" onClick={signOut}>
          로그아웃
        </button>
      </header>
      {roomId ? (
        <Room key={roomId} id={roomId} token={token} onSignedOut={signOut} onGone={() => setRoomId(null)} />
      ) : (
        <RoomList token={token} onOpen={setRoomId} onSignedOut={signOut} />
      )}
    </div>
  )
}

function Login({ onDone }: { onDone: (token: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="center-page">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            onDone(await teacherLogin(email, password))
          } catch (err) {
            setError(errorText(err))
          }
          setBusy(false)
        }}
      >
        <h1>갈래 · 선생님</h1>
        <label className="field">
          <span>이메일</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="btn primary" disabled={busy || !email || !password}>
          로그인
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  )
}

function RoomList({ token, onOpen, onSignedOut }: { token: string; onOpen: (id: string) => void; onSignedOut: () => void }) {
  const [rooms, setRooms] = useState<RoomRow[] | null>(null)
  const [error, setError] = useState('')
  const auth = { teacher: token }

  const run = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onSignedOut()
      setError(errorText(e))
    }
  }
  const [intro, setIntro] = useState(INTROS[0]?.id ?? '')
  const load = () => run(async () => setRooms((await call('listRooms', {}, auth)).rooms))

  useEffect(() => {
    void load()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="page">
      <div className="page-head">
        <h2>수업방</h2>
        <label className="inline-field">
          앞부분
          <select value={intro} onChange={(e) => setIntro(e.target.value)}>
            {INTROS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
            <option value="">없음 (공통 장면부터)</option>
          </select>
        </label>
        <button
          className="btn primary"
          onClick={() =>
            run(async () => {
              const picked = findIntro(intro)
              const body = picked ? { intro: picked.id, common_scene: branchScene(picked) } : {}
              onOpen((await call('createRoom', body, auth)).id)
            })
          }
        >
          ＋ 새 수업방
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {rooms === null ? (
        <p className="hint">불러오는 중…</p>
      ) : rooms.length === 0 ? (
        <p className="hint">아직 수업방이 없어요.</p>
      ) : (
        <ul className="room-list">
          {rooms.map((r) => (
            <li key={r.id} className="panel">
              <button className="room-open" onClick={() => onOpen(r.id)}>
                <b>{r.title || '이름 없는 방'}</b>
                <span className="hint">
                  방 코드 {r.code} · 학생 {r.students}명 · 수업일 {r.last_class_date}
                </span>
              </button>
              <button
                className="btn small"
                onClick={() => run(async () => onOpen((await call('cloneRoom', { id: r.id }, auth)).id))}
              >
                복제
              </button>
              <button
                className="btn small danger"
                onClick={() => {
                  if (!confirm(`‘${r.title}’ 방을 지울까요? 학생들이 쓴 글도 모두 지워지고 되돌릴 수 없어요.`)) return
                  void run(async () => {
                    await call('deleteRoom', { id: r.id }, auth)
                    await load()
                  })
                }}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function Room({ id, token, onSignedOut, onGone }: { id: string; token: string; onSignedOut: () => void; onGone: () => void }) {
  const auth = { teacher: token }
  const [detail, setDetail] = useState<RoomDetail | null>(null)
  const [title, setTitle] = useState('')
  const [scene, setScene] = useState<Scene | null>(null)
  const [date, setDate] = useState('')
  const [groupCount, setGroupCount] = useState(0)
  const [keepDays, setKeepDays] = useState(7)
  const [cursor, setCursor] = useState<Cursor>({ sceneId: '', line: 0, atEnd: false })
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved')
  const [error, setError] = useState('')
  const [qr, setQr] = useState('')
  const [storyGroup, setStoryGroup] = useState<string | null>(null)
  const [branchChoice, setBranchChoice] = useState<string | null>(null)
  const [showIntro, setShowIntro] = useState(false)
  setImageAuth({ teacher: token }, id)
  const pending = useRef<Record<string, unknown>>({})
  const timer = useRef(0)
  const loaded = useRef(false)

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.status === 401) return onSignedOut()
    if (e instanceof ApiError && e.status === 404) return onGone()
    setError(errorText(e))
  }

  const load = async () => {
    try {
      const res: RoomDetail = await call('getRoom', { id }, auth)
      setDetail(res)
      if (!loaded.current) {
        // 고치는 칸은 처음 한 번만 채운다. 그 뒤로는 학생 현황만 새로 받는다.
        loaded.current = true
        setTitle(res.room.title)
        setScene(res.room.common_scene)
        setDate(res.room.last_class_date)
        setGroupCount(res.room.group_count)
        setKeepDays(res.room.keep_days)
      }
    } catch (e) {
      fail(e)
    }
  }

  // 현황은 5초마다 조회한다.
  useEffect(() => {
    void load()
    const t = setInterval(load, 5000)
    return () => {
      clearInterval(t)
      clearTimeout(timer.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const roomIntro = findIntro(detail?.room.intro)
  const joinUrl = detail ? `${location.origin}${import.meta.env.BASE_URL}?code=${detail.room.code}` : ''
  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 240 }).then(setQr, () => setQr(''))
  }, [joinUrl])

  // 입력을 멈추고 1초 뒤 저장
  const save = (patch: Record<string, unknown>) => {
    pending.current = { ...pending.current, ...patch }
    setSaveState('saving')
    setError('')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      const body = pending.current
      pending.current = {}
      try {
        await call('updateRoom', { id, ...body }, auth)
        if (!Object.keys(pending.current).length) setSaveState('saved')
        void load()
      } catch (e) {
        setSaveState('error')
        fail(e)
        if ('group_count' in body && detail) setGroupCount(detail.groups.length)
      }
    }, 1000)
  }

  if (!detail || !scene) {
    return <main className="page">{error ? <p className="error">{error}</p> : <p className="hint">불러오는 중…</p>}</main>
  }

  const students = detail.groups.reduce((n, g) => n + g.students.length, 0)
  const shareUrl = `${location.origin}${import.meta.env.BASE_URL}share/${detail.room.share_token ?? ''}`

  if (branchChoice) {
    const group = detail.groups.find((g) => g.choices.some((c) => c.id === branchChoice))
    const choice = group?.choices.find((c) => c.id === branchChoice)
    if (group && choice && choice.scenes.length) {
      return <BranchView group={group} choice={choice} auth={auth} reload={load} onBack={() => setBranchChoice(null)} onError={fail} />
    }
  }
  if (storyGroup) {
    return <Story load={() => call('getStory', { group_id: storyGroup }, auth)} onBack={() => setStoryGroup(null)} />
  }

  return (
    <main className="page wide">
      <div className="page-head">
        <h2>{title || '이름 없는 방'}</h2>
        <span className={`save ${saveState}`} role="status">
          {{ saved: '저장됨', saving: '저장 중…', error: '저장하지 못했어요' }[saveState]}
        </span>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="room-top">
        <section className="panel">
          <h2>수업방</h2>
          <label className="field">
            <span>방 이름</span>
            <input
              value={title}
              maxLength={30}
              onChange={(e) => {
                setTitle(e.target.value)
                save({ title: e.target.value })
              }}
            />
          </label>
          <div className="row">
            <label className="field">
              <span>모둠 수</span>
              <input
                type="number"
                min={1}
                max={13}
                value={groupCount || ''}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  setGroupCount(n)
                  if (Number.isInteger(n) && n >= 1 && n <= 13) save({ group_count: n })
                }}
              />
            </label>
            <label className="field grow">
              <span>마지막 수업일</span>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value)
                  if (e.target.value) save({ last_class_date: e.target.value })
                }}
              />
            </label>
          </div>
          <p className="hint">모둠당 5명, 방 전체 40명까지 들어올 수 있어요. 학생이 들어온 날이 마지막 수업일로 바뀌어요.</p>
        </section>

        <section className="panel join-panel">
          <h2>학생 입장</h2>
          <p className="big-code">{detail.room.code}</p>
          {qr && <img className="qr" src={qr} alt="입장 주소 QR 코드" />}
          <p className="hint">{joinUrl}</p>
        </section>
      </div>

      {roomIntro && (
        <section className="panel intro-panel">
          <div>
            <h2>앞부분 · {roomIntro.title}</h2>
            <p className="hint">{roomIntro.note} 학생 화면에서는 앞부분이 끝난 뒤 아래 공통 장면이 나와요.</p>
          </div>
          <button className="btn" onClick={() => setShowIntro(true)}>
            앞부분 보기
          </button>
        </section>
      )}
      {roomIntro && showIntro && scene && <IntroPlay intro={roomIntro} common={scene} onClose={() => setShowIntro(false)} />}

      <h2 className="section-title">공통 장면</h2>
      <div className="work in-page">
        <div className="work-form">
          <Editor
            single
            branch={{ scenes: [scene] }}
            selectedId={scene.id}
            problems={[]}
            onCursor={setCursor}
            updateScene={(_, patch) => {
              const next = { ...scene, ...patch }
              setScene(next)
              save({ common_scene: next })
            }}
            addScene={() => {}}
            deleteScene={() => {}}
          />
        </div>
        <div className="work-preview">
          <Player branch={{ scenes: [{ ...scene, is_ending: false, buttons: [] }] }} start={{ ...cursor, sceneId: scene.id }} />
          <p className="hint">학생이 올린 선택지는 이 장면 끝에 붙어요.</p>
        </div>
      </div>

      <h2 className="section-title">마무리</h2>
      <section className="panel">
        <label className="check">
          <input
            type="checkbox"
            checked={detail.room.locked}
            onChange={(e) => {
              setDetail({ ...detail, room: { ...detail.room, locked: e.target.checked } })
              save({ locked: e.target.checked })
            }}
          />
          편집 잠금 (학생이 고치거나 사진을 올릴 수 없고, 보기만 할 수 있어요)
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={detail.room.share_enabled}
            onChange={(e) => {
              setDetail({ ...detail, room: { ...detail.room, share_enabled: e.target.checked } })
              save({ share_enabled: e.target.checked })
            }}
          />
          공유 링크 (주소를 아는 사람은 로그인 없이 모둠 작품을 볼 수 있어요)
        </label>
        {detail.room.share_enabled && detail.room.share_token && (
          <div className="row">
            <input className="grow" readOnly value={shareUrl} onFocus={(e) => e.target.select()} aria-label="공유 주소" />
            <button className="btn" onClick={() => navigator.clipboard?.writeText(shareUrl)}>
              주소 복사
            </button>
          </div>
        )}
        <p className="hint">공유 화면과 내려받은 파일에는 승인된 사진만 나오고 학생 별명은 나오지 않아요.</p>
        <div className="row">
          <label className="field">
            <span>보관 기간 (1~30일)</span>
            <input
              type="number"
              min={1}
              max={30}
              value={keepDays || ''}
              onChange={(e) => {
                const n = Number(e.target.value)
                setKeepDays(n)
                if (Number.isInteger(n) && n >= 1 && n <= 30) save({ keep_days: n })
              }}
            />
          </label>
          <button
            className="btn danger"
            onClick={async () => {
              if (!confirm(`‘${title}’ 방을 지금 지울까요? 학생들이 쓴 글과 사진이 모두 지워지고 되돌릴 수 없어요.`)) return
              try {
                await call('deleteRoom', { id }, auth)
                onGone()
              } catch (e) {
                fail(e)
              }
            }}
          >
            방 지금 삭제
          </button>
        </div>
        <p className="hint">
          이 방은 마지막 수업일({detail.room.last_class_date}) {detail.room.keep_days}일 뒤인 {day(detail.room.delete_at)}에 글·사진과 함께 자동으로 지워져요.
        </p>
      </section>

      <h2 className="section-title">
        사진 확인 <span className="count">5초마다 새로 고침</span>
      </h2>
      <PhotoReview roomId={id} auth={auth} onError={fail} />

      <h2 className="section-title">
        진행 현황 <span className="count">학생 {students}명 · 5초마다 새로 고침</span>
      </h2>
      <Progress groups={detail.groups} auth={auth} reload={load} onStory={setStoryGroup} onBranch={setBranchChoice} onError={fail} />
    </main>
  )
}
