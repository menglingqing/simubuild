import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { listProjects, deleteProject, type Project } from '../lib/api'

const STATUS_TABS = [
  { key: '', label: '全部' },
  { key: 'created', label: '创建' },
  { key: 'analyzing', label: '分析中' },
  { key: 'done', label: '完成' },
] as const

const STATUS_STYLE: Record<string, string> = {
  created: 'bg-slate-100 text-slate-500',
  analyzing: 'bg-orange-50 text-[#ff8a00]',
  architecting: 'bg-orange-50 text-[#ff8a00]',
  coding: 'bg-blue-50 text-blue-600',
  running: 'bg-purple-50 text-purple-600',
  done: 'bg-emerald-50 text-[#04b95f]',
  error: 'bg-red-50 text-red-500',
}

const STATUS_LABEL: Record<string, string> = {
  created: '创建',
  analyzing: '需求分析中',
  architecting: '页面架构中',
  coding: '代码生成中',
  running: '沙箱启动中',
  done: '已完成',
  error: '异常',
}

export function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deletingLoading, setDeletingLoading] = useState(false)

  useEffect(() => {
    listProjects().then(setProjects).catch(() => {}).finally(() => setLoading(false))
  }, [])

  const filtered = projects.filter(p => {
    if (filter && p.status !== filter) {
      // "分析中" includes analyzing/architecting/coding/running
      if (filter === 'analyzing' && !['analyzing', 'architecting', 'coding', 'running'].includes(p.status)) return false
      if (filter !== 'analyzing') return false
    }
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  async function handleDelete() {
    if (!deletingId) return
    setDeletingLoading(true)
    try {
      await deleteProject(deletingId)
      setProjects(prev => prev.filter(p => p.id !== deletingId))
    } catch { alert('删除失败') }
    finally { setDeletingLoading(false); setDeletingId(null) }
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="shrink-0 px-8 pt-8 pb-4">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">我的项目</h1>
            <p className="text-sm text-slate-400 mt-1">管理和查看所有 AI 生成的项目</p>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 h-[42px] px-5 rounded-lg bg-[#115cff] text-white font-bold text-sm shadow-[0_8px_18px_rgba(17,92,255,0.2)] hover:bg-blue-700 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            新建项目
          </Link>
        </div>

        {/* Search + Filters */}
        <div className="flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="搜索项目名称..."
              className="w-full pl-9 pr-4 py-2.5 border border-[#e3eaf7] rounded-lg text-sm bg-white/80 text-slate-700 placeholder:text-slate-300 focus:outline-none focus:border-blue-300"
            />
          </div>
          <div className="flex gap-1.5">
            {STATUS_TABS.map(tab => (
              <button
                key={tab.key}
                onClick={() => setFilter(tab.key)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  filter === tab.key
                    ? 'bg-[#115cff] text-white'
                    : 'bg-white/80 text-slate-500 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-auto px-8 pb-8">
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-6 h-6 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24">
            <div className="text-4xl mb-4">📂</div>
            <p className="text-slate-500 font-medium">
              {search || filter ? '没有匹配的项目' : '还没有项目'}
            </p>
            <p className="text-sm text-slate-400 mt-1">
              {search || filter ? '尝试调整筛选条件' : '返回首页创建你的第一个项目'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Table header */}
            <div className="grid grid-cols-[1fr_120px_160px_120px_60px] gap-4 px-4 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <span>项目名称</span>
              <span>状态</span>
              <span>更新时间</span>
              <span>操作</span>
              <span />
            </div>
            {filtered.map(p => (
              <div
                key={p.id}
                className="grid grid-cols-[1fr_120px_160px_120px_60px] gap-4 items-center px-4 py-3.5 rounded-xl bg-white/80 border border-[#e3eaf7] hover:shadow-sm transition-shadow"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800 truncate">{p.name}</div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">{p.prompt.slice(0, 60)}</div>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded-full inline-block w-fit ${STATUS_STYLE[p.status] || 'bg-slate-100 text-slate-500'}`}>
                  {STATUS_LABEL[p.status] || p.status}
                </span>
                <span className="text-xs text-slate-400">
                  {p.updated_at ? new Date(p.updated_at).toLocaleString('zh-CN') : '-'}
                </span>
                <div className="flex gap-2">
                  {p.status === 'done' && p.preview_url && (
                    <Link
                      to={`/projects/${p.id}/workspace`}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#f5f7fb] text-slate-700 hover:bg-blue-50 hover:text-[#115cff] transition-colors"
                    >
                      预览
                    </Link>
                  )}
                  {p.status !== 'done' && (
                    <Link
                      to={`/projects/${p.id}/workspace`}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#f5f7fb] text-slate-700 hover:bg-blue-50 hover:text-[#115cff] transition-colors"
                    >
                      继续
                    </Link>
                  )}
                </div>
                <button
                  onClick={() => setDeletingId(p.id)}
                  className="justify-self-center text-slate-300 hover:text-red-400 transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Delete modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDeletingId(null)} />
          <div className="relative bg-white border border-zinc-200 rounded-xl p-6 w-80 shadow-2xl">
            <h3 className="text-sm font-medium text-zinc-800 mb-2">确认删除</h3>
            <p className="text-sm text-zinc-400 mb-6">将永久删除该项目，包括所有生成的文件和预览容器。此操作不可撤销。</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeletingId(null)} disabled={deletingLoading} className="px-4 py-2 text-xs text-zinc-500 hover:text-zinc-700">取消</button>
              <button onClick={handleDelete} disabled={deletingLoading} className="px-4 py-2 text-xs bg-red-600 text-white rounded-lg hover:bg-red-500 disabled:opacity-50">
                {deletingLoading ? '删除中...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
