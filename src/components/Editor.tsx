import { useRef, useState } from 'react'
import type { Problem } from '../check'
import { addImage, deleteImage, drawImage, useImage, useImageUrl } from '../images'
import { ART_GROUPS, BACKGROUNDS, BackgroundArt, findArt, type ArtGroup } from '../presets'
import { LIMITS, newScene, type Branch, type Scene } from '../types'
import type { Cursor } from './Player'

type Props = {
  branch: Branch
  selectedId: string
  problems: Problem[]
  onCursor: (c: Cursor) => void
  updateScene: (id: string, patch: Partial<Scene>) => void
  addScene: (scene: Scene) => void
  deleteScene: (id: string) => void
  // 선생님의 공통 장면: 장면 하나만 고친다. 선택지는 학생이 올리므로 없다.
  single?: boolean
}

const PHOTO_NOTICE = '얼굴이 나온 사진과 남의 작품은 올리지 않아요.'

function UploadButton({
  label,
  kind,
  onDone,
}: {
  label: string
  kind: 'bg' | 'char'
  onDone: (id: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="upload">
      <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? '올리는 중…' : label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          setError('')
          const result = await addImage(file, kind)
          setBusy(false)
          if ('error' in result) setError(result.error)
          else onDone(result.id)
        }}
      />
      {error && <p className="error">{error}</p>}
    </div>
  )
}

// 장면을 글로 적으면 작품의 화풍으로 그림을 만든다.
function DrawBox({ onDone }: { onDone: (id: string) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const draw = async () => {
    setBusy(true)
    setError('')
    const result = await drawImage(text.trim())
    setBusy(false)
    if ('error' in result) return setError(result.error)
    setText('')
    onDone(result.id)
  }
  return (
    <div className="draw">
      <label className="field">
        <span>그림 만들기</span>
        <textarea
          rows={2}
          maxLength={LIMITS.drawChars}
          placeholder="어떤 장면인지 적어요. 예: 비 오는 운동장에 혼자 서 있는 서윤"
          value={text}
          disabled={busy}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="btn" disabled={busy || text.trim().length < 4} onClick={draw}>
          {busy ? '만드는 중… 30초쯤 걸려요' : '이 장면 그리기'}
        </button>
        <span className="count">
          {text.length}/{LIMITS.drawChars}
        </span>
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

// 16:9로 잘린 사진에서 보이는 위치를 끌어서 조정
function BgPositioner({ id, x, y, onChange }: { id: string; x: number; y: number; onChange: (x: number, y: number) => void }) {
  const url = useImageUrl(id)
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  return (
    <div
      className="bg-pos"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { px: e.clientX, py: e.clientY, x, y }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const box = e.currentTarget.getBoundingClientRect()
        onChange(
          clamp(d.x - ((e.clientX - d.px) / box.width) * 100),
          clamp(d.y - ((e.clientY - d.py) / box.height) * 100),
        )
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {url && <img src={url} alt="" draggable={false} style={{ objectPosition: `${x}% ${y}%` }} />}
      <span>끌어서 위치 조정</span>
    </div>
  )
}

// 올린 사진의 승인 상태
function PhotoNote({ id }: { id: string }) {
  const { status } = useImage(id)
  if (status === 'pending') return <p className="hint">선생님이 확인하면 모둠 작품에 나와요. 그 전에는 나에게만 보여요.</p>
  if (status === 'rejected') return <p className="error">선생님이 이 그림을 돌려보냈어요. 다른 그림을 골라 주세요.</p>
  return null
}

function ImageThumb({ id }: { id: string }) {
  const url = useImageUrl(id)
  return url ? <img src={url} alt="" /> : null
}

export function Editor({ branch, selectedId, problems, onCursor, updateScene, addScene, deleteScene, single }: Props) {
  const scene = branch.scenes.find((s) => s.id === selectedId) ?? branch.scenes[0]
  const isStart = branch.scenes[0].id === scene.id
  const full = branch.scenes.length >= LIMITS.scenes
  const patch = (p: Partial<Scene>) => updateScene(scene.id, p)
  const picked = scene.bg.kind === 'preset' ? findArt(scene.bg.id)?.id : null
  const [artGroup, setArtGroup] = useState<ArtGroup>(() => (picked && findArt(picked)?.group) || '장소')

  const select = (id: string) => onCursor({ sceneId: id, line: 0, atEnd: false })
  const showLine = (i: number) =>
    onCursor({
      sceneId: scene.id,
      line: scene.lines.slice(0, i).filter((l) => l.text.trim()).length,
      atEnd: false,
    })
  const showEnd = () => onCursor({ sceneId: scene.id, line: LIMITS.lines, atEnd: true })

  const createScene = () => {
    const s = newScene(`장면 ${branch.scenes.length + 1}`, scene.bg.kind === 'preset' ? { bg: scene.bg } : {})
    addScene(s)
    return s
  }

  const removeScene = () => {
    if (!confirm(`‘${scene.title.trim() || '제목 없는 장면'}’을 지울까요?`)) return
    if (scene.bg.kind === 'image') void deleteImage(scene.bg.id)
    if (scene.char?.kind === 'image') void deleteImage(scene.char.id)
    const rest = branch.scenes.filter((s) => s.id !== scene.id)
    deleteScene(scene.id)
    select(rest[0].id)
  }

  const setBg = (bg: Scene['bg']) => {
    if (scene.bg.kind === 'image' && (bg.kind !== 'image' || bg.id !== scene.bg.id)) void deleteImage(scene.bg.id)
    patch({ bg })
  }
  const sceneProblems = (id: string) => problems.filter((p) => p.sceneId === id).length

  return (
    <div className="editor">
      {!single && <section className="panel">
        <div className="panel-head">
          <h2>장면</h2>
          <span className="count">
            {branch.scenes.length}/{LIMITS.scenes}
          </span>
        </div>
        <div className="scene-list">
          {branch.scenes.map((s, i) => (
            <button
              key={s.id}
              className={`scene-chip${s.id === scene.id ? ' on' : ''}`}
              onClick={() => select(s.id)}
            >
              <span className="scene-chip-tag">{i === 0 ? '시작' : s.is_ending ? '결말' : i + 1}</span>
              <span className="scene-chip-title">{s.title.trim() || '제목 없음'}</span>
              {s.hidden && <span className="scene-chip-tag">숨김</span>}
              {sceneProblems(s.id) > 0 && <span className="scene-chip-dot" title="점검할 것이 있어요" />}
            </button>
          ))}
          <button className="scene-chip add" disabled={full} onClick={() => select(createScene().id)}>
            ＋ 새 장면
          </button>
        </div>
        {full && <p className="hint">장면은 {LIMITS.scenes}개까지 만들 수 있어요.</p>}
      </section>}

      {!single && <section className="panel">
        <div className="row">
          <label className="field grow">
            <span>장면 제목</span>
            <input
              value={scene.title}
              maxLength={LIMITS.titleChars}
              onChange={(e) => patch({ title: e.target.value })}
            />
          </label>
          {!isStart && (
            <button className="btn danger" onClick={removeScene}>
              장면 지우기
            </button>
          )}
        </div>
        {scene.hidden && <p className="error">선생님이 이 장면을 숨겼어요. 모둠 작품에 나오지 않아요. 내용을 고친 뒤 선생님께 말해 주세요.</p>}
        {!isStart && (
          <label className="check">
            <input
              type="checkbox"
              checked={scene.is_ending}
              onChange={(e) => {
                patch({ is_ending: e.target.checked })
                showEnd()
              }}
            />
            이 장면은 결말이에요 (선택지 대신 장면 제목을 보여 줘요)
          </label>
        )}
      </section>}

      <section className="panel">
        <h2>그림</h2>
        <div className="seg" role="group" aria-label="그림 종류">
          {ART_GROUPS.map((g) => (
            <button key={g} className={artGroup === g ? 'on' : ''} onClick={() => setArtGroup(g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="thumbs">
          {BACKGROUNDS.filter((b) => b.group === artGroup).map((b) => (
            <button
              key={b.id}
              className={`thumb bg${picked === b.id ? ' on' : ''}`}
              onClick={() => setBg({ kind: 'preset', id: b.id })}
              title={b.name}
            >
              <BackgroundArt id={b.id} thumb />
              <span>{b.name}</span>
            </button>
          ))}
        </div>
        {scene.bg.kind === 'image' && (
          <BgPositioner
            id={scene.bg.id}
            x={scene.bg.x}
            y={scene.bg.y}
            onChange={(x, y) => scene.bg.kind === 'image' && patch({ bg: { ...scene.bg, x, y } })}
          />
        )}
        {scene.bg.kind === 'image' && <PhotoNote id={scene.bg.id} />}
        {(
          <>
            <UploadButton
              label={scene.bg.kind === 'image' ? '다른 사진으로 바꾸기' : '사진 올리기'}
              kind="bg"
              onDone={(id) => setBg({ kind: 'image', id, x: 50, y: 50 })}
            />
            <p className="hint">{PHOTO_NOTICE}</p>
            <DrawBox onDone={(id) => setBg({ kind: 'image', id, x: 50, y: 50 })} />
          </>
        )}
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>대사</h2>
          <span className="count">
            {scene.lines.length}/{LIMITS.lines}
          </span>
        </div>
        {scene.lines.map((l, i) => (
          <div className="line-row" key={i}>
            <input
              className="speaker"
              placeholder="말하는 사람"
              value={l.speaker}
              maxLength={LIMITS.speakerChars}
              onFocus={() => showLine(i)}
              onChange={(e) =>
                patch({ lines: scene.lines.map((x, j) => (j === i ? { ...x, speaker: e.target.value } : x)) })
              }
            />
            <input
              className="grow"
              placeholder="대사"
              value={l.text}
              maxLength={LIMITS.lineChars}
              onFocus={() => showLine(i)}
              onChange={(e) =>
                patch({ lines: scene.lines.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })
              }
            />
            <span className="chars">
              {l.text.length}/{LIMITS.lineChars}
            </span>
            <button
              className="icon"
              aria-label="대사 지우기"
              onClick={() => patch({ lines: scene.lines.filter((_, j) => j !== i) })}
            >
              ×
            </button>
          </div>
        ))}
        <button
          className="btn"
          disabled={scene.lines.length >= LIMITS.lines}
          onClick={() => {
            patch({ lines: [...scene.lines, { speaker: scene.lines.at(-1)?.speaker ?? '', text: '' }] })
            showLine(scene.lines.length)
          }}
        >
          ＋ 대사
        </button>
        <p className="hint">말하는 사람을 비우면 해설로 나와요.</p>
      </section>

      {!single && !scene.is_ending && (
        <section className="panel">
          <div className="panel-head">
            <h2>선택지</h2>
            <span className="count">
              {scene.buttons.length}/{LIMITS.buttons}
            </span>
          </div>
          {scene.buttons.map((b, i) => (
            <div className="line-row" key={i}>
              <input
                className="grow"
                placeholder="선택지 문구"
                value={b.label}
                maxLength={LIMITS.buttonChars}
                onFocus={showEnd}
                onChange={(e) =>
                  patch({ buttons: scene.buttons.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })
                }
              />
              <span className="chars">
                {b.label.length}/{LIMITS.buttonChars}
              </span>
              <select
                aria-label="이어질 장면"
                value={b.target_scene_id ?? ''}
                onFocus={showEnd}
                onChange={(e) => {
                  let target: string | null = e.target.value || null
                  if (target === '__new__') target = createScene().id
                  patch({
                    buttons: scene.buttons.map((x, j) => (j === i ? { ...x, target_scene_id: target } : x)),
                  })
                }}
              >
                <option value="">이어질 장면 고르기</option>
                {branch.scenes
                  .filter((s) => s.id !== scene.id && s.id !== branch.scenes[0].id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      → {s.title.trim() || '제목 없음'}
                    </option>
                  ))}
                {!full && <option value="__new__">＋ 새 장면 만들기</option>}
              </select>
              <button
                className="icon"
                aria-label="선택지 지우기"
                onClick={() => patch({ buttons: scene.buttons.filter((_, j) => j !== i) })}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="btn"
            disabled={scene.buttons.length >= LIMITS.buttons}
            onClick={() => {
              patch({ buttons: [...scene.buttons, { label: '', target_scene_id: null }] })
              showEnd()
            }}
          >
            ＋ 선택지
          </button>
        </section>
      )}

      {!single && <section className="panel">
        <h2>점검</h2>
        {problems.length === 0 ? (
          <p className="ok">고칠 곳이 없어요.</p>
        ) : (
          <ul className="problems">
            {problems.map((p, i) => (
              <li key={i}>
                <button onClick={() => select(p.sceneId)}>{p.text}</button>
              </li>
            ))}
          </ul>
        )}
      </section>}
    </div>
  )
}
