'use client'

import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { StudentPayment, Student } from '@/types/database'
import NewPaymentModal from './NewPaymentModal'

type PaymentRow = StudentPayment & { students: Student | null }

function SubsidyCell({
  payment,
  onUpdate,
}: {
  payment: PaymentRow
  onUpdate: (id: string, patch: Partial<Pick<StudentPayment, 'subsidy_amount' | 'subsidy_received'>>) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(payment.subsidy_amount || ''))
  const [saving, setSaving] = useState(false)

  async function save() {
    const amount = Number(value) || 0
    setSaving(true)
    try {
      await onUpdate(payment.id, { subsidy_amount: amount })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1">
        <input
          type="number"
          min="0"
          max={payment.amount}
          autoFocus
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && save()}
          className="w-24 border border-gray-200 rounded px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button onClick={save} disabled={saving} className="text-xs text-indigo-600 hover:underline disabled:opacity-50">保存</button>
        <button onClick={() => setEditing(false)} className="text-xs text-gray-400 hover:underline">取消</button>
      </div>
    )
  }

  if (payment.subsidy_amount > 0) {
    return (
      <div className="flex items-center gap-2">
        <button onClick={() => setEditing(true)} className="text-xs text-amber-700 hover:underline">
          ¥{payment.subsidy_amount.toLocaleString()}充当
        </button>
        <button
          onClick={() => onUpdate(payment.id, { subsidy_received: !payment.subsidy_received })}
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
            payment.subsidy_received
              ? 'bg-green-100 text-green-700 hover:bg-green-200'
              : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
          }`}
        >
          {payment.subsidy_received ? '入金済み' : '入金待ち'}
        </button>
      </div>
    )
  }

  return (
    <button onClick={() => setEditing(true)} className="text-xs text-gray-400 hover:text-indigo-600 hover:underline">
      + クーポン充当を記録
    </button>
  )
}

export default function PaymentHistoryTab({ initialPaymentId }: { initialPaymentId?: string }) {
  const [focusedPaymentId, setFocusedPaymentId] = useState(initialPaymentId)
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'all' | 'completed' | 'pending' | 'failed'>(
    'all'
  )
  const [showNewPayment, setShowNewPayment] = useState(false)
  const [editingPayment, setEditingPayment] = useState<PaymentRow | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function deletePayment(id: string) {
    if (!confirm('この支払い記録を削除しますか？（損益管理に計上済みの場合はその分も取り消されます）')) return
    setDeletingId(id)
    try {
      const res = await fetch(`/api/dashboard/payments/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      setPayments(prev => prev.filter(p => p.id !== id))
    } catch {
      alert('削除に失敗しました')
    } finally {
      setDeletingId(null)
    }
  }

  const updatePayment = async (
    id: string,
    patch: Partial<Pick<StudentPayment, 'subsidy_amount' | 'subsidy_received'>>
  ) => {
    const payment = payments.find(p => p.id === id)
    if (!payment) return
    await fetch(`/api/dashboard/payments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: payment.status,
        amount: payment.amount,
        notes: payment.notes,
        ...patch,
      }),
    })
    setPayments(prev => prev.map(p => (p.id === id ? { ...p, ...patch } : p)))
  }

  const fetchPayments = async () => {
    try {
      setLoading(true)
      const url =
        filter === 'all'
          ? '/api/dashboard/payments'
          : `/api/dashboard/payments?status=${filter}`
      const res = await fetch(url)
      const result = await res.json()
      setPayments(result.data || [])
    } catch (error) {
      console.error('Error fetching payments:', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPayments()
  }, [filter])

  useEffect(() => {
    fetch('/api/students')
      .then(res => res.json())
      .then(result => setStudents(result.data || []))
      .catch(() => {})
  }, [])

  const visiblePayments = focusedPaymentId ? payments.filter(p => p.id === focusedPaymentId) : payments

  if (loading) {
    return <div className="text-center py-8 text-gray-500">読み込み中...</div>
  }

  return (
    <>
      {focusedPaymentId && (
        <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
          <p>チケット管理から指定された支払いを表示しています。照合番号：{focusedPaymentId.slice(0, 8)}</p>
          <button onClick={() => setFocusedPaymentId(undefined)} className="mt-2 text-xs font-semibold underline">すべての支払いを見る</button>
        </div>
      )}
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-2">
          {(['all', 'completed', 'pending', 'failed'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === f
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {f === 'all'
                ? 'すべて'
                : f === 'completed'
                  ? '完済'
                  : f === 'pending'
                    ? '未払い'
                    : '失敗'}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowNewPayment(true)}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"
        >
          <Plus size={18} />
          支払いを記録
        </button>
      </div>

      {visiblePayments.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <p>{focusedPaymentId ? '指定された支払いが見つかりません。表示条件を「すべて」にするか、一覧で確認してください。' : '支払い履歴がありません'}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="text-left px-4 py-3 font-semibold text-gray-700">生徒名</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">金額</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">支払い記録日</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">種別</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">ステータス</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-700">助成クーポン</th>
                <th className="px-4 py-3 w-20"></th>
              </tr>
            </thead>
            <tbody>
              {visiblePayments.map((payment) => (
                <tr key={payment.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-800 font-medium">
                    {payment.students?.name || '-'}
                    <div className="mt-1 text-xs font-normal text-gray-500">照合番号：{payment.id.slice(0, 8)}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-medium">
                    ¥{payment.amount.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {new Date(payment.payment_date).toLocaleDateString('ja-JP')}
                  </td>
                  <td className="px-4 py-3 text-gray-700 text-xs">
                    {payment.payment_type === 'ticket_purchase'
                      ? 'チケット購入'
                      : payment.payment_type === 'subscription_payment'
                        ? '月謝'
                        : 'その他'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
                        payment.status === 'completed'
                          ? 'bg-green-100 text-green-700'
                          : payment.status === 'pending'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {payment.status === 'completed'
                        ? '完済'
                        : payment.status === 'pending'
                          ? '未払い'
                          : '失敗'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <SubsidyCell payment={payment} onUpdate={updatePayment} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => setEditingPayment(payment)} title="編集" className="p-1 text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 rounded"><Pencil size={14} /></button>
                      <button onClick={() => deletePayment(payment.id)} disabled={deletingId === payment.id} title="削除" className="p-1 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded disabled:opacity-50"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNewPayment && (
        <NewPaymentModal
          students={students}
          onClose={() => setShowNewPayment(false)}
          onSaved={() => {
            setShowNewPayment(false)
            fetchPayments()
          }}
        />
      )}

      {editingPayment && (
        <NewPaymentModal
          students={students}
          payment={editingPayment}
          studentName={editingPayment.students?.name}
          onClose={() => setEditingPayment(null)}
          onSaved={() => {
            setEditingPayment(null)
            fetchPayments()
          }}
        />
      )}
    </>
  )
}
