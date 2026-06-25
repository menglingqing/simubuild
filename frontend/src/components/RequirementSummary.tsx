interface Spec {
  product_type?: string
  target_user?: string
  core_problem?: string
  sections?: string[]
  style?: string
  data_entities?: string[]
}

export function RequirementSummary({ spec }: { spec: Spec }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4 max-w-xl mx-auto">
      <h2 className="text-lg font-semibold">我理解你的需求如下：</h2>
      <div className="space-y-2 text-sm">
        {spec.product_type && (
          <Row label="产品类型" value={spec.product_type} />
        )}
        {spec.target_user && (
          <Row label="目标用户" value={spec.target_user} />
        )}
        {spec.core_problem && (
          <Row label="核心问题" value={spec.core_problem} />
        )}
        {spec.sections && (
          <Row label="页面模块" value={spec.sections.join(' · ')} />
        )}
        {spec.style && (
          <Row label="视觉风格" value={spec.style} />
        )}
        {spec.data_entities && (
          <Row label="数据类型" value={spec.data_entities.join(' · ')} />
        )}
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-zinc-500 w-20 shrink-0">{label}</span>
      <span className="text-zinc-200">{value}</span>
    </div>
  )
}
