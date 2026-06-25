import { useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteProject, type Project } from '../lib/api'

interface Props {
  project: Project
  onDelete: (id: string) => void
}

export function ProjectCard({ project, onDelete }: Props) {
  const statusColor = project.status === 'done' ? 'text-green-400' :
    project.status === 'error' ? 'text-red-400' : 'text-zinc-500'
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setDeleting(true)
    try {
      await deleteProject(project.id)
      onDelete(project.id)
    } catch {
      alert('删除失败，请重试')
    } finally {
      setDeleting(false)
      setConfirming(false)
    }
  }

  function handleCancel() {
    setConfirming(false)
  }

  return (
    <div className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl group">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-zinc-200 truncate">{project.name}</div>
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-xs ${statusColor}`}>{project.status}</span>
          {project.updated_at && (
            <span className="text-xs text-zinc-600">
              {new Date(project.updated_at).toLocaleString('zh-CN')}
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4">
        {project.preview_url && (
          <Link
            to={`/projects/${project.id}/preview`}
            className="text-xs px-3 py-1.5 bg-zinc-800 rounded-lg hover:bg-zinc-700 transition-colors"
          >
            预览
          </Link>
        )}
        {confirming ? (
          <div className="flex items-center gap-1">
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="text-xs px-3 py-1.5 bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-50 transition-colors"
            >
              {deleting ? '删除中...' : '确认删除'}
            </button>
            <button
              onClick={handleCancel}
              disabled={deleting}
              className="text-xs px-2 py-1.5 text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              取消
            </button>
          </div>
        ) : (
          <button
            onClick={handleDelete}
            className="text-xs px-3 py-1.5 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
          >
            删除
          </button>
        )}
      </div>
    </div>
  )
}
