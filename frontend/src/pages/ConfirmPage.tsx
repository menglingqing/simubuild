import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProject, type Project } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { RequirementSummary } from '../components/RequirementSummary'

export function ConfirmPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [project, setProject] = useState<Project | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) return
    getProject(id)
      .then(setProject)
      .catch(() => navigate('/'))
      .finally(() => setLoading(false))
  }, [id, navigate])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-zinc-500">加载中...</p>
      </div>
    )
  }

  if (!project?.requirement_spec) {
    navigate(`/projects/${id}/generating`)
    return null
  }

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <RequirementSummary spec={project.requirement_spec} />
        <div className="flex justify-center gap-4">
          <button
            onClick={() => navigate('/')}
            className="px-6 py-2.5 border border-zinc-700 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            修改需求
          </button>
          <button
            onClick={() => navigate(`/projects/${id}/generating`)}
            className="px-6 py-2.5 bg-zinc-100 text-zinc-900 rounded-lg font-medium hover:bg-zinc-200 transition-colors"
          >
            确认生成
          </button>
        </div>
      </main>
    </>
  )
}
