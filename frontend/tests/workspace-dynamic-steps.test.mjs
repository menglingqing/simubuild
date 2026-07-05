import assert from 'node:assert/strict'
import fs from 'node:fs'

const workspace = fs.readFileSync(new URL('../src/pages/WorkspacePage.tsx', import.meta.url), 'utf8')
const api = fs.readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8')

assert.match(api, /export interface ConsultingStepInstance/)
assert.match(api, /export interface ConsultingEngagement/)
assert.match(api, /steps: ConsultingStepInstance\[\]/)

assert.match(workspace, /const savedHarness = \(spec as any\)\._consulting_harness/)
assert.match(workspace, /setSteps\(data\.steps \|\|/)
assert.match(workspace, /step\.label/)
assert.match(workspace, /research_events/)
assert.doesNotMatch(workspace, /savedArtifacts\.length >= skillOrder\.length/)
