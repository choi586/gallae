import { introScenes, type Intro } from '../intro'
import type { Scene } from '../types'
import { Player } from './Player'

// 앞부분을 처음부터 공통 장면까지 화면 가득 보여 준다.
export function IntroPlay({ intro, common, onClose }: { intro: Intro; common: Scene; onClose: () => void }) {
  const last: Scene = { ...common, is_ending: false, buttons: [] }
  const scenes = [...introScenes(intro, last.id), last]
  return (
    <div className="cover">
      <Player
        full
        hud={
          <>
            <button onClick={onClose}>← 돌아가기</button>
            <span className="stage-hud-title">{intro.title}</span>
          </>
        }
        branch={{ scenes }}
        start={{ sceneId: scenes[0].id, line: 0, atEnd: false }}
        restartLabel="처음부터 다시"
      />
    </div>
  )
}
