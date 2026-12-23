import { useState } from 'react'
import { call } from './api'
import { Group } from './components/Group'
import { Join } from './components/Join'
import { Shared } from './components/Shared'
import { Story } from './components/Story'
import { Teacher } from './components/Teacher'
import { Workspace } from './components/Workspace'
import { setImageAuth } from './images'
import { loadStudent, saveStudent, type StudentSession } from './session'

// 앱이 놓인 자리. 보통 '/', GitHub Pages에서는 '/gallae/'
const BASE = import.meta.env.BASE_URL

// 주소가 /teacher 면 선생님 화면, 그 밖에는 학생 화면
export default function App() {
  const [session, setSession] = useState<StudentSession | null>(loadStudent)
  const [view, setView] = useState<'group' | 'edit' | 'story'>('group')

  const path = '/' + location.pathname.slice(BASE.length)
  if (path.startsWith('/teacher')) return <Teacher />
  const share = path.match(/^\/share\/([0-9a-f]+)/)
  if (share) return <Shared token={share[1]} />

  if (!session) {
    return (
      <Join
        onJoined={(s) => {
          saveStudent(s)
          setSession(s)
          setView('group')
          history.replaceState(null, '', BASE)
        }}
      />
    )
  }

  setImageAuth({ student: session.token })

  const leave = () => {
    saveStudent(null)
    setSession(null)
  }

  if (view === 'edit') {
    return <Workspace key={session.token} session={session} onLeave={leave} onBack={() => setView('group')} />
  }
  if (view === 'story') {
    return <Story load={() => call('getStory', {}, { student: session.token })} onBack={() => setView('group')} />
  }
  return <Group session={session} onEdit={() => setView('edit')} onStory={() => setView('story')} onLeave={leave} />
}
