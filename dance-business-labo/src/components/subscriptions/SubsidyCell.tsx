'use client'

import { useState } from 'react'
import type { StudentPayment } from '@/types/database'
import type { SubsidyPatch } from '@/lib/subsidy-receipt'

export default function SubsidyCell({ payment, onUpdate }: {
  payment: StudentPayment
  onUpdate: (id: string, patch: SubsidyPatch) => Promise<void>
}) {
  const [editing, setEditing] = useState<'amount' | 'receipt' | null>(null)
  const [value, setValue] = useState('')
  const [receiptDate, setReceiptDate] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })

  async function save(patch: SubsidyPatch) {
    setSaving(true)
    setError('')
    try {
      await onUpdate(payment.id, patch)
      setEditing(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存できませんでした。')
    } finally {
      setSaving(false)
    }
  }

  if (editing === 'amount') return (
    <div className="min-w-48">
      <div className="flex flex-wrap items-center gap-2">
        <input type="number" aria-label="助成クーポン充当額" min="0" max={payment.amount} value={value} onChange={e => setValue(e.target.value)} disabled={saving} className="w-24 rounded border px-2 py-1 text-xs" />
        <button onClick={() => save({ subsidy_amount: Number(value) })} disabled={saving} className="text-xs text-indigo-700 disabled:opacity-50">保存</button>
        <button onClick={() => setEditing(null)} disabled={saving} className="text-xs text-gray-500">取消</button>
      </div>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  )

  if (editing === 'receipt') return (
    <form className="min-w-56 space-y-2" onSubmit={e => {
      e.preventDefault()
      void save({ subsidy_received: true, subsidy_received_date: receiptDate })
    }}>
      <p className="text-xs text-gray-600">助成クーポン ¥{payment.subsidy_amount.toLocaleString()} の実際の振込日</p>
      <label className="block text-xs font-medium text-gray-700">入金日
        <input type="date" required max={today} value={receiptDate} onChange={e => setReceiptDate(e.target.value)} disabled={saving} className="mt-1 block rounded border px-2 py-1 text-sm" />
      </label>
      <div className="flex flex-wrap gap-3 text-xs">
        <button type="submit" disabled={saving} className="rounded bg-indigo-600 px-3 py-2 text-white disabled:opacity-50">{saving ? '保存中…' : '入金日を保存'}</button>
        <button type="button" onClick={() => setEditing(null)} disabled={saving} className="text-gray-500">取消</button>
        {payment.subsidy_received && <button type="button" disabled={saving} className="text-red-700" onClick={() => {
          if (confirm('入金確認を取り消して「入金待ち」に戻します。記録した入金日も空になります。')) void save({ subsidy_received: false, subsidy_received_date: null })
        }}>入金待ちに戻す</button>}
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </form>
  )

  return (
    <div className="min-w-40 space-y-1">
      <button onClick={() => { setValue(String(payment.subsidy_amount || '')); setError(''); setEditing('amount') }} className="text-xs text-amber-800 underline">
        {payment.subsidy_amount > 0 ? `¥${payment.subsidy_amount.toLocaleString()}充当` : '+ クーポン充当を記録'}
      </button>
      {payment.subsidy_amount > 0 && <>
        <div><span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${payment.subsidy_received ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
          {payment.subsidy_received ? '入金済み' : '入金待ち'}
        </span></div>
        {payment.subsidy_received && <p className="text-xs text-gray-700">{payment.subsidy_received_date ? `入金日：${payment.subsidy_received_date}` : '入金日未登録'}</p>}
        <button onClick={() => { setReceiptDate(payment.subsidy_received_date ?? ''); setError(''); setEditing('receipt') }} className="text-xs font-medium text-indigo-700 underline">
          {payment.subsidy_received ? '入金日を登録・修正' : '入金日を入力して確認'}
        </button>
      </>}
    </div>
  )
}
