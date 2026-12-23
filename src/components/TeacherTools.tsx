import { useEffect, useState } from 'react'
import { call, type Auth } from '../api'
import { checkBranch } from '../check'
import { buildStoryHtml, downloadText } from '../exportHtml'
import type { Scene } from '../types'
import { Player, type Cursor } from './Player'
import type { StoryData } from './Story'

export type RoomStudent = { id: string; nickname: string; last_seen_at: string }
export type RoomChoice = {
  id: string
  label: string
  claimed_by: string | null
  claimed_by_id: string | null
  saved_at: string | null
  scenes: Scene[]
}
export type RoomGroup = { id: string; name: string; students: RoomStudent[]; choices: RoomChoice[] }

type Photo = { id: string; kind: 'bg' | 'char'; status: 'pending' | 'approved'; prompt?: string; nickname: string; group_name: string; url: string }

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '-'

// 사진 확인: 올라온 사진을 한 화면에서 보고 하나씩 또는 한꺼번에 승인·반려
export function PhotoReview({ roomId, auth, onError }: { roomId: string; auth: Auth; onError: (e: unknown) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const res = await call<{ images: Photo[] }>('listImages', { room_id: roomId }, auth)
      // 이미 받은 주소는 그대로 둔다. 바꾸면 사진을 다시 내려받는다.
      setPhotos((old) => res.images.map((p) => ({ ...p, url: old.find((o) => o.id === p.id)?.url ?? p.url })))
    } catch (e) {
      onError(e)
    }
  }
  useEffect(() => {
    void load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const review = async (ids: string[], action: 'approve' | 'reject') => {
    if (!ids.length) return
    if (action === 'reject' && !confirm(`사진 ${ids.length}장을 반려할까요? 원본을 바로 지우고, 학생에게 다른 사진을 고르라고 알려요.`)) return
    setBusy(true)
    try {
      await call('reviewImage', { ids, action }, auth)
      setPicked(new Set())
      await load()
    } catch (e) {
      onError(e)
    }
    setBusy(false)
  }

  const waiting = photos.filter((p) => p.status === 'pending')
  const approved = photos.filter((p) => p.status === 'approved')
  const pickedIds = waiting.filter((p) => picked.has(p.id)).map((p) => p.id)
  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const card = (p: Photo) => (
    <li key={p.id} className={`photo-card${picked.has(p.id) ? ' on' : ''}`}>
      <button className={`photo-img ${p.kind}`} onClick={() => p.status === 'pending' && toggle(p.id)} aria-pressed={picked.has(p.id)}>
        <img src={p.url} alt={`${p.nickname}의 ${p.kind === 'bg' ? '배경' : '인물'} 사진`} loading="lazy" />
      </button>
      <span className="hint">
        {p.group_name} · {p.nickname} · {p.prompt ? '만든 그림' : p.kind === 'bg' ? '배경' : '인물'}
      </span>
      {p.prompt && <span className="hint">“{p.prompt}”</span>}
      <div className="row">
        {p.status === 'pending' && (
          <button className="btn small" disabled={busy} onClick={() => review([p.id], 'approve')}>
            승인
          </button>
        )}
        <button className="btn small danger" disabled={busy} onClick={() => review([p.id], 'reject')}>
          반려
        </button>
      </div>
    </li>
  )

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>확인할 사진 {waiting.length}장</h2>
        <div className="row">
          <button className="btn small" disabled={busy || !pickedIds.length} onClick={() => review(pickedIds, 'approve')}>
            고른 {pickedIds.length}장 승인
          </button>
          <button className="btn small danger" disabled={busy || !pickedIds.length} onClick={() => review(pickedIds, 'reject')}>
            고른 {pickedIds.length}장 반려
          </button>
          <button className="btn small primary" disabled={busy || !waiting.length} onClick={() => review(waiting.map((p) => p.id), 'approve')}>
            모두 승인
          </button>
        </div>
      </div>
      {waiting.length === 0 ? (
        <p className="hint">확인할 사진이 없어요.</p>
      ) : (
        <>
          <p className="hint">사진을 누르면 고를 수 있어요. 얼굴이 나온 사진과 남의 작품은 반려해 주세요.</p>
          <ul className="photo-grid">{waiting.map(card)}</ul>
        </>
      )}
      {approved.length > 0 && (
        <details>
          <summary>승인한 사진 {approved.length}장</summary>
          <ul className="photo-grid">{approved.map(card)}</ul>
        </details>
      )}
    </section>
  )
}

// 진행 현황과 학생 관리
export function Progress({
  groups,
  auth,
  reload,
  onStory,
  onBranch,
  onError,
}: {
  groups: RoomGroup[]
  auth: Auth
  reload: () => Promise<void>
  onStory: (groupId: string) => void
  onBranch: (choiceId: string) => void
  onError: (e: unknown) => void
}) {
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState('')

  // 승인된 사진을 담은 모둠 작품 HTML 파일 1개
  const download = async (g: RoomGroup) => {
    setExporting(g.id)
    try {
      const story = await call<StoryData>('getStory', { group_id: g.id }, auth)
      downloadText(`${story.title || '갈래'} ${g.name}.html`, await buildStoryHtml(story, auth))
    } catch (e) {
      onError(e)
    }
    setExporting('')
  }

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn()
      await reload()
    } catch (e) {
      onError(e)
    }
  }

  return (
    <>
      {notice && (
        <div className="info-bar notice">
          <span>{notice}</span>
          <button className="btn small" onClick={() => setNotice('')}>
            닫기
          </button>
        </div>
      )}
      <div className="group-cards">
        {groups.map((g) => {
          const orphan = g.choices.filter((c) => !c.claimed_by_id)
          return (
            <section className="panel" key={g.id}>
              <div className="panel-head">
                <h2>{g.name}</h2>
                <span className="count">{g.students.length}/5</span>
              </div>
              {g.students.length === 0 && <p className="hint">아직 없어요.</p>}
              <ul className="progress-list">
                {g.students.map((s) => {
                  const c = g.choices.find((x) => x.claimed_by_id === s.id)
                  const problems = c ? checkBranch({ scenes: c.scenes }).length : 0
                  return (
                    <li key={s.id}>
                      <div className="progress-main">
                        <b>{s.nickname}</b>
                        {c ? (
                          <span className="hint">
                            ‘{c.label}’ · 장면 {c.scenes.length}개 · {problems ? <span className="warn-text">점검 {problems}개</span> : '점검 통과'} · 저장{' '}
                            {time(c.saved_at)}
                          </span>
                        ) : (
                          <span className="hint">아직 맡은 선택지 없음</span>
                        )}
                      </div>
                      <div className="progress-tools">
                        {c && (
                          <button className="link" onClick={() => onBranch(c.id)}>
                            분기 보기
                          </button>
                        )}
                        {c && (
                          <button
                            className="link"
                            onClick={() => {
                              if (!confirm(`‘${c.label}’에서 ${s.nickname}의 담당을 해제할까요? 만든 장면은 남아요.`)) return
                              void run(() => call('releaseChoice', { id: c.id }, auth))
                            }}
                          >
                            담당 해제
                          </button>
                        )}
                        <button
                          className="link"
                          onClick={() => {
                            if (!confirm(`${s.nickname}의 이어하기 번호를 새로 만들까요? 전에 쓰던 번호는 못 쓰게 돼요.`)) return
                            void run(async () => {
                              const res = await call('resetResume', { student_id: s.id }, auth)
                              setNotice(`${res.nickname}의 새 이어하기 번호: ${res.resume_code}`)
                            })
                          }}
                        >
                          이어하기 번호
                        </button>
                        <select
                          aria-label={`${s.nickname} 모둠 이동`}
                          value=""
                          onChange={(e) => {
                            const to = groups.find((x) => x.id === e.target.value)
                            if (!to) return
                            const warn = c ? ` 맡고 있던 ‘${c.label}’은 담당이 해제되고 ${g.name}에 남아요.` : ''
                            if (!confirm(`${s.nickname}을(를) ${to.name}으로 옮길까요?${warn}`)) return
                            void run(() => call('moveStudent', { student_id: s.id, group_id: to.id }, auth))
                          }}
                        >
                          <option value="">모둠 이동</option>
                          {groups
                            .filter((x) => x.id !== g.id)
                            .map((x) => (
                              <option key={x.id} value={x.id} disabled={x.students.length >= 5}>
                                {x.name} ({x.students.length}/5)
                              </option>
                            ))}
                        </select>
                      </div>
                    </li>
                  )
                })}
                {orphan.map((c) => (
                  <li key={c.id}>
                    <div className="progress-main">
                      <span>‘{c.label}’</span>
                      <span className="hint">담당 없음{c.scenes.length ? ` · 장면 ${c.scenes.length}개` : ''}</span>
                    </div>
                    {c.scenes.length > 0 && (
                      <div className="progress-tools">
                        <button className="link" onClick={() => onBranch(c.id)}>
                          분기 보기
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              <div className="row">
                <button className="btn small" onClick={() => onStory(g.id)}>
                  모둠 작품 보기
                </button>
                <button className="btn small" disabled={exporting === g.id || g.choices.every((c) => !c.scenes.length)} onClick={() => download(g)}>
                  {exporting === g.id ? '만드는 중…' : '파일로 내려받기'}
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}

// 학생의 분기 열어 보기, 부적절한 장면 숨기기
export function BranchView({
  group,
  choice,
  auth,
  reload,
  onBack,
  onError,
}: {
  group: RoomGroup
  choice: RoomChoice
  auth: Auth
  reload: () => Promise<void>
  onBack: () => void
  onError: (e: unknown) => void
}) {
  const [cursor, setCursor] = useState<Cursor>({ sceneId: choice.scenes[0]?.id ?? '', line: 0, atEnd: false })
  const problems = checkBranch({ scenes: choice.scenes })
  if (!choice.scenes.length) return null

  return (
    <main className="page wide">
      <div className="page-head">
        <button className="btn small" onClick={onBack}>
          ← 진행 현황
        </button>
        <h2>
          {group.name} · ‘{choice.label}’ <span className="count">{choice.claimed_by ?? '담당 없음'}</span>
        </h2>
      </div>
      <div className="work in-page">
        <div className="work-form editor">
          <section className="panel">
            <h2>장면 {choice.scenes.length}개</h2>
            <ul className="progress-list">
              {choice.scenes.map((s, i) => (
                <li key={s.id} className="line">
                  <button className={`scene-chip${cursor.sceneId === s.id ? ' on' : ''}`} onClick={() => setCursor({ sceneId: s.id, line: 0, atEnd: false })}>
                    <span className="scene-chip-tag">{i === 0 ? '시작' : s.is_ending ? '결말' : i + 1}</span>
                    <span className="scene-chip-title">{s.title.trim() || '제목 없음'}</span>
                    {s.hidden && <span className="scene-chip-tag">숨김</span>}
                  </button>
                  <button
                    className="link"
                    onClick={async () => {
                      try {
                        await call('hideScene', { id: s.id, hidden: !s.hidden }, auth)
                        await reload()
                      } catch (e) {
                        onError(e)
                      }
                    }}
                  >
                    {s.hidden ? '다시 보이기' : '숨기기'}
                  </button>
                </li>
              ))}
            </ul>
            <p className="hint">숨긴 장면은 모둠 작품에 나오지 않아요. 시작 장면을 숨기면 이 분기 전체가 ‘만드는 중’으로 나와요.</p>
          </section>
          <section className="panel">
            <h2>점검</h2>
            {problems.length === 0 ? (
              <p className="ok">고칠 곳이 없어요.</p>
            ) : (
              <ul className="problems">
                {problems.map((p, i) => (
                  <li key={i}>
                    <button onClick={() => setCursor({ sceneId: p.sceneId, line: 0, atEnd: false })}>{p.text}</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="work-preview">
          <Player branch={{ scenes: choice.scenes }} start={cursor} onScene={(id) => setCursor({ sceneId: id, line: 0, atEnd: false })} />
          <p className="hint">승인 전 사진도 선생님에게는 보여요.</p>
        </div>
      </div>
    </main>
  )
}
