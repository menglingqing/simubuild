import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '..')
const appShell = readFileSync(resolve(root, 'src/components/AppShell.tsx'), 'utf8')
const app = readFileSync(resolve(root, 'src/App.tsx'), 'utf8')
const capabilityPage = readFileSync(resolve(root, 'src/pages/CapabilityPage.tsx'), 'utf8')
const templatesPage = readFileSync(resolve(root, 'src/pages/TemplatesPage.tsx'), 'utf8')

assert.match(appShell, /href:\s*'\/templates',\s*label:\s*'模板'/)
assert.doesNotMatch(appShell, /href:\s*'\/apps',\s*label:\s*'应用'/)
assert.match(appShell, /pathname\.startsWith\('\/templates'\).*return '模板'/s)

assert.match(app, /import \{ TemplatesPage \} from '\.\/pages\/TemplatesPage'/)
assert.match(app, /<Route path="\/templates" element=\{<TemplatesPage \/>\}/)

assert.match(templatesPage, /listMarketplaceItems\(\{\s*type:\s*'template'/s)
assert.match(templatesPage, /模板/)
assert.match(templatesPage, /查看/)
assert.doesNotMatch(templatesPage, /咨询服务/)
assert.doesNotMatch(templatesPage, /新建咨询/)
assert.doesNotMatch(templatesPage, /可复用的咨询交付结构/)
assert.doesNotMatch(templatesPage, /to="\/skills"/)
assert.doesNotMatch(templatesPage, /SimuBuild|Lev8/)
assert.match(templatesPage, /Search templates/)
assert.match(templatesPage, /By PLM/)

assert.doesNotMatch(capabilityPage, /label:\s*'咨询服务'/)
assert.doesNotMatch(capabilityPage, /新建咨询/)
assert.doesNotMatch(capabilityPage, /Skills 是后台咨询能力层/)
assert.doesNotMatch(capabilityPage, /to="\/templates"/)
assert.doesNotMatch(capabilityPage, /SimuBuild|Lev8/)
assert.match(capabilityPage, /By PLM/)
assert.match(capabilityPage, /Upload Skill/)
assert.match(capabilityPage, /Trash2/)
assert.doesNotMatch(capabilityPage, /Ellipsis|ToggleRight/)
assert.match(capabilityPage, /deleteTarget/)
assert.match(capabilityPage, /setItems\(prev => prev\.filter/)
assert.match(capabilityPage, /确认删除/)
assert.match(capabilityPage, /translate-x-5/)
