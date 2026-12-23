// 로컬 개발용 서버. Supabase 없이 같은 DB 구조와 같은 서버 함수를 이 컴퓨터에서 돌린다.
// DB는 .localdb 폴더에 남는다. 지우면 처음부터 다시 시작한다.
import { PGlite } from '@electric-sql/pglite'
import { createHmac, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import type { Plugin } from 'vite'
import { ApiError, handle, type Db, type Storage } from '../supabase/functions/_shared/handlers.ts'

function wrap(pg: { query: (text: string, params?: any[]) => Promise<{ rows: any[] }> }): Db {
  return {
    query: async (text, params = []) => (await pg.query(text, params as any[])).rows,
    tx: (fn) => (pg as any).transaction((t: any) => fn(wrap(t))),
  }
}

async function openDb(root: string): Promise<Db> {
  const pg = new PGlite(join(root, '.localdb'))
  await pg.exec('create table if not exists _migrations (name text primary key)')
  const dir = join(root, 'supabase/migrations')
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const done = await pg.query('select 1 from _migrations where name = $1', [name])
    if (done.rows.length) continue
    await pg.exec(readFileSync(join(dir, name), 'utf8'))
    await pg.query('insert into _migrations (name) values ($1)', [name])
  }
  return wrap(pg)
}

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export function localApi(env: Record<string, string>): Plugin {
  const teacherTokens = new Set<string>()
  let db: Promise<Db> | null = null

  // 사진은 .localfiles 폴더에 둔다. 주소에는 만료 시각과 서명을 붙인다.
  let filesDir = ''
  const secret = randomBytes(32)
  const sign = (path: string, exp: number) => createHmac('sha256', secret).update(`${path}:${exp}`).digest('hex')
  const filePath = (path: string) => {
    const full = normalize(join(filesDir, path))
    if (!full.startsWith(filesDir)) throw new ApiError('bad_request', '잘못된 경로예요.')
    return full
  }
  const storage: Storage = {
    async put(path, bytes) {
      mkdirSync(dirname(filePath(path)), { recursive: true })
      writeFileSync(filePath(path), bytes)
    },
    async remove(paths) {
      for (const p of paths) rmSync(filePath(p), { force: true })
    },
    async signedUrl(path, seconds) {
      const exp = Math.floor(Date.now() / 1000) + seconds
      return `/api/file?path=${encodeURIComponent(path)}&exp=${exp}&sig=${sign(path, exp)}`
    },
  }

  return {
    name: 'gallae-local-api',
    apply: 'serve',
    configureServer(server) {
      db = openDb(server.config.root)
      filesDir = join(server.config.root, '.localfiles')
      // 실제 서비스에서는 매일 한 번 예약 실행한다. 로컬에서는 켤 때와 한 시간마다 돌린다.
      const runCleanup = async () => {
        try {
          await handle('cleanup', {}, { db: await db!, storage, studentToken: null, isTeacher: false, isCron: true })
        } catch (e) {
          console.error(e)
        }
      }
      void runCleanup()
      const cleanupTimer = setInterval(runCleanup, 60 * 60 * 1000)
      server.httpServer?.on('close', () => clearInterval(cleanupTimer))
      server.middlewares.use('/api', async (req, res) => {
        const send = (status: number, data: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(data))
        }
        try {
          if (req.method === 'GET' && (req.url ?? '').startsWith('/file')) {
            const q = new URL(req.url!, 'http://localhost').searchParams
            const path = q.get('path') ?? ''
            const exp = Number(q.get('exp'))
            if (q.get('sig') !== sign(path, exp) || exp < Date.now() / 1000 || !existsSync(filePath(path))) {
              res.statusCode = 403
              return res.end()
            }
            res.setHeader('Content-Type', TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream')
            res.setHeader('Cache-Control', 'private, max-age=600')
            return res.end(readFileSync(filePath(path)))
          }
          const action = (req.url ?? '').split('?')[0].split('/').filter(Boolean).pop() ?? ''
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}

          // 로컬에서만 쓰는 선생님 로그인. 실제 서비스는 Supabase 로그인을 쓴다.
          if (action === 'teacherLogin') {
            if (body.email !== env.DEV_TEACHER_EMAIL || body.password !== env.DEV_TEACHER_PASSWORD) {
              throw new ApiError('wrong_login', '이메일이나 비밀번호가 맞지 않아요.', 403)
            }
            const token = randomBytes(24).toString('hex')
            teacherTokens.add(token)
            return send(200, { token })
          }

          const teacher = req.headers['x-gallae-teacher']
          const student = req.headers['x-gallae-token']
          const result = await handle(action, body, {
            db: await db!,
            storage,
            studentToken: typeof student === 'string' ? student : null,
            isTeacher: typeof teacher === 'string' && teacherTokens.has(teacher),
            googleKey: env.DEV_GOOGLE_API_KEY || process.env.GOOGLE_API_KEY || null,
          })
          send(200, result)
        } catch (e) {
          if (e instanceof ApiError) return send(e.status, { error: { code: e.code, message: e.message } })
          console.error(e)
          send(500, { error: { code: 'server', message: '서버에서 문제가 생겼어요.' } })
        }
      })
    },
  }
}
