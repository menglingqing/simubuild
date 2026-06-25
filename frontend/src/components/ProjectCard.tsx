import { Link } from 'react-router-dom'
import type { Project } from '../lib/api'

export function ProjectCard({ project }: { project: Project }) {
  const statusColor = project.status === 'done' ? 'text-green-400' :
    project.status === 'error' ? 'text-red-400' : 'text-zinc-500'

  return (
    <div className="flex items-center justify-between p-4 bg-zinc-900 border border-zinc-800 rounded-xl">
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
      </div>
    </div>
  )
}
