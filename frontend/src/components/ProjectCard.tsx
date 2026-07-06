import { useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteProject, type Project } from '../lib/api'

interface Props {
  project: Project
  onDelete: (id: string) => void
}

const STATUS_LABEL: Record<string, string> = {
  created: '已创建',
  analyzing: '分析中',
  architecting: '架构中',
  coding: '生成中',
  running: '运行中',
  modifying: '调整中',
  done: '已完成',
  error: '异常',
}

export function ProjectCard({ project, onDelete }: Props) {
  const statusColor = project.status === 'done' ? 'text-green-400' :
    project.status === 'error' ? 'text-red-400' : 'text-zinc-500'
  const [showDialog, setShowDialog] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function handleConfirm() {
    setDeleting(true)
    try {
      await deleteProject(project.id)
      onDelete(project.id)
    } catch {
      alert('删除失败，请重试')
    } finally {
      setDeleting(false)
      setShowDialog(false)
    }
  }

  return (
    <>
      <div className="flex items-center justify-between p-4 bg-white border border-zinc-200 rounded-xl hover:shadow-sm transition-shadow">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium text-zinc-800 truncate">{project.name}</div>
          <div className="flex items-center gap-2 mt-1">
            <span className={`text-xs ${statusColor}`}>{STATUS_LABEL[project.status] || project.status}</span>
            {project.updated_at && (
              <span className="text-xs text-zinc-400">
                {new Date(project.updated_at).toLocaleString('zh-CN')}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 ml-4">
          <Link
            to={`/projects/${project.id}/workspace`}
            className="text-xs px-3 py-1.5 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors"
          >
            {project.status === 'done' ? '继续编辑' : '继续'}
          </Link>
          <button
            onClick={() => setShowDialog(true)}
            className="text-xs px-3 py-1.5 text-zinc-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
          >
            删除
          </button>
        </div>
      </div>

      {/* Confirm Dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !deleting && setShowDialog(false)}
          />
          {/* Dialog */}
          <div className="relative bg-zinc-50 border border-zinc-300 rounded-xl p-6 w-80 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-2">确认删除</h3>
            <p className="text-sm text-zinc-400 mb-6">
              将永久删除项目「{project.name}」，包括所有生成的文件和预览容器。此操作不可撤销。
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowDialog(false)}
                disabled={deleting}
                className="px-4 py-2 text-xs text-zinc-400 hover:text-zinc-800 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleConfirm}
                disabled={deleting}
                className="px-4 py-2 text-xs bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-50 transition-colors"
              >
                {deleting ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
