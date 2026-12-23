import { useEffect, useMemo, useState } from 'react'
import { errorText } from '../api'
import { findIntro, introScenes } from '../intro'
import type { Branch, Button, Scene } from '../types'
import { Player } from './Player'

export type StoryData = {
  title: string
  group_name: string
  intro?: string | null
  common_scene: Scene
  choices: { id: string; label: string; first_scene_id: string | null; ready: boolean; scenes: Scene[] }[]
}

// 모둠 작품 플레이. 시작할 때 읽은 내용을 끝까지 쓰고, ‘최신 내용으로 다시’에서 새로 읽는다.
export function Story({ load, onBack }: { load: () => Promise<StoryData>; onBack: () => void }) {
  const [story, setStory] = useState<StoryData | null>(null)
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)
  const [seen, setSeen] = useState<Set<string>>(new Set())

  useEffect(() => {
    let alive = true
    setError('')
    load().then(
      (s) => {
        if (!alive) return
        setStory(s)
        setSeen(new Set())
      },
      (e) => alive && setError(errorText(e)),
    )
    return () => {
      alive = false
    }
  }, [round]) // eslint-disable-line react-hooks/exhaustive-deps

  const built = useMemo(() => {
    if (!story) return null
    const notes = new Map<Button, string | null>() // 선택지 버튼 → 그 분기의 첫 장면 (없으면 만드는 중)
    const buttons = story.choices.map((c) => {
      const b: Button = { label: c.label, target_scene_id: c.ready ? c.first_scene_id : null }
      notes.set(b, b.target_scene_id)
      return b
    })
    const common: Scene = { ...story.common_scene, is_ending: false, buttons }
    const intro = findIntro(story.intro)
    const opening = intro ? introScenes(intro, common.id) : []
    const branch: Branch = { scenes: [...opening, common, ...story.choices.filter((c) => c.ready).flatMap((c) => c.scenes)] }
    return { branch, notes, common, first: branch.scenes[0].id }
  }, [story])

  const top = (
    <>
      <button onClick={onBack}>← 돌아가기</button>
      {story && (
        <span className="stage-hud-title">
          {story.title} · {story.group_name}
        </span>
      )}
      <button onClick={() => setRound((r) => r + 1)}>최신 내용으로 다시</button>
    </>
  )

  return (
    <main className="play full">
      {built ? (
        <Player
          key={round}
          full
          hud={top}
          branch={built.branch}
          start={{ sceneId: built.first, line: 0, atEnd: false }}
          restartTo={built.common.id}
          restartLabel="공통 장면으로 돌아가기"
          onScene={(id) => setSeen((prev) => new Set(prev).add(id))}
          choiceState={(b) =>
            built.notes.has(b) ? { note: '만드는 중', seen: !!b.target_scene_id && seen.has(b.target_scene_id) } : null
          }
        />
      ) : (
        <div className="play-wait">
          <button className="btn small" onClick={onBack}>
            ← 돌아가기
          </button>
          {error ? <p className="error">{error}</p> : <p className="hint">불러오는 중</p>}
        </div>
      )}
      {built && error && <p className="play-error">{error}</p>}
    </main>
  )
}
