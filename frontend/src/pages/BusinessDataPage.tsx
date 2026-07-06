import { useEffect, useMemo, useState } from 'react'
import { Database, FileSpreadsheet, RefreshCw, ShieldCheck, UploadCloud } from 'lucide-react'
import { getDataset, listDatasets, uploadDataset, type Dataset } from '../lib/api'

function formatRows(value: number) {
  return value >= 10000 ? `${(value / 10000).toFixed(1)}万行` : `${value || 0}行`
}

function statusLabel(status: string) {
  return status === 'ready' ? '可用于咨询' : '需要确认字段'
}

export function BusinessDataPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [activeId, setActiveId] = useState('')
  const [active, setActive] = useState<Dataset | null>(null)
  const [name, setName] = useState('服装业务数据集')
  const [files, setFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)

  async function refresh() {
    setLoading(true)
    try {
      const items = await listDatasets()
      setDatasets(items)
      if (!activeId && items[0]) setActiveId(items[0].id)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  useEffect(() => {
    if (!activeId) {
      setActive(null)
      return
    }
    getDataset(activeId).then(setActive).catch(() => setActive(null))
  }, [activeId])

  async function handleUpload() {
    if (files.length === 0 || uploading) return
    setUploading(true)
    try {
      const dataset = await uploadDataset(files, name.trim() || '服装业务数据集')
      setFiles([])
      setName(dataset.name)
      await refresh()
      setActiveId(dataset.id)
    } catch (error: any) {
      alert(error.message || '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const selectedNames = useMemo(() => files.map(file => file.name).slice(0, 4).join('、'), [files])

  return (
    <div className="min-h-full bg-[#fbfaf8] px-8 py-7 text-[#242321]">
      <div className="mx-auto grid max-w-[1180px] grid-cols-[360px_minmax(0,1fr)] gap-6">
        <section className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.04em]">业务数据</h1>
            <p className="mt-2 text-sm leading-6 text-[#756f66]">
              上传商品、SKU、订单、顾客 CSV，让咨询先知道哪些事实可用。
            </p>
          </div>

          <div className="rounded-[8px] border border-[#e6e0d6] bg-white p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <UploadCloud size={17} className="text-[#7b7b5b]" />
              上传数据集
            </div>
            <label className="mb-2 block text-xs font-medium text-[#756f66]">数据集名称</label>
            <input
              value={name}
              onChange={event => setName(event.target.value)}
              className="h-10 w-full rounded-[8px] border border-[#ded7cc] bg-white px-3 text-sm outline-none focus:border-[#caa24d]"
            />
            <label className="mt-4 flex min-h-[98px] cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed border-[#d8d1c7] bg-[#fffdf9] px-4 text-center text-sm text-[#68625b] hover:border-[#caa24d] hover:bg-[#fff8ea]">
              <FileSpreadsheet size={22} className="mb-2 text-[#7b7b5b]" />
              选择多个 CSV 文件
              <span className="mt-1 text-xs text-[#928a7f]">支持从 MySQL 导出的商品、SKU、订单、顾客表</span>
              <input
                type="file"
                accept=".csv"
                multiple
                className="hidden"
                onChange={event => setFiles(Array.from(event.target.files || []))}
              />
            </label>
            {files.length > 0 && (
              <p className="mt-2 line-clamp-2 text-xs text-[#756f66]">
                已选择 {files.length} 个文件：{selectedNames}
              </p>
            )}
            <button
              type="button"
              disabled={files.length === 0 || uploading}
              onClick={handleUpload}
              className="mt-4 h-10 w-full rounded-[8px] bg-[#24221f] text-sm font-semibold text-white transition hover:bg-[#111] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? '正在解析...' : '上传并体检'}
            </button>
          </div>

          <div className="rounded-[8px] border border-[#e6e0d6] bg-white">
            <div className="flex items-center justify-between border-b border-[#eee8de] px-4 py-3">
              <span className="text-sm font-semibold">数据集列表</span>
              <button type="button" onClick={refresh} className="grid h-8 w-8 place-items-center rounded-[8px] hover:bg-[#f8f4ed]" aria-label="刷新">
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
            <div className="max-h-[420px] overflow-auto p-2">
              {datasets.length === 0 && <div className="px-3 py-8 text-center text-sm text-[#8a8278]">还没有业务数据集</div>}
              {datasets.map(dataset => (
                <button
                  key={dataset.id}
                  type="button"
                  onClick={() => setActiveId(dataset.id)}
                  className={`mb-2 w-full rounded-[8px] border px-3 py-3 text-left transition ${
                    activeId === dataset.id ? 'border-[#d7b36c] bg-[#fff8ea]' : 'border-[#eee8de] bg-white hover:bg-[#fbfaf8]'
                  }`}
                >
                  <span className="block text-sm font-semibold">{dataset.name}</span>
                  <span className="mt-1 block text-xs text-[#756f66]">
                    {dataset.table_count} 张表 · {formatRows(dataset.total_rows)} · {statusLabel(dataset.status)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="min-w-0 rounded-[8px] border border-[#e6e0d6] bg-white">
          {!active ? (
            <div className="grid min-h-[520px] place-items-center text-center text-sm text-[#8a8278]">
              <div>
                <Database size={28} className="mx-auto mb-3 text-[#7b7b5b]" />
                选择或上传一个数据集查看体检结果
              </div>
            </div>
          ) : (
            <div>
              <div className="border-b border-[#eee8de] px-6 py-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-semibold tracking-[-0.03em]">{active.name}</h2>
                    <p className="mt-2 text-sm text-[#756f66]">
                      {active.table_count} 张表 · {formatRows(active.total_rows)} · {statusLabel(active.status)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef6e9] px-3 py-1 text-xs font-semibold text-[#4d6e42]">
                    <ShieldCheck size={14} />
                    敏感字段已排除
                  </span>
                </div>
              </div>

              <div className="grid gap-5 p-6">
                <div>
                  <h3 className="mb-3 text-sm font-semibold">可支持的咨询</h3>
                  <div className="flex flex-wrap gap-2">
                    {(active.supported_scenarios || []).map(item => (
                      <span key={item} className="rounded-full bg-[#f4f1ea] px-3 py-1 text-xs font-medium text-[#5d574e]">{item}</span>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-semibold">识别到的数据表</h3>
                  <div className="grid gap-3">
                    {(active.tables || []).map(table => (
                      <div key={table.id} className="rounded-[8px] border border-[#eee8de] p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold">{table.business_name}</div>
                            <div className="mt-1 text-xs text-[#756f66]">{table.original_filename} · {formatRows(table.row_count)}</div>
                          </div>
                          <span className="rounded-full bg-[#fbfaf8] px-2.5 py-1 text-xs text-[#68625b]">{table.logical_name}</span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {table.semantic_columns.slice(0, 8).map(item => (
                            <span key={`${table.id}-${item.column}`} className="rounded-[7px] border border-[#eee8de] px-2.5 py-1 text-xs text-[#5d574e]">
                              {item.column} → {item.business_name}
                            </span>
                          ))}
                        </div>
                        {table.sensitive_columns.length > 0 && (
                          <p className="mt-3 text-xs text-[#9a6a3a]">
                            已排除敏感字段：{table.sensitive_columns.join('、')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-[8px] border border-[#eee8de] bg-[#fffdf9] p-4">
                    <h3 className="text-sm font-semibold">可用边界</h3>
                    <ul className="mt-3 grid gap-2 text-sm leading-6 text-[#5d574e]">
                      {(active.semantic_summary?.coverage_notes || []).map(item => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                  <div className="rounded-[8px] border border-[#eee8de] bg-[#fffdf9] p-4">
                    <h3 className="text-sm font-semibold">仍需补充</h3>
                    <ul className="mt-3 grid gap-2 text-sm leading-6 text-[#5d574e]">
                      {(active.semantic_summary?.missing_context || []).map(item => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
