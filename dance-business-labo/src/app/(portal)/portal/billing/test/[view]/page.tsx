import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPaymentTestOwner } from '@/lib/payment-test'
import { readTestLedger } from '@/lib/payment-test-ledger'
import TestPurchaseNotice from '@/components/TestPurchaseNotice'

export default async function TestPurchaseDetails({ params }: { params: Promise<{ view: string }> }) {
  const { view } = await params
  if (view !== 'tickets' && view !== 'history') notFound()
  const { user, student, admin, eligible } = await getPaymentTestOwner()
  if (!eligible || !user || !student || !admin) notFound()
  const ledger = await readTestLedger(admin, user.id, student.id)
  return <section className="mx-auto max-w-xl space-y-5">
    <Link href="/portal/billing/test" className="text-sm text-indigo-700">← チケット購入に戻る</Link>
    <TestPurchaseNotice />
    <h1 className="text-2xl font-bold text-gray-900">{view === 'tickets' ? '持っているチケット' : '購入履歴'}</h1>
    <nav aria-label="チケットメニュー" className="grid grid-cols-2 gap-3">
      <Link href="/portal/billing/test/tickets" aria-current={view === 'tickets' ? 'page' : undefined} className={`rounded-lg border px-3 py-3 text-center text-sm ${view === 'tickets' ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-indigo-700'}`}>チケット残数</Link>
      <Link href="/portal/billing/test/history" aria-current={view === 'history' ? 'page' : undefined} className={`rounded-lg border px-3 py-3 text-center text-sm ${view === 'history' ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-indigo-700'}`}>購入履歴</Link>
    </nav>
    {view === 'tickets' ? <div className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
      <p className="text-sm text-gray-600">レッスン1回チケット（テスト）</p>
      <p className="mt-3 text-5xl font-bold text-indigo-700">{ledger.tickets}<span className="ml-2 text-lg">回分</span></p>
      <p className="mt-4 text-sm text-gray-600">購入済みのチケットが反映されています。テスト用のため、実際のレッスンでは使用できません。</p>
    </div> : <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p className="mb-4 text-sm text-gray-600">{ledger.purchases.length}件 ／ お支払い合計（テスト） <strong className="text-gray-900">{ledger.sales.toLocaleString('ja-JP')}円</strong></p>
      {!ledger.purchases.length && <p className="text-sm">購入履歴はまだありません。</p>}
      <ul className="divide-y divide-gray-100">{ledger.purchases.map(order => <li key={order.session_id} className="space-y-2 py-4">
        <div className="flex items-start justify-between gap-3"><p className="font-bold">レッスン1回チケット</p><span className="shrink-0 rounded-full bg-green-50 px-2 py-1 text-xs text-green-800">購入完了</span></div>
        <p className="text-sm text-gray-600">{new Date(order.paid_at!).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p>
        <p className="text-sm">{order.ticket_count}回分 ／ {order.amount_jpy.toLocaleString('ja-JP')}円（テスト）</p>
        <Link href={`/portal/billing/test?test_session=${encodeURIComponent(order.session_id)}`} className="inline-block py-2 text-sm text-indigo-700 underline">購入完了画面を見る →</Link>
      </li>)}</ul>
    </div>}
    <Link href="/portal/billing/test" className="block rounded-lg bg-indigo-600 px-4 py-4 text-center font-bold text-white">チケットを追加購入する</Link>
    <Link href="/portal" className="block py-2 text-center text-sm text-indigo-700">生徒ホームに戻る</Link>
  </section>
}
