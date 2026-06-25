import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProject } from '../lib/api'
import { AppHeader } from '../components/AppHeader'
import { ChatPanel } from '../components/ChatPanel'
import { PreviewFrame } from '../components/PreviewFrame'

export function PreviewPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    getProject(id).then(p => {
      if (p.preview_url) setPreviewUrl(p.preview_url)
    }).catch(() => navigate('/'))
  }, [id, navigate])

  if (!id) return null

  return (
    <div className="h-screen flex flex-col">
      <AppHeader />
      <div className="flex-1 flex overflow-hidden">
        {/* Chat panel — left sidebar */}
        <div className="w-80 shrink-0 border-r border-zinc-800 bg-zinc-950">
          <ChatPanel projectId={id} onPreviewUrlChange={setPreviewUrl} />
        </div>

        {/* Preview area */}
        <div className="flex-1 bg-zinc-900">
          <PreviewFrame url={previewUrl} />
        </div>
      </div>
    </div>
  )
}
