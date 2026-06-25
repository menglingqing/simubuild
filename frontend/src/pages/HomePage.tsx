import { useState } from 'react'
import { AppHeader } from '../components/AppHeader'
import { PromptInput } from '../components/PromptInput'
import { ExampleCards } from '../components/ExampleCards'
import { ProjectList } from '../components/ProjectList'

export function HomePage() {
  const [, setPrompt] = useState('')

  return (
    <>
      <AppHeader />
      <main className="max-w-4xl mx-auto px-6 py-16 space-y-8">
        <PromptInput />
        <ExampleCards onSelect={setPrompt} />
        <ProjectList />
      </main>
    </>
  )
}
