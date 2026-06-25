import { Link } from 'react-router-dom'

export function AppHeader() {
  return (
    <header className="border-b border-zinc-200 px-6 py-4 flex items-center justify-between">
      <Link to="/" className="text-xl font-bold tracking-tight hover:text-zinc-700 transition-colors">
        SimuBuild
      </Link>
      <span className="text-xs text-zinc-500">AI Page Generator</span>
    </header>
  )
}
