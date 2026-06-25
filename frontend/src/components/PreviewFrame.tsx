import { useState } from 'react'

export function PreviewFrame({ url }: { url: string | null }) {
  const [loading, setLoading] = useState(true)

  if (!url) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-500">
        <p>预览尚未就绪</p>
      </div>
    )
  }

  return (
    <div className="relative h-full">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-950 z-10">
          <div className="w-8 h-8 border-2 border-zinc-600 border-t-zinc-300 rounded-full animate-spin" />
        </div>
      )}
      <iframe
        src={url}
        className="w-full h-full border-0"
        onLoad={() => setLoading(false)}
        title="Preview"
      />
    </div>
  )
}
