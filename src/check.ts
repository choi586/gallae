import type { Branch } from './types'

export type Problem = { sceneId: string; text: string }

// 연결되지 않은 선택지, 빈 장면, 갈 수 없는 장면, 결말 표시가 없는 끝 장면
export function checkBranch(branch: Branch): Problem[] {
  const problems: Problem[] = []
  const ids = new Set(branch.scenes.map((s) => s.id))

  const reachable = new Set<string>()
  const queue = branch.scenes.length ? [branch.scenes[0].id] : []
  while (queue.length) {
    const id = queue.pop()!
    if (reachable.has(id)) continue
    reachable.add(id)
    const scene = branch.scenes.find((s) => s.id === id)
    if (!scene || scene.is_ending) continue
    for (const b of scene.buttons) {
      if (b.target_scene_id && ids.has(b.target_scene_id)) queue.push(b.target_scene_id)
    }
  }

  for (const s of branch.scenes) {
    const name = s.title.trim() || '제목 없는 장면'
    if (!s.lines.some((l) => l.text.trim())) {
      problems.push({ sceneId: s.id, text: `‘${name}’에 대사가 없어요.` })
    }
    if (!reachable.has(s.id)) {
      problems.push({ sceneId: s.id, text: `‘${name}’으로 가는 선택지가 없어요.` })
    }
    if (!s.is_ending) {
      if (s.buttons.length === 0) {
        problems.push({ sceneId: s.id, text: `‘${name}’에 선택지도 결말 표시도 없어요.` })
      }
      s.buttons.forEach((b, i) => {
        if (!b.target_scene_id || !ids.has(b.target_scene_id)) {
          problems.push({ sceneId: s.id, text: `‘${name}’의 선택지 ${i + 1}이 장면에 연결되지 않았어요.` })
        } else if (!b.label.trim()) {
          problems.push({ sceneId: s.id, text: `‘${name}’의 선택지 ${i + 1}에 문구가 없어요.` })
        }
      })
    }
  }
  return problems
}
