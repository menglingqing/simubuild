import { useState } from 'react'
import { Trash2, Upload } from 'lucide-react'

type CapabilityKind = 'services' | 'skills' | 'all'

interface CapabilityItem {
  title: string
  desc: string
  enabled: boolean
}

const SKILLS: CapabilityItem[] = [
  { title: '购买阻碍诊断', desc: '识别不下单、不复购或转向竞品的关键原因。', enabled: true },
  { title: '款式反馈分析', desc: '分析版型、面料、颜色、场景和搭配上的顾客反馈。', enabled: true },
  { title: '价格敏感度分析', desc: '判断价格锚点、溢价理由和顾客可接受区间。', enabled: true },
  { title: '仿真顾客访谈', desc: '围绕目标人群模拟可追问的购买决策访谈。', enabled: true },
  { title: '小红书语境分析', desc: '提取平台内容中的消费语境、关注点和种草表达。', enabled: false },
  { title: '咨询报告生成', desc: '把证据、结论和建议整理成可汇报的咨询交付物。', enabled: true },
]

export function CapabilityPage({ kind = 'skills' }: { kind?: CapabilityKind }) {
  const [items, setItems] = useState(() => (kind === 'skills' ? SKILLS : SKILLS))
  const [deleteTarget, setDeleteTarget] = useState<CapabilityItem | null>(null)

  function toggleSkill(title: string) {
    setItems(prev => prev.map(item => (
      item.title === title ? { ...item, enabled: !item.enabled } : item
    )))
  }

  function confirmDelete() {
    if (!deleteTarget) return
    setItems(prev => prev.filter(item => item.title !== deleteTarget.title))
    setDeleteTarget(null)
  }

  return (
    <div className="mx-auto max-w-[1180px] px-7 py-7">
      <div className="mb-7 flex items-center justify-between gap-5">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#1f1e1b]">Skill</h1>
        <button
          type="button"
          className="flex h-9 items-center gap-2 rounded-[9px] bg-[#242321] px-3.5 text-sm font-medium text-white shadow-[0_10px_24px_rgba(31,30,27,0.12)] transition hover:bg-black active:scale-[0.98]"
        >
          <Upload size={16} strokeWidth={1.9} />
          Upload Skill
        </button>
      </div>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {items.map(item => (
          <article
            key={item.title}
            className="min-h-[158px] rounded-[18px] border border-[#e8e4dc] bg-white p-5 transition hover:border-[#ded4c6] hover:shadow-[0_18px_46px_rgba(61,48,30,0.06)]"
          >
            <div className="flex items-start justify-between gap-5">
              <div className="min-w-0">
                <h2 className="truncate text-[19px] font-medium tracking-[-0.02em] text-[#42403c]">{item.title}</h2>
                <p className="mt-5 line-clamp-2 text-[14px] leading-6 text-[#66615b]">{item.desc}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => toggleSkill(item.title)}
                  className={`relative h-6 w-11 rounded-full border transition ${
                    item.enabled
                      ? 'border-[#f5ad19] bg-[#f5ad19]'
                      : 'border-[#d8d4ce] bg-[#f1f0ed] shadow-[inset_0_1px_3px_rgba(54,48,39,0.08)]'
                  }`}
                  aria-label={`${item.enabled ? '停用' : '启用'}${item.title}`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(42,35,24,0.18)] transition ${
                      item.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="grid h-8 w-8 place-items-center rounded-full text-[#8d8881] transition hover:bg-[#fff1ee] hover:text-[#d84b40]"
                  aria-label={`删除${item.title}`}
                >
                  <Trash2 size={17} strokeWidth={2} />
                </button>
              </div>
            </div>

            <div className="mt-10 text-xs font-medium text-[#8b867f]">By PLM</div>
          </article>
        ))}
      </section>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <button
            type="button"
            className="absolute inset-0 bg-black/30"
            aria-label="取消删除"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative w-[360px] rounded-[16px] border border-[#eee6dc] bg-white p-6 shadow-[0_24px_70px_rgba(45,36,22,0.18)]">
            <h2 className="text-[17px] font-semibold text-[#242321]">确认删除 Skill？</h2>
            <p className="mt-3 text-sm leading-6 text-[#68625b]">
              删除后会从当前技能列表中物理移除，无法在本页恢复。
            </p>
            <div className="mt-5 rounded-[10px] bg-[#f8f4ed] px-3 py-2 text-sm font-medium text-[#3b3730]">
              {deleteTarget.title}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-[9px] px-4 py-2 text-sm font-medium text-[#68625b] transition hover:bg-[#f8f4ed] hover:text-[#242321]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-[9px] bg-[#d84b40] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#c93e34]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
