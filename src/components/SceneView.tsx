import { useEffect, useState, type ReactNode } from 'react'
import { useImageUrl } from '../images'
import { artSrc } from '../presets'
import type { Line, Scene } from '../types'

export const CHAR_MS = 24 // 글자 하나가 나오는 간격

type Layer = { src: string; key: number }

// 그림이 바뀌면 앞 그림 위로 새 그림이 서서히 덮인다.
function Backdrop({ src, pos }: { src: string; pos: string }) {
  const [layers, setLayers] = useState<Layer[]>(src ? [{ src, key: 0 }] : [])
  useEffect(() => {
    if (!src) return
    setLayers((old) => (old.length && old[old.length - 1].src === src ? old : [...old.slice(-1), { src, key: Date.now() }]))
  }, [src])
  return (
    <div className="stage-bg">
      {layers.map((l, i) => (
        <img key={l.key} src={l.src} alt="" draggable={false} style={i === layers.length - 1 ? { objectPosition: pos } : undefined} />
      ))}
    </div>
  )
}

// 대사를 한 글자씩 보여 준다. typing이 false가 되면 남은 글자를 한꺼번에 보여 준다.
function Typed({ text, typing }: { text: string; typing: boolean }) {
  return (
    <span className={`typed${typing ? '' : ' done'}`}>
      {[...text].map((ch, i) => (
        <span key={i} style={{ animationDelay: `${i * CHAR_MS}ms` }}>
          {ch}
        </span>
      ))}
    </span>
  )
}

// 편집기 미리보기와 플레이 화면이 같이 쓰는 장면 표시
export function SceneView({
  scene,
  line,
  children,
  onClick,
  typing,
  full,
}: {
  scene: Scene
  line: Line | null
  children?: ReactNode
  onClick?: () => void
  typing?: boolean // 정해 주면 대사가 한 글자씩 나온다
  full?: boolean // 화면을 가득 채운다
}) {
  const bgUrl = useImageUrl(scene.bg.kind === 'image' ? scene.bg.id : null)
  const charUrl = useImageUrl(scene.char?.kind === 'image' ? scene.char.id : null)
  const src = scene.bg.kind === 'preset' ? artSrc(scene.bg.id) : (bgUrl ?? '')
  const pos = scene.bg.kind === 'image' ? `${scene.bg.x}% ${scene.bg.y}%` : '50% 50%'
  const speaker = line?.speaker.trim() ?? ''

  return (
    <div className={`stage${full ? ' full' : ''}`} onClick={onClick}>
      <Backdrop src={src} pos={pos} />

      {scene.char?.kind === 'image' && charUrl && (
        <div className={`stage-char pos-${scene.char_position}`}>
          <img src={charUrl} alt="" draggable={false} />
        </div>
      )}

      <div className="stage-shade" />
      <div className="stage-grain" />
      {scene.fx === 'flash' && <div key={scene.id} className="stage-flash" />}

      {line && (
        <div className={`stage-line${speaker ? '' : ' narration'}`}>
          {speaker && <div className="stage-speaker">{speaker}</div>}
          <div className="stage-text">
            {typing === undefined ? line.text : <Typed key={scene.id + line.text} text={line.text} typing={typing} />}
          </div>
        </div>
      )}

      {scene.photo_pending && <div className="stage-badge">사진 확인 중</div>}

      {children}
    </div>
  )
}
