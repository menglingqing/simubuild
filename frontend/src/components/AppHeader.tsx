import { Link } from 'react-router-dom'

export function AppHeader() {
  return (
    <header className="border-b border-zinc-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-6">
        <Link to="/" className="text-xl font-bold tracking-tight hover:text-zinc-700 transition-colors">
          SimuBuild
        </Link>
        <Link to="/marketplace" className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors">
          广场
        </Link>
      </div>
      <span className="text-xs text-zinc-400">AI Application Factory</span>
    </header>
  )
}
