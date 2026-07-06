import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve(import.meta.dirname, '..')
const homePage = readFileSync(resolve(root, 'src/pages/HomePage.tsx'), 'utf8')

for (const label of ['上传附件', '引用项目或证据', '选择 Skill', '分享上下文']) {
  assert.doesNotMatch(homePage, new RegExp(label))
}

assert.match(homePage, /Mic/)
assert.match(homePage, /aria-label="语音输入"/)

assert.ok(
  homePage.indexOf('SERVICES.map') > homePage.indexOf('<textarea'),
  'quick input buttons should render after the input box',
)
assert.doesNotMatch(homePage, /activeService/)
assert.doesNotMatch(homePage, /setActiveService/)
assert.match(homePage, /hover:border-\[#d7b36c\]/)
assert.match(homePage, /hover:bg-\[#fff3d9\]/)
assert.match(homePage, /listMarketplaceItems\(\{\s*type:\s*'template'/s)
assert.match(homePage, /quickTemplates/)
for (const label of ['新品企划模板', '爆款复盘模板', '竞品款式分析']) {
  assert.match(homePage, new RegExp(label))
}

for (const label of ['新品值不值得做', '为什么卖不动', '爆款能否复用', '客群到底是谁', '价格带怎么定', '竞品机会在哪']) {
  assert.match(homePage, new RegExp(label))
}

for (const prompt of [
  '我想判断一个服装新品方向是否值得做',
  '我想分析一款服装为什么有兴趣但转化不理想',
  '我想复盘一个服装爆款还能不能在下一季继续复用',
  '我想明确某个服装品类的目标客群到底是谁',
  '我想判断一款服装应该放在哪个价格带',
  '我想分析服装竞品款式，找到我们可以切入的机会',
]) {
  assert.match(homePage, new RegExp(prompt))
}

for (const label of ['决策建议书模板', '交互式看板模板', '行业趋势报告']) {
  assert.doesNotMatch(homePage, new RegExp(`>\\{?${label}`))
}

assert.doesNotMatch(homePage, /上传商品图|接入数据|分析评论/)
assert.doesNotMatch(homePage, /上传|图片|商品图|设计图|服装设计图|看图|图中/)
assert.doesNotMatch(homePage, /const QUICK_ACTIONS/)
assert.match(homePage, /getQuickTemplateDisplay/)
assert.match(homePage, /新品开发判断/)
assert.match(homePage, /爆款共性与复用方向/)
assert.match(homePage, /竞品卖点与机会缺口/)
assert.match(homePage, /line-clamp-1/)
assert.doesNotMatch(homePage, /\{template\.icon \|\|/)
