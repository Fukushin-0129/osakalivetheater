'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { EnrollmentLedger } from '@/lib/enrollment-test-ledger'
import { useRef, useState } from 'react'

export default function EnrollmentTestPanel({ ready, result, ledger }: { ready: boolean; result: string; ledger: EnrollmentLedger | null }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const attempt = useRef<string | null>(null)
  async function start() {
    if (busy) return
    setBusy(true); setMessage('クーポンを適用してStripeのテスト画面を開いています…')
    attempt.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/portal/billing/enrollment-test', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: attempt.current }), signal: AbortSignal.timeout(55000),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      window.location.assign(data.url)
    } catch (error) {
      setMessage(error instanceof Error && error.name !== 'TimeoutError' ? error.message : '接続に時間がかかっています。少し待って再度お試しください。')
      setBusy(false)
    }
  }
  const hasPurchase = !!ledger?.purchases.length
  const purchaseForm = <div className="space-y-4 rounded-2xl border border-indigo-100 bg-white p-5">
    <h2 className="text-lg font-bold">入会金＋4回チケット</h2>
    <dl className="space-y-3 text-sm">
      <div className="flex justify-between"><dt>入会金</dt><dd>5,000円</dd></div>
      <div className="flex justify-between"><dt>4回チケット</dt><dd>5,000円</dd></div>
      <div className="flex justify-between text-green-700"><dt>クーポン（自動適用）</dt><dd>−1,000円</dd></div>
      <div className="flex justify-between border-t pt-3 text-xl font-bold"><dt>お支払い合計</dt><dd>9,000円</dd></div>
    </dl>
    <button onClick={start} disabled={!ready || busy} className="w-full rounded-xl bg-indigo-600 px-4 py-4 font-bold text-white disabled:opacity-50">{busy ? '決済画面を開いています…' : '9,000円でテスト購入へ進む'}</button>
    <p className="text-xs text-gray-500">実際の請求はありません。テストカードで決済すると、テスト専用の4回チケットが追加されます。</p>
  </div>
  return <section className="mx-auto max-w-xl space-y-5">
    <Link href="/portal" className="text-sm text-indigo-700">← 生徒ホームに戻る</Link>
    <h1 className="text-2xl font-bold text-gray-900">チケット購入・テスト記録</h1>
    <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">福山さん限定のテストです。通常のチケット・売上には反映されません。</p>
    {result && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm">{result}</p>}
    {message && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm">{message}</p>}
    {hasPurchase && ledger && <>
      <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm text-gray-600">現在のテストチケット</h2>
        <p className="mt-2 text-4xl font-bold text-indigo-700">残り{ledger.tickets}回</p>
        <p className="mt-3 text-sm">4回チケットを{ledger.purchases.length}枚購入済み</p>
      </section>
      <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">テスト購入履歴</h2>
        {ledger.purchases.map(order=><article key={order.session_id} className="space-y-2 border-t pt-4 text-sm">
          <p className="font-bold">入会金＋4回チケット ／ 9,000円</p>
          <p>入会金5,000円 ＋ チケット5,000円 − クーポン1,000円</p>
          <p>{order.paid_at ? new Date(order.paid_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}) : ''}</p>
          <details className="text-xs text-gray-500"><summary className="cursor-pointer">照合番号を見る</summary><p className="break-all">{order.session_id}</p></details>
        </article>)}
      </section>
      <details className="rounded-xl border border-gray-200 bg-white p-4"><summary className="cursor-pointer font-medium text-indigo-700">もう一度テスト購入する</summary><div className="mt-4">{purchaseForm}</div></details>
    </>}
    {!hasPurchase && purchaseForm}
    <button onClick={()=>router.refresh()} className="w-full rounded-xl border border-indigo-200 p-3 text-sm text-indigo-700">支払い済みなのに反映されない場合：記録を再確認</button>
    {!ready && <p role="status" className="text-sm text-amber-800">記録または接続設定を確認できませんでした。再確認してください。</p>}
    <Link href="/portal/billing/test/history" className="block text-center text-xs text-gray-500">以前の1回券テストの履歴を見る</Link>
  </section>
}
