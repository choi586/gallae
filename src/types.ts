// 사양서의 scenes 테이블과 같은 모양으로 둔다. 서버를 붙일 때 그대로 보낸다.

export type Line = { speaker: string; text: string }
export type Button = { label: string; target_scene_id: string | null }

export type Background =
  | { kind: 'preset'; id: string }
  | { kind: 'image'; id: string; x: number; y: number } // x, y: 보이는 위치(0~100%)

export type Character =
  | null
  | { kind: 'preset'; id: string }
  | { kind: 'image'; id: string }

export type CharPosition = 'left' | 'center' | 'right'

export type Scene = {
  id: string
  title: string
  bg: Background
  char: Character
  char_position: CharPosition
  lines: Line[]
  buttons: Button[]
  is_ending: boolean
  hidden?: boolean // 선생님이 숨긴 장면. 모둠 작품에 나오지 않는다.
  photo_pending?: boolean // 모둠 작품에서만: 남이 올린 사진이 아직 승인 전이다.
  version?: number // 서버에 저장된 판 번호. 아직 서버에 없는 장면은 비어 있다.
  next?: string // 앞부분에서만: 선택지 없이 바로 이어지는 장면
  fx?: 'flash' // 앞부분에서만: 장면이 바뀔 때 번쩍임
}

export type Branch = {
  scenes: Scene[] // 첫 번째가 시작 장면
}

export const LIMITS = {
  scenes: 8,
  lines: 10,
  lineChars: 60,
  buttons: 3,
  buttonChars: 20,
  groupChoices: 6,
  reasonChars: 60,
  titleChars: 20,
  speakerChars: 10,
  imageLongSide: 1280,
  imageBytes: 2 * 1024 * 1024,
  drawChars: 120,
} as const

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function newScene(title: string, partial: Partial<Scene> = {}): Scene {
  return {
    id: newId(),
    title,
    bg: { kind: 'preset', id: 'l-classroom' },
    char: null,
    char_position: 'center',
    lines: [],
    buttons: [],
    is_ending: false,
    ...partial,
  }
}

// 기본 틀: 전개 1개와 결말 2개가 미리 연결되어 있다.
export function newBranch(): Branch {
  const end1 = newScene('결말 1', { is_ending: true })
  const end2 = newScene('결말 2', { is_ending: true })
  const start = newScene('전개', {
    buttons: [
      { label: '', target_scene_id: end1.id },
      { label: '', target_scene_id: end2.id },
    ],
  })
  return { scenes: [start, end1, end2] }
}
