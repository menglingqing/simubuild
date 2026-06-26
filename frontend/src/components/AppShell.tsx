import { Link, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'

const NAV_ITEMS = [
  { href: '/', label: '工作台', icon: '⌂', exact: true },
  { href: '/marketplace', label: '探索技能', icon: '⌘', badge: 'NEW' },
  { href: '/', label: '我的项目', icon: '▣' },
  { href: '/marketplace?type=template', label: '模板中心', icon: '⌗' },
  { href: '#', label: '知识库', icon: '◴', reserve: '预留' },
  { href: '#', label: '设置', icon: '⚙' },
]

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()

  return (
    <div className="flex h-screen overflow-hidden bg-[#f5f8ff]">
      {/* ── Sidebar ── */}
      <aside className="w-[240px] shrink-0 flex flex-col border-r border-[#e3eaf7] bg-white/80 backdrop-blur-xl">
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 h-[88px] border-b border-[#e3eaf7]">
          <div className="grid place-items-center w-8 h-8 rounded-[10px] text-white bg-gradient-to-br from-[#763cff] to-[#bb57ff] font-black text-[22px] shadow-lg shadow-purple-300/30">
            ϟ
          </div>
          <div>
            <strong className="block text-[18px] tracking-tight text-slate-800">SimuBuild</strong>
            <span className="block mt-0.5 text-[13px] text-slate-400">AI Application Factory</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="grid gap-2 p-5">
          {NAV_ITEMS.map(item => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href.replace('?type=template', ''))
            return (
              <Link
                key={item.label}
                to={item.href}
                className={`flex items-center gap-3.5 min-h-[52px] px-3 rounded-[10px] font-semibold text-sm transition-colors
                  ${active
                    ? 'text-[#075bff] bg-blue-50'
                    : 'text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <span className="grid place-items-center w-[22px] h-[22px]">{item.icon}</span>
                <span>{item.label}</span>
                {item.badge && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-red-50 text-[#ff3c58] text-[11px] font-bold">NEW</span>
                )}
                {item.reserve && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 text-[11px]">{item.reserve}</span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className="flex-1" />

        {/* Footer card */}
        <div className="m-5 p-5 border border-[#e3eaf7] rounded-[10px] bg-gradient-to-br from-[#f4f9ff] to-[#f0edff]">
          <strong className="block text-[18px] tracking-tight text-slate-800">SimuBuild</strong>
          <span className="block mt-0.5 text-[13px] text-slate-400">AI Application Factory</span>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="flex items-center justify-between h-14 px-6 border-b border-[#e3eaf7] bg-white/80 backdrop-blur-xl">
          <div className="font-bold text-sm text-slate-700">工作台</div>
          <div className="flex items-center gap-5">
            <div className="relative w-6 h-6 text-slate-400">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
              <div className="absolute -top-0.5 -right-0.5 w-[7px] h-[7px] rounded-full bg-red-500" />
            </div>
            <div className="grid place-items-center w-9 h-9 rounded-full bg-gradient-to-br from-blue-100 to-indigo-50 text-[#2446c7] font-extrabold text-sm">
              A
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
