'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import type { FinanceCategory } from '@/lib/finance-categories'

export default function CategoryManager({ categories, onSaved, onClose }: {
  categories: FinanceCategory[]
  onSaved: (category: FinanceCategory) => void
  onClose: () => void
}) {
  const [type, setType] = useState<'income' | 'expense'>('income')
  const [name, setName] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(method: 'POST' | 'PATCH', body: Record<string, unknown>) {
    if (saving) return
    setSaving(true); setError('')
    try {
      const response = await fetch('/api/dashboard/finance/categories', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json()
      if (!response.ok || !result.data) throw new Error(result.error || '保存できませんでした。')
      onSaved(result.data)
      if (method === 'POST') setName('')
      setEditingId(null)
    } catch (err) { setError(err instanceof Error ? err.message : '保存できませんでした。') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="category-manager-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="category-manager-title" className="text-lg font-bold text-gray-800">費目管理</h2>
          <button onClick={onClose} disabled={saving} aria-label="費目管理を閉じる" className="p-2 text-gray-500"><X size={20} /></button>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-gray-600">費目は収入・支出ごとに追加できます。名前変更や非表示は今後の選択肢に反映され、過去の明細の名前・金額は変わりません。非表示にした費目は再表示できます。</p>
        <form className="mb-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void save('POST', { type, name }) }}>
          <select aria-label="追加する費目の収支" value={type} onChange={e => setType(e.target.value as typeof type)} disabled={saving} className="rounded-lg border p-2 text-sm">
            <option value="income">収入</option><option value="expense">支出</option>
          </select>
          <input aria-label="追加する費目名" required maxLength={40} value={name} onChange={e => setName(e.target.value)} disabled={saving} placeholder="例：出演収入" className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm" />
          <button disabled={saving || !name.trim()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">追加</button>
        </form>
        {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {(['income', 'expense'] as const).map(kind => <div key={kind} className="mb-4">
          <h3 className="mb-2 text-sm font-semibold text-gray-700">{kind === 'income' ? '収入の費目' : '支出の費目'}</h3>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
            {categories.filter(category => category.type === kind).map(category => <li key={category.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              {editingId === category.id ? <form className="flex w-full gap-2" onSubmit={e => { e.preventDefault(); void save('PATCH', { id: category.id, name: editName }) }}>
                <input aria-label="変更する費目名" required maxLength={40} value={editName} onChange={e => setEditName(e.target.value)} disabled={saving} className="min-w-0 flex-1 rounded border p-1" />
                <button disabled={saving || !editName.trim()} className="text-xs text-indigo-700">保存</button>
                <button type="button" disabled={saving} onClick={() => setEditingId(null)} className="text-xs text-gray-500">取消</button>
              </form> : <>
                <span className={category.is_active ? 'text-gray-800' : 'text-gray-400'}>{category.name}{!category.is_active && <span className="ml-2 text-xs">非表示</span>}</span>
                {category.is_system ? <span className="text-xs text-gray-400">標準費目</span> : <span className="flex gap-3 text-xs">
                  <button disabled={saving} onClick={() => { setEditName(category.name); setEditingId(category.id); setError('') }} className="text-indigo-700">名前変更</button>
                  <button disabled={saving} onClick={() => save('PATCH', { id: category.id, is_active: !category.is_active })} className="text-gray-600">{category.is_active ? '非表示にする' : '再表示する'}</button>
                </span>}
              </>}
            </li>)}
          </ul>
        </div>)}
        <p className="text-xs text-gray-500">標準費目はレッスンやチケットの自動記録にも使うため、変更できません。</p>
      </section>
    </div>
  )
}
