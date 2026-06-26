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

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-600 rounded-full animate-spin mx-auto" />
        <p className="text-sm text-zinc-400 mt-3">加载项目中...</p>
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-3xl mb-3">🚀</div>
        <p className="text-sm text-zinc-500">还没有项目</p>
        <p className="text-xs text-zinc-400 mt-1">在上方输入需求，创建你的第一个 AI 应用</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-3">
      {projects.map(p => <ProjectCard key={p.id} project={p} onDelete={handleDelete} />)}
    </div>
  )
}
