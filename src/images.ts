import { useEffect, useState } from 'react'
import { call, errorText, type Auth } from './api'
import { LIMITS } from './types'

// 사진은 서버의 비공개 저장소에 둔다. 볼 때는 짧은 시간만 열리는 주소를 받아 온다.

export type ImageStatus = 'pending' | 'approved' | 'rejected'
type Entry = { url: string | null; status: ImageStatus; at: number }

let auth: Auth = {}
let roomId: string | undefined // 선생님이 올릴 때만 쓴다
const cache = new Map<string, Entry>()
const listeners = new Set<() => void>()
const wanted = new Set<string>()
let timer = 0

const URL_LIFE = 8 * 60 * 1000 // 주소는 10분 동안 열린다. 그 전에 새로 받는다.
const STATUS_LIFE = 30 * 1000 // 승인·반려 여부는 30초마다 다시 본다.

// 누구의 이름으로 사진을 올리고 볼지 정한다. 화면이 바뀔 때 부른다.
export function setImageAuth(next: Auth, teacherRoomId?: string) {
  if (next.student !== auth.student || next.teacher !== auth.teacher) cache.clear()
  auth = next
  roomId = teacherRoomId
}

const notify = () => listeners.forEach((fn) => fn())

// 공유 링크처럼 로그인 없이 볼 때: 서버가 같이 준 주소를 그대로 쓴다.
export function primeImages(urls: Record<string, string>) {
  const now = Date.now()
  for (const [id, url] of Object.entries(urls)) cache.set(id, { url, status: 'approved', at: now })
  notify()
}

async function fetchWanted() {
  const ids = [...wanted]
  wanted.clear()
  if (!ids.length || (!auth.student && !auth.teacher)) return
  try {
    const res = await call<{ images: Record<string, { status: ImageStatus; url: string | null }> }>('imageUrls', { ids }, auth)
    const now = Date.now()
    for (const id of ids) {
      const got = res.images[id]
      const old = cache.get(id)
      if (!got) {
        cache.set(id, { url: null, status: 'pending', at: now })
      } else if (old?.url && got.status === old.status && got.url && now - old.at < URL_LIFE) {
        // 주소가 아직 살아 있으면 그대로 둔다. 바꾸면 그림을 다시 내려받는다.
      } else {
        cache.set(id, { url: got.url, status: got.status, at: now })
      }
    }
    notify()
  } catch {
    // 연결이 끊긴 동안에는 받아 둔 주소를 그대로 쓴다.
  }
}

function want(id: string) {
  wanted.add(id)
  clearTimeout(timer)
  timer = window.setTimeout(fetchWanted, 30)
}

export function useImage(id: string | null): { url: string | null; status: ImageStatus | null } {
  const [, bump] = useState(0)
  useEffect(() => {
    if (!id) return
    const update = () => bump((n) => n + 1)
    listeners.add(update)
    if (!cache.has(id)) want(id)
    const t = setInterval(() => want(id), STATUS_LIFE)
    return () => {
      listeners.delete(update)
      clearInterval(t)
    }
  }, [id])
  const entry = id ? cache.get(id) : undefined
  return { url: entry?.url ?? null, status: entry ? entry.status : null }
}

export const useImageUrl = (id: string | null) => useImage(id).url

export async function deleteImage(id: string) {
  cache.delete(id)
  try {
    await call('deleteImage', { id }, auth)
  } catch {
    // 못 지운 사진은 방을 지울 때 같이 지워진다.
  }
}

const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('open'))
    }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// 긴 변 1280px로 줄이고 다시 저장한 뒤 서버로 올린다. 다시 저장하면 위치 정보(EXIF)가 빠진다.
// kind 'char': 인물 그림처럼 투명한 부분을 살려야 할 때
export async function addImage(file: File, kind: 'bg' | 'char'): Promise<{ id: string } | { error: string }> {
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (file.type && !OK_TYPES.includes(file.type) && !isHeic) {
    return { error: 'JPG, PNG, WebP 사진만 올릴 수 있어요.' }
  }
  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    return {
      error: isHeic
        ? '이 브라우저는 HEIC 사진을 열 수 없어요. JPG나 PNG로 올려 주세요.'
        : '사진을 열 수 없어요. 다른 사진을 골라 주세요.',
    }
  }

  const alpha = kind === 'char' && (file.type === 'image/png' || file.type === 'image/webp')
  let blob: Blob | null = null
  for (const longSide of [LIMITS.imageLongSide, 960, 720]) {
    const scale = Math.min(1, longSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    // 투명한 그림은 WebP(안 되는 브라우저는 PNG로 저장됨), 사진은 JPG
    blob = await toBlob(canvas, alpha ? 'image/webp' : 'image/jpeg', 0.85)
    if (blob && blob.size <= LIMITS.imageBytes) break
    blob = null
  }
  if (!blob) return { error: '사진이 너무 커요. 다른 사진을 골라 주세요.' }

  try {
    const res = await call<{ id: string; status: ImageStatus }>(
      'uploadImage',
      { data: await toBase64(blob), kind, room_id: roomId },
      auth,
    )
    // 올린 사람 화면에는 바로 보인다.
    cache.set(res.id, { url: URL.createObjectURL(blob), status: res.status, at: Date.now() })
    return { id: res.id }
  } catch (e) {
    return { error: errorText(e) }
  }
}

// 장면 설명을 서버로 보내 그림을 만든다. 화풍은 서버가 작품에 맞춰 고정한다.
export async function drawImage(text: string): Promise<{ id: string } | { error: string }> {
  try {
    const res = await call<{ id: string; status: ImageStatus }>('drawImage', { text, room_id: roomId }, auth)
    return { id: res.id }
  } catch (e) {
    return { error: errorText(e) }
  }
}
