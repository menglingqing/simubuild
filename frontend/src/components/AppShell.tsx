import { Link, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'

const NAV_ITEMS = [
  { href: '/', label: '工作台', icon: 'home', match: '/' },
  { href: '/marketplace', label: '探索技能', icon: 'compass', badge: 'NEW', match: '/marketplace' },
  { href: '/projects', label: '我的项目', icon: 'folder', match: '/projects' },
  { href: '/marketplace', label: '广场', icon: 'grid', match: '/marketplace' },
  { href: '#', label: '知识库', icon: 'book', match: null },
  { href: '#', label: '设置', icon: 'gear', match: null },
]

function NavIcon({ name, className = '' }: { name: string; className?: string }) {
  const cls = `w-[22px] h-[22px] ${className}`
  switch (name) {
    case 'home': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
    case 'compass': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
    case 'folder': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"/></svg>
    case 'grid': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
    case 'book': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
    case 'gear': return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>
    default: return <span>{name}</span>
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()

  return (
    <div className="flex h-screen overflow-hidden bg-[#f5f8ff]">
      {/* ── Sidebar ── */}
      <aside className="w-[240px] shrink-0 flex flex-col border-r border-[#e3eaf7] bg-white/80 backdrop-blur-xl">
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 h-[88px] border-b border-[#e3eaf7]">
          <div className="grid place-items-center w-8 h-8 rounded-[10px] text-white bg-gradient-to-br from-[#763cff] to-[#bb57ff] shadow-lg shadow-purple-300/30">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
          </div>
          <div>
            <strong className="block text-[18px] tracking-tight text-slate-800">SimuBuild</strong>
            <span className="block mt-0.5 text-[13px] text-slate-400">AI Application Factory</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="grid gap-2 p-5">
          {NAV_ITEMS.map(item => {
            const active = item.match ? pathname === item.match || pathname.startsWith(item.match + '/') : false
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
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
                {item.badge && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-red-50 text-[#ff3c58] text-[11px] font-bold">NEW</span>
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
          <div className="font-bold text-sm text-slate-700">
            {pathname === '/' ? '工作台' : pathname === '/projects' ? '我的项目' : pathname.startsWith('/marketplace') ? '广场' : ''}
          </div>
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
