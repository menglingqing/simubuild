import assert from 'node:assert/strict'
import fs from 'node:fs'

const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
const shell = fs.readFileSync(new URL('../src/components/AppShell.tsx', import.meta.url), 'utf8')
const api = fs.readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8')
const home = fs.readFileSync(new URL('../src/pages/HomePage.tsx', import.meta.url), 'utf8')

assert.match(app, /BusinessDataPage/)
assert.match(app, /path="\/business-data"/)
assert.match(shell, /业务数据/)
assert.match(shell, /\/business-data/)

assert.match(api, /export interface Dataset/)
assert.match(api, /uploadDataset/)
assert.match(api, /listDatasets/)
assert.match(api, /getDataset/)
assert.match(api, /\/datasets/)

assert.match(home, /listDatasets/)
assert.match(home, /selectedDatasetId/)
assert.match(home, /createProject\(requestPrompt, selectedDatasetId/)
assert.match(home, /业务数据/)
