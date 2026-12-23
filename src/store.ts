import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, OfflineError, call } from './api'
import type { StudentSession } from './session'
import type { Branch, Scene } from './types'

export type SaveState = 'saved' | 'saving' | 'offline' | 'error'
export type RoomInfo = { title: string; common_scene: Scene; locked: boolean; intro?: string | null }

// 기기에 두는 임시 저장본. 아직 서버에 못 보낸 장면(dirty)과 지운 장면(deleted)을 같이 적어 둔다.
type Cache = { scenes: Scene[]; dirty: string[]; deleted: string[] }

const cacheKey = (studentId: string) => `gallae.branch.${studentId}`

function readCache(studentId: string): Cache | null {
  try {
    const raw = localStorage.getItem(cacheKey(studentId))
    const data = raw ? (JSON.parse(raw) as Cache) : null
    return data && Array.isArray(data.scenes) ? data : null
  } catch {
    return null
  }
}

// 입력을 멈추고 1초 뒤 서버에 자동 저장. 연결이 끊기면 기기에 두었다가 다시 연결될 때 보낸다.
export function useBranch(session: StudentSession, onSignedOut: () => void) {
  const [branch, setBranchState] = useState<Branch | null>(null)
  const [room, setRoom] = useState<RoomInfo | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')

  const ref = useRef({
    branch: null as Branch | null,
    dirty: new Set<string>(),
    deleted: [] as string[],
    busy: false,
    timer: 0,
    alive: true,
  })
  const auth = { student: session.token }
  const studentId = session.student.id

  const writeCache = () => {
    const s = ref.current
    if (!s.branch) return
    try {
      const cache: Cache = { scenes: s.branch.scenes, dirty: [...s.dirty], deleted: s.deleted }
      localStorage.setItem(cacheKey(studentId), JSON.stringify(cache))
    } catch {
      // 기기 저장 공간이 없어도 서버 저장은 계속한다.
    }
  }

  const setBranch = (b: Branch) => {
    ref.current.branch = b
    setBranchState(b)
  }

  const flush = async () => {
    const s = ref.current
    if (!s.alive || !s.branch) return
    if (s.busy) return schedule(500)
    s.busy = true
    try {
      while (s.deleted.length) {
        await call('deleteScene', { id: s.deleted[0] }, auth)
        s.deleted = s.deleted.slice(1)
      }
      // 새로 만든 장면을 먼저 보내야 그 장면으로 가는 선택지가 연결된다.
      const pending = s.branch.scenes
        .filter((sc) => s.dirty.has(sc.id))
        .sort((a, b) => Number(a.version !== undefined) - Number(b.version !== undefined))
      for (const sent of pending) {
        let res = await call('saveScene', { scene: sent, version: sent.version }, auth)
        if (res.conflict) {
          const mine = confirm(
            `‘${sent.title.trim() || '제목 없는 장면'}’을 다른 창에서 먼저 저장했어요.\n\n확인: 이 창의 내용을 쓴다\n취소: 다른 창의 내용을 쓴다`,
          )
          if (mine) {
            res = await call('saveScene', { scene: sent, force: true }, auth)
          } else {
            const theirs = res.scene as Scene
            s.dirty.delete(sent.id)
            setBranch({ scenes: s.branch!.scenes.map((x) => (x.id === sent.id ? theirs : x)) })
            continue
          }
        }
        const current = s.branch!.scenes.find((x) => x.id === sent.id)
        if (!current) continue
        if (current === sent) s.dirty.delete(sent.id) // 보내는 사이에 더 고치지 않았을 때만
        setBranch({
          scenes: s.branch!.scenes.map((x) => (x.id === sent.id ? { ...x, version: res.version } : x)),
        })
      }
      s.busy = false
      writeCache()
      if (!s.alive) return
      if (s.dirty.size || s.deleted.length) schedule(1000)
      else setSaveState('saved')
    } catch (e) {
      s.busy = false
      writeCache()
      if (!s.alive) return
      if (e instanceof OfflineError) {
        setSaveState('offline')
        schedule(5000, true)
      } else if (e instanceof ApiError && e.status === 401) {
        onSignedOut()
      } else {
        setSaveState('error')
        setMessage(e instanceof ApiError ? e.message : '저장하지 못했어요.')
      }
    }
  }

  // 화면을 떠나기 전에 남은 내용을 바로 보낸다.
  const flushNow = async () => {
    const s = ref.current
    clearTimeout(s.timer)
    while (s.busy) await new Promise((r) => setTimeout(r, 100))
    if (s.dirty.size || s.deleted.length) await flush()
    clearTimeout(s.timer)
  }

  const schedule = (ms: number, keepState = false) => {
    const s = ref.current
    clearTimeout(s.timer)
    if (!keepState) setSaveState('saving')
    s.timer = window.setTimeout(flush, ms)
  }

  const change = (next: Branch, dirtyIds: string[]) => {
    const s = ref.current
    dirtyIds.forEach((id) => s.dirty.add(id))
    setBranch(next)
    setMessage('')
    writeCache()
    schedule(1000)
  }

  const load = async () => {
    const s = ref.current
    setLoadError('')
    const cache = readCache(studentId)
    try {
      const res = await call('getMyBranch', {}, auth)
      if (!s.alive) return
      let scenes = res.scenes as Scene[]
      if (cache && (cache.dirty.length || cache.deleted.length)) {
        // 서버에 못 보낸 내용이 기기에 남아 있으면 그것을 위에 얹고 다시 보낸다.
        scenes = scenes.filter((x) => !cache.deleted.includes(x.id))
        for (const id of cache.dirty) {
          const local = cache.scenes.find((x) => x.id === id)
          if (!local) continue
          const i = scenes.findIndex((x) => x.id === id)
          if (i >= 0) scenes[i] = local
          else scenes.push(local)
        }
        s.dirty = new Set(cache.dirty)
        s.deleted = [...cache.deleted]
      }
      setRoom(res.room)
      setBranch({ scenes })
      writeCache()
      if (s.dirty.size || s.deleted.length) schedule(0)
    } catch (e) {
      if (!s.alive) return
      if (e instanceof ApiError && e.status === 401) return onSignedOut()
      if (e instanceof OfflineError && cache) {
        s.dirty = new Set(cache.dirty)
        s.deleted = [...cache.deleted]
        setBranch({ scenes: cache.scenes })
        setSaveState('offline')
        schedule(5000, true)
        return
      }
      setLoadError(e instanceof ApiError ? e.message : '불러오지 못했어요. 인터넷 연결을 확인해 주세요.')
    }
  }

  useEffect(() => {
    const s = ref.current
    s.alive = true
    void load()
    const retry = () => {
      if (s.dirty.size || s.deleted.length) schedule(0, true)
    }
    const offline = () => setSaveState('offline')
    window.addEventListener('online', retry)
    window.addEventListener('offline', offline)
    return () => {
      s.alive = false
      clearTimeout(s.timer)
      window.removeEventListener('online', retry)
      window.removeEventListener('offline', offline)
    }
  }, [session.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const updateScene = useCallback((id: string, patch: Partial<Scene>) => {
    const b = ref.current.branch
    if (!b) return
    change({ scenes: b.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)) }, [id])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const addScene = useCallback((scene: Scene) => {
    const b = ref.current.branch
    if (!b) return
    change({ scenes: [...b.scenes, scene] }, [scene.id])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 지운 장면으로 가던 선택지는 연결을 끊는다. 서버도 같은 일을 하므로 다시 보내지 않는다.
  const deleteScene = useCallback((id: string) => {
    const s = ref.current
    if (!s.branch) return
    const target = s.branch.scenes.find((x) => x.id === id)
    s.dirty.delete(id)
    if (target?.version !== undefined) s.deleted = [...s.deleted, id]
    change(
      {
        scenes: s.branch.scenes
          .filter((x) => x.id !== id)
          .map((x) =>
            x.buttons.some((b) => b.target_scene_id === id)
              ? { ...x, buttons: x.buttons.map((b) => (b.target_scene_id === id ? { ...b, target_scene_id: null } : b)) }
              : x,
          ),
      },
      [],
    )
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return { branch, room, saveState, loadError, message, reload: load, flushNow, updateScene, addScene, deleteScene }
}
