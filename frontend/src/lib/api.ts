const BASE = '/api'

export interface Project {
  id: string
  name: string
  prompt: string
  status: string
  preview_url?: string
  requirement_spec?: Record<string, any>
  page_blueprint?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export async function createProject(prompt: string): Promise<{ project_id: string; name: string; status: string }> {
  const res = await fetch(`${BASE}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  if (!res.ok) throw new Error('Failed to create project')
  return res.json()
}

export async function listProjects(): Promise<Project[]> {
  const res = await fetch(`${BASE}/projects`)
  if (!res.ok) throw new Error('Failed to list projects')
  return res.json()
}

export async function getProject(id: string): Promise<Project> {
  const res = await fetch(`${BASE}/projects/${id}`)
  if (!res.ok) throw new Error('Project not found')
  return res.json()
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`${BASE}/projects/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete project')
}

export async function submitModification(projectId: string, feedback: string): Promise<{ status: string; preview_url?: string; error?: string }> {
  const res = await fetch(`${BASE}/projects/${projectId}/modify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ feedback }),
  })
  if (!res.ok) throw new Error('Failed to submit modification')
  return res.json()
}

export function getStreamUrl(projectId: string): string {
  return `${BASE}/projects/${projectId}/stream`
}

export function getPreviewUrl(projectId: string): string {
  return `${BASE}/projects/${projectId}/preview`
}

// ── Step-by-step generation ──────────────────────────────

export function getStepStreamUrl(projectId: string, step: string): string {
  return `${BASE}/projects/${projectId}/steps/${step}`
}

export async function stepBack(projectId: string, feedback: string): Promise<{ back_to: string }> {
  const res = await fetch(`${BASE}/projects/${projectId}/steps/back`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'back', feedback }),
  })
  if (!res.ok) throw new Error('Failed to go back')
  return res.json()
}
