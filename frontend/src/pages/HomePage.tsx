import { useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { PromptInput } from '../components/PromptInput'
import { ExampleCards } from '../components/ExampleCards'
import { ProjectList } from '../components/ProjectList'

export function HomePage() {
  const [exampleKey, setExampleKey] = useState(0)
  const [defaultPrompt, setDefaultPrompt] = useState('')

  const handleExampleSelect = useCallback((prompt: string) => {
    setDefaultPrompt(prompt)
    setExampleKey(k => k + 1)
  }, [])

  return (
    <div className="min-h-screen bg-zinc-50">
      <AppHeader />

      {/* Hero area */}
      <section className="bg-white border-b border-zinc-200">
        <div className="max-w-4xl mx-auto px-6 py-14">
          <PromptInput key={exampleKey} initialValue={defaultPrompt} />
          <div className="mt-6">
            <ExampleCards onSelect={handleExampleSelect} />
          </div>
        </div>
      </section>

      {/* Projects area */}
      <section className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-zinc-700">最近项目</h2>
          <Link
            to="/marketplace"
            className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
          >
            广场 →
          </Link>
        </div>
        <ProjectList />
      </section>
    </div>
  )
}
