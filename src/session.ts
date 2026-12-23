export type StudentSession = {
  token: string
  code: string
  resume_code: string
  student: { id: string; nickname: string; group_name: string }
}

const STUDENT_KEY = 'gallae.student'
const TEACHER_KEY = 'gallae.teacher'

export function loadStudent(): StudentSession | null {
  try {
    const raw = localStorage.getItem(STUDENT_KEY)
    return raw ? (JSON.parse(raw) as StudentSession) : null
  } catch {
    return null
  }
}

export function saveStudent(s: StudentSession | null) {
  if (s) localStorage.setItem(STUDENT_KEY, JSON.stringify(s))
  else localStorage.removeItem(STUDENT_KEY)
}

// 선생님 로그인은 창을 닫으면 풀린다.
export const loadTeacher = () => sessionStorage.getItem(TEACHER_KEY)
export function saveTeacher(token: string | null) {
  if (token) sessionStorage.setItem(TEACHER_KEY, token)
  else sessionStorage.removeItem(TEACHER_KEY)
}
