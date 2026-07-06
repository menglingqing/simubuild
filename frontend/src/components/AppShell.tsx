import { Link, useLocation } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  Database,
  FileText,
  Folder,
  Plus,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'

type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  match: string
}

const CAPABILITY_NAV: NavItem[] = [
  { href: '/skills', label: '技能', icon: Sparkles, match: '/skills' },
  { href: '/templates', label: '模板', icon: FileText, match: '/templates' },
  { href: '/projects', label: '项目', icon: Folder, match: '/projects' },
  { href: '/business-data', label: '业务数据', icon: Database, match: '/business-data' },
]

function isActive(pathname: string, item: NavItem) {
  return pathname === item.match || pathname.startsWith(`${item.match}/`)
}

function LogoMark() {
  return (
    <span className="relative block h-8 w-8 rounded-[10px] bg-[#111411] shadow-[0_10px_20px_rgba(32,28,22,0.12)]">
      <span className="absolute -bottom-1 -left-1 h-2.5 w-2.5 rounded-full bg-[#f6ad18]" />
    </span>
  )
}

function NavLink({
  item,
  active,
  collapsed,
}: {
  item: NavItem
  active: boolean
  collapsed: boolean
}) {
  const Icon = item.icon
  const className = collapsed
    ? `group relative grid h-11 w-11 place-items-center rounded-[13px] transition ${
        active ? 'bg-[#fff2d6] text-[#e99a12]' : 'text-[#3f3d39] hover:bg-[#f8f4ed] hover:text-[#171713]'
      }`
    : `group flex h-11 items-center gap-3 rounded-[11px] px-4 text-[15px] transition ${
        active ? 'bg-[#fff2d6] font-semibold text-[#2b2926]' : 'text-[#55514b] hover:bg-[#f8f4ed]'
      }`

  return (
    <Link to={item.href} className={className} aria-label={collapsed ? item.label : undefined}>
      {active && collapsed && <span className="absolute -left-[18px] h-7 w-1 rounded-r-full bg-[#f6ad18]" />}
      {!collapsed && active && <span className="-ml-2 h-5 w-1 rounded-full bg-[#f6ad18]" />}
      <span
        className={
          collapsed
            ? 'grid h-6 w-6 place-items-center'
            : `grid h-6 w-6 place-items-center ${active ? 'text-[#f0a316]' : 'text-[#34322f]'}`
        }
      >
        <Icon size={collapsed ? 20 : 19} strokeWidth={active ? 2.15 : 1.85} />
      </span>
      {!collapsed && <span>{item.label}</span>}
      {collapsed && (
        <span className="pointer-events-none absolute left-[54px] z-30 rounded-[8px] border border-[#e6e0d6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3b3730] opacity-0 shadow-[0_12px_30px_rgba(45,36,22,0.12)] transition group-hover:translate-x-1 group-hover:opacity-100">
          {item.label}
        </span>
      )}
    </Link>
  )
}

function getTitle(pathname: string) {
  if (pathname === '/') return '新建咨询'
  if (pathname.startsWith('/projects')) return '项目'
  if (pathname.startsWith('/services')) return '咨询服务'
  if (pathname.startsWith('/skills')) return '技能'
  if (pathname.startsWith('/templates')) return '模板'
  if (pathname.startsWith('/business-data')) return '业务数据'
  if (pathname.startsWith('/marketplace')) return '能力中心'
  return ''
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const isHome = pathname === '/'
  const [collapsed, setCollapsed] = useState(() => new URLSearchParams(window.location.search).get('nav') === 'collapsed')
  const [accountOpen, setAccountOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-[#fbfaf8] text-[#242321]">
      <aside
        className={`relative z-20 flex shrink-0 flex-col border-r border-[#e8e2d8] bg-white/95 shadow-[12px_0_40px_rgba(60,50,35,0.04)] backdrop-blur-xl transition-[width] duration-300 ${
          collapsed ? 'w-[76px]' : 'w-[232px]'
        }`}
      >
        <div className={`flex h-[86px] items-center ${collapsed ? 'justify-center' : 'justify-between px-5'}`}>
          <button
            type="button"
            onClick={() => collapsed && setCollapsed(false)}
            className={`flex items-center gap-3 rounded-[12px] text-left ${collapsed ? 'cursor-pointer' : 'cursor-default'}`}
            aria-label={collapsed ? '展开导航' : 'PLM'}
          >
            <LogoMark />
            {!collapsed && <span className="text-[26px] font-semibold tracking-[-0.05em] text-[#171713]">PLM</span>}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="grid h-8 w-8 place-items-center rounded-[10px] border border-[#e7e1d8] text-[#5d5850] transition hover:bg-[#f8f4ed] hover:text-[#191815]"
              aria-label="收起导航"
            >
              <ChevronLeft size={18} strokeWidth={1.9} />
            </button>
          )}
        </div>

        <div className={collapsed ? 'px-4' : 'px-4'}>
          {collapsed ? (
            <Link
              to="/"
              className={`grid h-11 w-11 place-items-center rounded-full text-[22px] font-medium shadow-[0_14px_28px_rgba(28,24,18,0.14)] transition ${
                isHome ? 'bg-[#161512] text-white' : 'bg-white text-[#2b2926] hover:bg-[#fffaf1]'
              }`}
              aria-label="新建会话"
            >
              <Plus size={21} strokeWidth={2.15} />
            </Link>
          ) : (
            <Link
              to="/"
              className={`flex h-[46px] items-center justify-center gap-2 rounded-[12px] border text-[15px] font-semibold shadow-[0_10px_24px_rgba(42,35,24,0.04)] transition ${
                isHome
                  ? 'border-[#e7c36f] bg-[#fff2d6] text-[#2b2926]'
                  : 'border-[#e6e0d6] bg-white text-[#2b2926] hover:bg-[#fffaf1]'
              }`}
            >
              <Plus size={18} strokeWidth={2.25} className="text-[#f3a816]" />
              新建会话
            </Link>
          )}
        </div>

        <nav className={`mt-6 grid gap-1.5 ${collapsed ? 'justify-center px-4' : 'px-4'}`}>
          {CAPABILITY_NAV.map(item => (
            <NavLink key={item.label} item={item} active={isActive(pathname, item)} collapsed={collapsed} />
          ))}
        </nav>

        <div className="flex-1" />

        <div className={collapsed ? 'relative px-4 pb-5' : 'relative px-4 pb-5'}>
          <button
            type="button"
            onClick={() => setAccountOpen(open => !open)}
            className={
              collapsed
                ? 'grid h-11 w-11 place-items-center rounded-full bg-[#e3534d] text-[15px] font-semibold text-white shadow-[0_12px_28px_rgba(142,51,45,0.2)] transition hover:bg-[#d74842]'
                : 'flex h-[50px] w-full items-center gap-3 rounded-[14px] border border-[#eee6dc] bg-[#fffaf1] py-1 pl-1 pr-3 text-left shadow-[0_12px_30px_rgba(51,40,25,0.06)] transition hover:border-[#e5d4b5] hover:bg-white'
            }
            aria-expanded={accountOpen}
            aria-label="打开用户菜单"
          >
            <span className={collapsed ? '' : 'grid h-10 w-10 place-items-center rounded-full bg-[#e3534d] text-[15px] font-semibold text-white shadow-[0_10px_24px_rgba(142,51,45,0.16)]'}>
              L
            </span>
            {!collapsed && (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold tracking-[-0.01em] text-[#2b2926]">
                    lingqing meng
                  </span>
                </span>
                <ChevronDown size={16} strokeWidth={1.8} className={`shrink-0 text-[#5f5a52] transition ${accountOpen ? 'rotate-180' : ''}`} />
              </>
            )}
          </button>

          {accountOpen && (
            <div
              className={`absolute z-40 w-[188px] rounded-[14px] border border-[#eee6dc] bg-white/95 p-2 text-sm text-[#3a352e] shadow-[0_22px_50px_rgba(56,43,24,0.16)] backdrop-blur-2xl ${
                collapsed ? 'bottom-5 left-[62px]' : 'bottom-[74px] left-4'
              }`}
            >
              <button className="block w-full rounded-[10px] px-3 py-2 text-left hover:bg-[#f8f4ed]">账户设置</button>
              <button className="block w-full rounded-[10px] px-3 py-2 text-left hover:bg-[#f8f4ed]">团队空间</button>
              <button className="block w-full rounded-[10px] px-3 py-2 text-left text-[#a24a43] hover:bg-[#fff2f0]">退出登录</button>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {!isHome && (
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#e8e4dc] bg-white px-7">
            <div className="text-sm font-semibold">{getTitle(pathname)}</div>
            <div className="flex items-center gap-3 text-sm text-[#68625b]">
              <button className="rounded-[8px] px-3 py-1.5 hover:bg-[#fbfaf8]">反馈</button>
              <button className="rounded-[8px] px-3 py-1.5 hover:bg-[#fbfaf8]">帮助</button>
            </div>
          </header>
        )}
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  )
}
