// Supabase Edge Function. 주소: {SUPABASE_URL}/functions/v1/api/{기능 이름}
// 실제 내용은 ../_shared/handlers.ts 에 있다.
import postgres from 'npm:postgres@3'
import { ApiError, handle, type Db, type Storage } from '../_shared/handlers.ts'

declare const Deno: any

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false })

function wrap(s: any): Db {
  return {
    query: (text, params = []) => s.unsafe(text, params as any[]) as Promise<any[]>,
    tx: (fn) => s.begin((t: any) => fn(wrap(t))),
  }
}
const db = wrap(sql)

// 비공개 버킷 photos. 서버 함수만 service role 키로 읽고 쓴다.
const BUCKET = 'photos'
const storageUrl = `${Deno.env.get('SUPABASE_URL')}/storage/v1`
const serviceHeaders = () => ({ Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` })
const must = async (res: Response) => {
  if (!res.ok) throw new Error(`storage ${res.status}: ${await res.text()}`)
  return res
}
const storage: Storage = {
  async put(path, bytes, type) {
    await must(await fetch(`${storageUrl}/object/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { ...serviceHeaders(), 'Content-Type': type },
      body: bytes,
    }))
  },
  async remove(paths) {
    await must(await fetch(`${storageUrl}/object/${BUCKET}`, {
      method: 'DELETE',
      headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: paths }),
    }))
  },
  async signedUrl(path, seconds) {
    const res = await must(await fetch(`${storageUrl}/object/sign/${BUCKET}/${path}`, {
      method: 'POST',
      headers: { ...serviceHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresIn: seconds }),
    }))
    return `${storageUrl}${(await res.json()).signedURL}`
  },
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-gallae-token, x-gallae-teacher, x-gallae-cron',
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// 선생님은 Supabase 로그인으로 확인한다. TEACHER_EMAIL을 정해 두면 그 계정만 선생님으로 본다.
async function isTeacher(token: string | null, apikey: string | null): Promise<boolean> {
  if (!token) return false
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: apikey || Deno.env.get('SUPABASE_ANON_KEY') || '', Authorization: `Bearer ${token}` },
  })
  if (!res.ok) return false
  const user = await res.json()
  const only = Deno.env.get('TEACHER_EMAIL')
  return !only || user.email === only
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: { code: 'bad_request', message: 'POST만 받아요.' } }, 405)
  try {
    const action = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? ''
    const body = await req.json().catch(() => ({}))
    const result = await handle(action, body, {
      db,
      storage,
      studentToken: req.headers.get('x-gallae-token'),
      isTeacher: await isTeacher(req.headers.get('x-gallae-teacher'), req.headers.get('apikey')),
      googleKey: Deno.env.get('GOOGLE_API_KEY') ?? null,
      // 매일 도는 예약 실행(cleanup)은 CRON_SECRET으로 확인한다.
      isCron: !!Deno.env.get('CRON_SECRET') && req.headers.get('x-gallae-cron') === Deno.env.get('CRON_SECRET'),
    })
    return json(result)
  } catch (e) {
    if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, e.status)
    console.error(e)
    return json({ error: { code: 'server', message: '서버에서 문제가 생겼어요.' } }, 500)
  }
})
