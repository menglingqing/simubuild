import { useEffect, useState } from 'react'
import { listProjects, type Project } from '../lib/api'
import { ProjectCard } from './ProjectCard'

export function ProjectList() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    listProjects()
      .then(setProjects)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  function handleDelete(id: string) {
    setProjects(prev => prev.filter(p => p.id !== id))
  }

  if (loading) return <div className="text-zinc-500 text-sm text-center py-8">加载中...</div>
  if (projects.length === 0) return null

  return (
    <div className="max-w-2xl mx-auto mt-12">
      <h2 className="text-sm font-medium text-zinc-500 mb-3">最近项目</h2>
      <div className="space-y-2">
        {projects.map(p => <ProjectCard key={p.id} project={p} onDelete={handleDelete} />)}
      </div>
    </div>
  )
}
