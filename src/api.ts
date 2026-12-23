// 서버 함수 부르기. VITE_SUPABASE_URL이 있으면 Supabase로, 없으면 로컬 개발 서버(/api)로 보낸다.

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

// 인터넷이 끊겨 서버에 닿지 못한 경우
export class OfflineError extends Error {}

export type Auth = { student?: string; teacher?: string }

export async function call<T = any>(action: string, body: unknown = {}, auth: Auth = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (auth.student) headers['x-gallae-token'] = auth.student
  if (auth.teacher) headers['x-gallae-teacher'] = SUPABASE_URL ? await freshTeacherToken(auth.teacher) : auth.teacher
  let url = `/api/${action}`
  if (SUPABASE_URL) {
    url = `${SUPABASE_URL}/functions/v1/api/${action}`
    headers.apikey = ANON_KEY ?? ''
    headers.Authorization = `Bearer ${ANON_KEY ?? ''}`
  }

  let res: Response
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
  } catch {
    throw new OfflineError()
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status >= 502 && res.status <= 504) throw new OfflineError()
    throw new ApiError(data?.error?.code ?? 'server', data?.error?.message ?? '서버에서 문제가 생겼어요.', res.status)
  }
  return data as T
}

export async function teacherLogin(email: string, password: string): Promise<string> {
  if (!SUPABASE_URL) return (await call<{ token: string }>('teacherLogin', { email, password })).token
  let res: Response
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY ?? '' },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new OfflineError()
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.access_token) throw new ApiError('wrong_login', '이메일이나 비밀번호가 맞지 않아요.', 403)
  keepRefresh(data)
  return data.access_token
}

// Supabase 로그인 토큰은 1시간 뒤 끝난다. 끝나기 5분 전부터는 새로 받아서 쓴다.
const REFRESH_KEY = 'gallae.teacher.refresh'
type Refresh = { access: string; refresh: string; until: number }
let refreshing: Promise<string> | null = null

function keepRefresh(data: any) {
  const r: Refresh = { access: data.access_token, refresh: data.refresh_token, until: Date.now() + (data.expires_in ?? 3600) * 1000 }
  sessionStorage.setItem(REFRESH_KEY, JSON.stringify(r))
}

async function freshTeacherToken(fallback: string): Promise<string> {
  let r: Refresh | null = null
  try {
    r = JSON.parse(sessionStorage.getItem(REFRESH_KEY) ?? 'null')
  } catch {
    r = null
  }
  if (!r?.refresh) return fallback
  if (Date.now() < r.until - 5 * 60 * 1000) return r.access
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON_KEY ?? '' },
        body: JSON.stringify({ refresh_token: r!.refresh }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.access_token) return r!.access
      keepRefresh(data)
      return data.access_token as string
    } catch {
      return r!.access
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

export function errorText(e: unknown): string {
  if (e instanceof OfflineError) return '인터넷 연결을 확인해 주세요.'
  if (e instanceof ApiError) return e.message
  return '문제가 생겼어요. 다시 해 주세요.'
}
