// 기본 제공 그림. 승인 없이 바로 쓴다.
// 그림 파일은 art/v2/prompts 의 글로 Google Gemini 이미지 생성 API가 그린 것이다. (art/README.md)
const full = import.meta.glob('./assets/art/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
const small = import.meta.glob('./assets/art/t/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

export type ArtGroup = '장소' | '인물' | '사물' | '앞부분'
export const ART_GROUPS: ArtGroup[] = ['장소', '인물', '사물', '앞부분']

const LIST: [string, string, ArtGroup][] = [
  ['l-classroom', '교실', '장소'],
  ['l-classroom-eve', '저녁 교실', '장소'],
  ['l-hallway', '복도', '장소'],
  ['l-library', '도서관', '장소'],
  ['l-science', '과학실', '장소'],
  ['l-yard', '운동장', '장소'],
  ['l-roof', '옥상', '장소'],
  ['l-stairs', '계단', '장소'],
  ['l-gate', '교문', '장소'],
  ['l-staff', '교무실', '장소'],
  ['l-storage', '창고', '장소'],
  ['l-busstop', '버스 정류장', '장소'],
  ['l-alley', '저녁 골목', '장소'],
  ['l-room', '방', '장소'],
  ['l-store', '편의점 앞', '장소'],
  ['l-park', '놀이터', '장소'],
  ['c-walk', '혼자 걷는 서윤', '인물'],
  ['c-write', '공책에 쓰는 서윤', '인물'],
  ['c-talk', '마주 선 둘', '인물'],
  ['c-run', '달리는 둘', '인물'],
  ['c-hide', '숨어서 보는 둘', '인물'],
  ['c-window', '창밖을 보는 서윤', '인물'],
  ['c-dohyun', '도현', '인물'],
  ['c-surprise', '놀란 서윤', '인물'],
  ['c-teacher', '선생님과 서윤', '인물'],
  ['c-stranger', '낯선 사람', '인물'],
  ['c-crowd', '모여든 아이들', '인물'],
  ['c-sit', '계단에 앉은 둘', '인물'],
  ['o-notebook', '펼친 공책', '사물'],
  ['o-closed', '덮인 공책', '사물'],
  ['o-torn', '찢긴 자리', '사물'],
  ['o-note', '쪽지', '사물'],
  ['o-glass', '깨진 창', '사물'],
  ['o-pot', '화분', '사물'],
  ['o-clock', '시계', '사물'],
  ['o-locker', '사물함', '사물'],
  ['o-door', '문틈의 빛', '사물'],
  ['o-rain', '비 오는 창', '사물'],
  ['o-night', '밤하늘', '사물'],
  ['p1', '도서관의 서윤', '앞부분'],
  ['p2', '첫 장', '앞부분'],
  ['p3', '과학실', '앞부분'],
  ['p4', '분실물 상자', '앞부분'],
  ['p5', '빈 화분 자리', '앞부분'],
  ['p6', '끊긴 문장', '앞부분'],
]

export const BACKGROUNDS: { id: string; name: string; group: ArtGroup; src: string; thumb: string }[] = LIST.filter(
  ([id]) => full[`./assets/art/${id}.jpg`],
).map(([id, name, group]) => ({
  id,
  name,
  group,
  src: full[`./assets/art/${id}.jpg`],
  thumb: small[`./assets/art/t/${id}.jpg`] ?? full[`./assets/art/${id}.jpg`],
}))

// 예전 그림 이름으로 저장된 장면은 비슷한 새 그림으로 보여 준다.
const OLD: Record<string, string> = {
  classroom: 'l-classroom',
  hallway: 'l-hallway',
  yard: 'l-yard',
  room: 'l-room',
  street: 'l-alley',
}

export function findArt(id: string) {
  return BACKGROUNDS.find((b) => b.id === (OLD[id] ?? id)) ?? BACKGROUNDS[0]
}

export function artSrc(id: string): string {
  return findArt(id)?.src ?? ''
}

export function BackgroundArt({ id, thumb }: { id: string; thumb?: boolean }) {
  const art = findArt(id)
  if (!art) return null
  return <img className="preset-bg" src={thumb ? art.thumb : art.src} alt="" draggable={false} loading={thumb ? 'lazy' : undefined} />
}
