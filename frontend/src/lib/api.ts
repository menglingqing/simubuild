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

export async function createProject(prompt: string, dataSourceId?: string): Promise<{ project_id: string; name: string; status: string }> {
  const res = await fetch(`${BASE}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, data_source_id: dataSourceId || null }),
  })
  if (!res.ok) throw new Error('Failed to create project')
  return res.json()
}

export interface CreateProjectOptions {
  dataSourceId?: string
  simuPlanId?: string
  simuPlanName?: string
  simuConcurrency?: number
  simuSampleSize?: number
  simuInterviewDepth?: string
  personaPoolIds?: string[]
  personaPoolNames?: string[]
}

export async function createResearchProject(prompt: string, options: CreateProjectOptions = {}): Promise<{ project_id: string; name: string; status: string }> {
  const res = await fetch(`${BASE}/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      data_source_id: options.dataSourceId || null,
      simu_plan_id: options.simuPlanId || null,
      simu_plan_name: options.simuPlanName || null,
      simu_concurrency: options.simuConcurrency || null,
      simu_sample_size: options.simuSampleSize || null,
      simu_interview_depth: options.simuInterviewDepth || null,
      persona_pool_ids: options.personaPoolIds || [],
      persona_pool_names: options.personaPoolNames || [],
    }),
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

// ── Marketplace ─────────────────────────────────────

export interface MarketplaceItem {
  id: string
  type: 'agent' | 'template' | 'component' | 'persona_pool'
  name: string
  description: string
  author: string
  version: string
  installs: number
  tags: string[]
  icon: string
  rating: { avg: number; count: number }
  schema?: Record<string, any>
  created_at?: string
}

export interface SimuPlan {
  id: string
  name: string
  concurrency: number
  monthly_interviews: number
  sample_limit: number
  price: string
  description: string
}

export interface PersonaPool {
  id: string
  name: string
  segment: string
  sample_count: number
  included_in: string[]
  tags: string[]
  description: string
  subscribed: boolean
}

export async function listSimuPlans(): Promise<{ current_plan_id: string; plans: SimuPlan[] }> {
  const res = await fetch(`${BASE}/simu/plans`)
  if (!res.ok) throw new Error('Failed to fetch Simu plans')
  return res.json()
}

export async function listPersonaPools(): Promise<{ current_plan: SimuPlan; pools: PersonaPool[] }> {
  const res = await fetch(`${BASE}/simu/persona-pools`)
  if (!res.ok) throw new Error('Failed to fetch persona pools')
  return res.json()
}

export async function listMarketplaceItems(params?: {
  type?: string; tag?: string; search?: string; sort?: string
}): Promise<MarketplaceItem[]> {
  const sp = new URLSearchParams()
  if (params?.type) sp.set('type', params.type)
  if (params?.tag) sp.set('tag', params.tag)
  if (params?.search) sp.set('search', params.search)
  if (params?.sort) sp.set('sort', params.sort)
  const res = await fetch(`${BASE}/marketplace/items?${sp}`)
  if (!res.ok) throw new Error('Failed to fetch marketplace items')
  return res.json()
}

export async function getMarketplaceItem(id: string): Promise<MarketplaceItem> {
  const res = await fetch(`${BASE}/marketplace/items/${id}`)
  if (!res.ok) throw new Error('Item not found')
  return res.json()
}

export async function installItem(id: string): Promise<{ status: string }> {
  const res = await fetch(`${BASE}/marketplace/items/${id}/install`, { method: 'POST' })
  if (!res.ok) throw new Error('Failed to install')
  return res.json()
}

export async function uninstallItem(id: string): Promise<{ status: string }> {
  const res = await fetch(`${BASE}/marketplace/items/${id}/install`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to uninstall')
  return res.json()
}

export async function listInstalledAgents(): Promise<{ agent_id: string; version: string }[]> {
  const res = await fetch(`${BASE}/marketplace/installed`)
  if (!res.ok) throw new Error('Failed to fetch installed agents')
  return res.json()
}

export async function listRegistryAgents(): Promise<Record<string, any>[]> {
  const res = await fetch(`${BASE}/marketplace/agents`)
  if (!res.ok) throw new Error('Failed to fetch agents')
  return res.json()
}

export async function publishTemplate(projectId: string, name: string, description: string, tags: string[]): Promise<{ status: string; item_id: string; review_status: string; message: string }> {
  const res = await fetch(`${BASE}/marketplace/publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: projectId, name, description, tags }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || err.message || 'Publish failed')
  }
  return res.json()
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

// ── Data Sources ────────────────────────────────────

export interface DataSource {
  id: string
  name: string
  original_filename: string
  columns: { name: string; samples: string[] }[]
  row_count: number
  file_size: number
  sample_data?: Record<string, any>[]
  created_at?: string
}

export async function uploadDataSource(file: File, name: string): Promise<DataSource> {
  const form = new FormData()
  form.append('file', file)
  form.append('name', name)
  const res = await fetch(`${BASE}/data-sources/upload`, { method: 'POST', body: form })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || 'Upload failed')
  }
  return res.json()
}

export async function listDataSources(): Promise<DataSource[]> {
  const res = await fetch(`${BASE}/data-sources`)
  if (!res.ok) throw new Error('Failed to fetch data sources')
  return res.json()
}

export async function getDataSource(id: string): Promise<DataSource> {
  const res = await fetch(`${BASE}/data-sources/${id}`)
  if (!res.ok) throw new Error('Data source not found')
  return res.json()
}

export async function deleteDataSource(id: string): Promise<void> {
  const res = await fetch(`${BASE}/data-sources/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete data source')
}
