'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { TestLedger } from '@/lib/payment-test-ledger'

async function readReceipt(id: string | null): Promise<{ paid: boolean; expired: boolean; ledger: TestLedger }> {
  const response = await fetch('/api/portal/billing/test-checkout/reconcile', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: id }), cache: 'no-store',
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

function receiptMessage(result: { paid: boolean; expired: boolean }) {
  return result.paid ? 'テスト決済を記録しました。テスト用チケット1回分・売上1,000円を反映済みです。実際の請求はありません。' : result.expired ? 'このテスト決済は有効期限が切れています。' : '決済の完了はまだ確認できていません。少し待って再確認してください。'
}

export default function TestPaymentPanel({ ready, initialLedger, initialSessionId, canceled }: { ready: boolean; initialLedger: TestLedger | null; initialSessionId: string | null; canceled: boolean }) {
  const [busy, setBusy] = useState(ready)
  const [ledger, setLedger] = useState(initialLedger)
  const [message, setMessage] = useState(initialSessionId ? '決済結果を確認しています…' : canceled ? 'テスト決済を中止しました。再度試すことができます。' : '')
  const [paid, setPaid] = useState(false)
  const [sessionId, setSessionId] = useState(initialSessionId)
  const attempt = useRef<string | null>(null)

  async function verify(id: string | null) {
    setBusy(true)
    setMessage('決済結果を確認しています…')
    try {
      const result = await readReceipt(id)
      setLedger(result.ledger)
      setPaid(result.paid === true)
      setMessage(id ? receiptMessage(result) : 'テスト専用の記録を更新しました。')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '決済結果を確認できませんでした。')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!ready) return
    let active = true
    readReceipt(initialSessionId).then(result => {
      if (active) { setLedger(result.ledger); setPaid(result.paid === true); if (initialSessionId) setMessage(receiptMessage(result)) }
    }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : '決済結果を確認できませんでした。')
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [initialSessionId, ready])

  async function start() {
    if (busy) return
    setBusy(true)
    setMessage('')
    attempt.current ??= crypto.randomUUID()
    try {
      const response = await fetch('/api/portal/billing/test-checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId: attempt.current }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      window.location.assign(result.url)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'テスト決済を開始できませんでした。')
      setBusy(false)
    }
  }

  return (
    <section className="mx-auto max-w-xl space-y-5">
      <Link href="/portal" className="text-sm text-indigo-700">← ホームに戻る</Link>
      <h1 className="text-2xl font-bold text-gray-900">福山隆志さんのテスト決済</h1>
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-bold">練習用です。実際のお金は動きません。</p>
        <p className="mt-2">この画面のテスト専用チケット・売上記録にだけ反映します。通常のチケット・月謝・売上には入りません。本物のカード情報は入力しないでください。</p>
      </div>
      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5">
        <h2 className="font-bold text-indigo-950">テスト専用の残数・売上</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <div><dt className="text-sm">チケット残数</dt><dd className="text-2xl font-bold">{ledger ? `${ledger.tickets}回` : '確認できません'}</dd></div>
          <div><dt className="text-sm">売上合計（テスト）</dt><dd className="text-2xl font-bold">{ledger ? `${ledger.sales.toLocaleString('ja-JP')}円` : '確認できません'}</dd></div>
        </dl>
        <p className="mt-3 text-xs">テスト用チケットは実際のレッスンには使用できません。</p>
      </div>
      <div className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">レッスン1回（練習用）</h2>
        <p className="text-2xl font-bold">1,000円 <span className="text-sm font-normal">（テスト金額・請求なし）</span></p>
        <div className="rounded-lg bg-gray-50 p-4 text-sm leading-7">
          <p>テスト用カード番号：<strong className="break-all">4242 4242 4242 4242</strong></p>
          <p>有効期限：将来の年月 ／ セキュリティコード：任意の数字3桁</p>
        </div>
        {!ready && <p role="status" className="text-sm text-amber-800">テスト決済の接続設定を準備中です。設定後にこの画面を開き直してください。</p>}
        {message && <p role={paid ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${paid ? 'bg-green-50 text-green-800' : 'bg-blue-50 text-blue-900'}`}>{message}</p>}
        <button disabled={busy || !ready} onClick={() => void verify(sessionId)} className="min-h-12 w-full rounded-lg border border-indigo-300 px-4 text-indigo-700 disabled:opacity-50">記録を再確認</button>
        <button disabled={busy || !ready} onClick={() => { if (paid || sessionId) { attempt.current = null; setPaid(false); setSessionId(null) } void start() }} className="min-h-12 w-full rounded-lg bg-indigo-600 px-4 font-bold text-white disabled:opacity-50">
          {busy ? '確認中…' : paid || sessionId ? '新しくテスト決済する' : 'テスト決済を試す'}
        </button>
      </div>
      <div className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="font-bold">テスト売上記録</h2>
        {!ledger?.purchases.length && <p className="mt-3 text-sm text-gray-600">記録はまだありません。</p>}
        <ul className="mt-3 divide-y">
          {ledger?.purchases.map(order => <li key={order.session_id} className="py-3 text-sm">
            <p>{new Date(order.paid_at!).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p>
            <p className="font-medium">レッスン1回（テスト）　+{order.ticket_count}回 ／ {order.amount_jpy.toLocaleString('ja-JP')}円</p>
            <p className="mt-1 break-all text-xs text-gray-500">決済番号：{order.session_id}</p>
          </li>)}
        </ul>
      </div>
    </section>
  )
}
