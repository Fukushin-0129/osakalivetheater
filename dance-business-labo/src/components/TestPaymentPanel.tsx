'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { TestLedger } from '@/lib/payment-test-ledger'
import TestPurchaseNotice from '@/components/TestPurchaseNotice'

async function readReceipt(id: string | null): Promise<{ paid: boolean; expired: boolean; ledger: TestLedger }> {
  const response = await fetch('/api/portal/billing/test-checkout/reconcile', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: id }), cache: 'no-store', signal: AbortSignal.timeout(20000),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}
function receiptMessage(result: { paid: boolean; expired: boolean }) {
  return result.paid ? '' : result.expired ? 'この決済は有効期限が切れています。チケット購入画面からやり直してください。' : '決済結果を確認中です。追加の決済をせず、少し待って「決済結果を再確認」を押してください。'
}
function failureMessage(error: unknown) {
  if (error instanceof Error && error.name !== 'TimeoutError') return error.message
  return '接続に時間がかかっています。追加の決済をせず、少し待って再確認してください。'
}

export default function TestPaymentPanel({ ready, initialLedger, initialSessionId, canceled }: { ready: boolean; initialLedger: TestLedger | null; initialSessionId: string | null; canceled: boolean }) {
  const recorded = initialLedger?.purchases.some(order => order.session_id === initialSessionId) ?? false
  const needsReconciliation = Boolean((initialSessionId && !recorded) || initialLedger?.pending.length)
  const [busy, setBusy] = useState(ready && needsReconciliation)
  const [ledger, setLedger] = useState(initialLedger)
  const [message, setMessage] = useState(recorded ? '' : initialSessionId ? '決済結果を確認しています…' : canceled ? '決済を中止しました。購入は完了していません。' : '')
  const [paid, setPaid] = useState(recorded)
  const attempt = useRef<string | null>(null)

  async function verify() {
    setBusy(true)
    setMessage('決済結果を確認しています…')
    try {
      const result = await readReceipt(initialSessionId)
      setLedger(result.ledger)
      setPaid(result.paid)
      setMessage(initialSessionId ? receiptMessage(result) : '購入情報を更新しました。')
    } catch (error) { setMessage(failureMessage(error)) }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (!ready || !needsReconciliation) return
    let active = true
    readReceipt(initialSessionId).then(result => {
      if (active) { setLedger(result.ledger); setPaid(result.paid); if (initialSessionId) setMessage(receiptMessage(result)) }
    }).catch(error => { if (active) setMessage(failureMessage(error)) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [initialSessionId, ready, needsReconciliation])

  async function start() {
    if (busy) return
    setBusy(true)
    setMessage('決済画面を開いています…')
    attempt.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/portal/billing/test-checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: attempt.current }), signal: AbortSignal.timeout(20000),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      window.location.assign(result.url)
    } catch (error) { setMessage(failureMessage(error)); setBusy(false) }
  }

  if (initialSessionId && paid) return (
    <section className="mx-auto max-w-xl space-y-5">
      <TestPurchaseNotice />
      <div className="rounded-2xl border border-green-100 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 size={56} className="mx-auto text-green-600" aria-hidden="true" />
        <h1 className="mt-4 text-2xl font-bold text-gray-900">購入が完了しました</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">レッスン1回チケットを追加しました。<br />チケット残数と購入履歴をご確認いただけます。</p>
        <dl className="mt-6 divide-y divide-gray-100 rounded-xl bg-gray-50 px-4 text-left text-sm">
          <div className="flex justify-between gap-3 py-3"><dt>購入したチケット</dt><dd className="font-bold">レッスン1回分</dd></div>
          <div className="flex justify-between gap-3 py-3"><dt>お支払い（テスト）</dt><dd className="font-bold">1,000円</dd></div>
          <div className="flex justify-between gap-3 py-3"><dt>現在のチケット残数</dt><dd className="font-bold text-indigo-700">{ledger?.tickets ?? 0}回分</dd></div>
        </dl>
        <Link href="/portal/billing/test/tickets" className="mt-6 block rounded-lg bg-indigo-600 px-4 py-4 font-bold text-white">チケットを確認する →</Link>
        <Link href="/portal/billing/test/history" className="mt-3 block rounded-lg border border-indigo-200 px-4 py-4 font-bold text-indigo-700">購入履歴を見る →</Link>
      </div>
      <Link href="/portal/billing/test" className="block py-2 text-center text-sm text-indigo-700">チケット購入画面に戻る</Link>
      <Link href="/portal" className="block py-2 text-center text-sm text-indigo-700">生徒ホームに戻る</Link>
    </section>
  )

  return (
    <section className="mx-auto max-w-xl space-y-5">
      <Link href="/portal" className="text-sm text-indigo-700">← 生徒ホームに戻る</Link>
      <TestPurchaseNotice />
      <Link href="/portal/billing/enrollment-test" className="block rounded-xl border border-indigo-200 bg-white p-5 font-bold text-indigo-700 shadow-sm">入会金＋4回チケット・1,000円クーポンのテスト →</Link>
      <h1 className="text-2xl font-bold text-gray-900">{initialSessionId ? '決済結果を確認しています' : 'チケットを購入する'}</h1>
      <div className="grid grid-cols-2 gap-3">
        <Link href="/portal/billing/test/tickets" className="rounded-xl border border-indigo-200 bg-white p-4 text-indigo-950 shadow-sm"><span className="block text-sm">持っているチケット</span><strong className="mt-2 block text-2xl">{ledger ? `${ledger.tickets}回分` : '確認中'}</strong><span className="mt-2 block text-sm text-indigo-700">チケットを見る →</span></Link>
        <Link href="/portal/billing/test/history" className="rounded-xl border border-indigo-200 bg-white p-4 text-indigo-950 shadow-sm"><span className="block text-sm">これまでの購入</span><strong className="mt-2 block text-2xl">{ledger ? `${ledger.purchases.length}件` : '確認中'}</strong><span className="mt-2 block text-sm text-indigo-700">購入履歴を見る →</span></Link>
      </div>
      {message && <p role="status" className="rounded-lg bg-blue-50 p-4 text-sm leading-6 text-blue-950">{message}</p>}
      {!ready && <p role="status" className="text-sm text-amber-800">購入の接続設定を準備中です。少し待って画面を開き直してください。</p>}
      {initialSessionId ? <button disabled={busy || !ready} onClick={() => void verify()} className="min-h-12 w-full rounded-lg bg-indigo-600 px-4 font-bold text-white disabled:opacity-50">{busy ? '確認中…' : '決済結果を再確認'}</button> : <div className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">レッスン1回チケット</h2>
        <p className="text-sm text-gray-600">1回分のチケットを購入します。</p>
        <p className="text-3xl font-bold text-gray-900">1,000円<span className="ml-2 text-sm font-normal">（テスト価格・請求なし）</span></p>
        <div className="rounded-lg bg-gray-50 p-4 text-sm leading-7"><p className="font-bold">次の画面では、このテスト用カードを入力</p><p className="break-all">番号：4242 4242 4242 4242</p><p>有効期限：12/34 ／ コード：123</p><p>名前：ローマ字 ／ メール：ご自身のアドレス</p><p className="mt-2 text-xs text-gray-600">本物のカード情報は入力しないでください。</p></div>
        <button disabled={busy || !ready} onClick={() => void start()} className="min-h-14 w-full rounded-lg bg-indigo-600 px-4 font-bold text-white disabled:opacity-50">{busy ? '決済画面を開いています…' : '1,000円で購入手続きへ（テスト）'}</button>
        <p className="text-center text-xs text-gray-500">購入手続き → Stripeで決済 → 購入完了 → チケット確認</p>
      </div>}
      {!initialSessionId && ledger?.purchases[0] && <Link href={`/portal/billing/test?test_session=${encodeURIComponent(ledger.purchases[0].session_id)}`} className="block rounded-xl border border-indigo-200 bg-white px-4 py-4 text-center text-sm font-bold text-indigo-700">前回の購入完了画面を見る →</Link>}
    </section>
  )
}
