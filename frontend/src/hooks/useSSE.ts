import { useEffect, useRef, useState, useCallback } from 'react'

export interface SSEEvent {
  event: string
  data: string
}

export interface SSEMessage {
  node: string
  status: string
  logs: string[]
  preview_url?: string
  error?: string
}

export function useSSE(streamUrl: string | null) {
  const [messages, setMessages] = useState<SSEMessage[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [isDone, setIsDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)
  const isDoneRef = useRef(false)  // Always fresh, avoids stale closure

  useEffect(() => {
    if (!streamUrl) return

    // Reset state for new stream
    isDoneRef.current = false
    setIsDone(false)
    setError(null)
    setMessages([])

    const es = new EventSource(streamUrl)
    eventSourceRef.current = es
    setIsConnected(true)

    es.addEventListener('status', (e: MessageEvent) => {
      const data: SSEMessage = JSON.parse(e.data)
      setMessages(prev => [...prev, data])
      if (data.preview_url) setPreviewUrl(data.preview_url)
      if (data.error) setError(data.error)
    })

    es.addEventListener('done', (e: MessageEvent) => {
      const data = JSON.parse(e.data)
      setPreviewUrl(data.preview_url)
      isDoneRef.current = true
      setIsDone(true)
      es.close()
    })

    es.addEventListener('error', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data)
        setError(data.message || 'Stream error')
      } catch {
        setError('Connection error')
      }
      isDoneRef.current = true
      setIsDone(true)
      es.close()
    })

    es.onerror = () => {
      setIsConnected(false)
      // Use ref to check actual done state, not stale closure
      if (!isDoneRef.current) {
        setError('SSE connection lost')
      }
    }

    return () => {
      es.close()
      eventSourceRef.current = null
    }
  }, [streamUrl])

  const close = useCallback(() => {
    eventSourceRef.current?.close()
  }, [])

  return { messages, isConnected, isDone, error, previewUrl, close }
}
