import { useEffect, useState } from 'react'
import { call, errorText } from '../api'
import { primeImages } from '../images'
import { Story, type StoryData } from './Story'

// 공유 링크로 들어온 사람이 보는 화면. 로그인 없이 모둠 작품만 본다.
export function Shared({ token }: { token: string }) {
  const [room, setRoom] = useState<{ title: string; groups: { id: string; name: string }[] } | null>(null)
  const [groupId, setGroupId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    call('getShared', { token }).then(setRoom, (e) => setError(errorText(e)))
  }, [token])

  if (groupId) {
    return (
      <Story
        onBack={() => setGroupId(null)}
        load={async () => {
          const res = await call<{ story: StoryData; images: Record<string, string> }>('getShared', { token, group_id: groupId })
          primeImages(res.images)
          return res.story
        }}
      />
    )
  }

  return (
    <div className="center-page">
      <div className="card">
        <h1>{room ? room.title : '갈래'}</h1>
        {error && <p className="error">{error}</p>}
        {!room && !error && <p className="hint">불러오는 중…</p>}
        {room && room.groups.length === 0 && <p className="hint">아직 볼 수 있는 작품이 없어요.</p>}
        {room && room.groups.length > 0 && (
          <div className="group-grid">
            {room.groups.map((g) => (
              <button key={g.id} className="group-btn" onClick={() => setGroupId(g.id)}>
                {g.name}
                <small>작품 보기</small>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
