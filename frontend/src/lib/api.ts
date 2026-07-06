const BASE = '/api'

export interface Project {
  id: string
  name: string
  prompt: string
  status: string
  preview_url?: string
  requirement_spec?: Record<string, any>
  page_blueprint?: Record<string, any>
  conversations?: {
    role: 'user' | 'agent' | 'system'
    content: string
    created_at?: string
  }[]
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
  type: 'agent' | 'template' | 'component'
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

export async function deleteMarketplaceItem(id: string): Promise<void> {
  const res = await fetch(`${BASE}/marketplace/items/${id}`, { method: 'DELETE' })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || err.message || '删除失败')
  }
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

export interface DatasetTable {
  id: string
  logical_name: string
  business_name: string
  original_filename: string
  row_count: number
  file_size: number
  columns: { name: string; samples: string[] }[]
  semantic_columns: { column: string; business_name: string }[]
  sensitive_columns: string[]
  sample_data?: Record<string, any>[]
}

export interface Dataset {
  id: string
  name: string
  status: 'ready' | 'needs_mapping' | string
  table_count: number
  total_rows: number
  supported_scenarios: string[]
  semantic_summary?: {
    coverage_notes?: string[]
    missing_context?: string[]
    sensitive_fields_excluded?: string[]
  }
  quality_notes?: string[]
  tables?: DatasetTable[]
  created_at?: string
}

export async function uploadDataset(files: File[], name: string): Promise<Dataset> {
  const form = new FormData()
  files.forEach(file => form.append('files', file))
  form.append('name', name)
  const res = await fetch(`${BASE}/datasets/upload`, { method: 'POST', body: form })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || 'Upload failed')
  }
  return res.json()
}

export async function listDatasets(): Promise<Dataset[]> {
  const res = await fetch(`${BASE}/datasets`)
  if (!res.ok) throw new Error('Failed to fetch datasets')
  return res.json()
}

export async function getDataset(id: string): Promise<Dataset> {
  const res = await fetch(`${BASE}/datasets/${id}`)
  if (!res.ok) throw new Error('Dataset not found')
  return res.json()
}

export async function deleteDataset(id: string): Promise<void> {
  const res = await fetch(`${BASE}/datasets/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Failed to delete dataset')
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

export async function clarifyDecision(projectId: string, answers: string[]): Promise<void> {
  const res = await fetch(`${BASE}/projects/${projectId}/clarify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  })
  if (!res.ok) throw new Error('Failed to save clarification')
}

export async function getClarifyOptions(projectId: string, prompt: string): Promise<{ questions: { question: string; options: string[] }[] }> {
  const res = await fetch(`${BASE}/projects/${projectId}/clarify-options`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt }),
  })
  if (!res.ok) throw new Error('Failed to get options')
  return res.json()
}

export interface ConsultingStepInstance {
  id: string
  label: string
  phase: 'scope' | 'research' | 'analysis' | 'recommendation'
  status: 'pending' | 'running' | 'done' | 'error'
  skillName: string
  artifactTitle?: string
  artifactType?: 'html' | 'markdown' | 'json'
}

export interface ConsultingEngagement {
  plan: string[]
  steps: ConsultingStepInstance[]
  intent: string
  plan_id: string
  plan_title: string
  project_id: string
}

export async function engageConsultant(projectId: string, prompt?: string): Promise<ConsultingEngagement> {
  const res = await fetch(`${BASE}/projects/${projectId}/engage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt || '' }),
  })
  if (!res.ok) throw new Error('Engage failed')
  return res.json()
}

export async function runSkill(projectId: string, skillName: string, stepId?: string): Promise<{
  skill: string; artifact_title: string; artifact_content: string; artifact_type: string; step?: ConsultingStepInstance; research_events?: any[]
}> {
  const sp = new URLSearchParams()
  if (stepId) sp.set('step_id', stepId)
  const query = sp.toString()
  const res = await fetch(`${BASE}/projects/${projectId}/skills/${skillName}${query ? `?${query}` : ''}`)
  if (!res.ok) throw new Error('Skill failed')
  return res.json()
}
