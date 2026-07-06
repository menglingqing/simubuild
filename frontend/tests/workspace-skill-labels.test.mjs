import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '..')
const workspacePage = readFileSync(resolve(root, 'src/pages/WorkspacePage.tsx'), 'utf8')
const databaseSeed = readFileSync(resolve(root, '../backend/app/db/database.py'), 'utf8')

assert.match(workspacePage, /Scoping:\s*'确认咨询任务'/)
assert.doesNotMatch(workspacePage, /Scoping:\s*'界定问题'/)

assert.match(databaseSeed, /"id": "skill_scoping", "type": "skill", "name": "确认咨询任务"/)
assert.doesNotMatch(databaseSeed, /"id": "skill_scoping", "type": "skill", "name": "界定问题"/)
