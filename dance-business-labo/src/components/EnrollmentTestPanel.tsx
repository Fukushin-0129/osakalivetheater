'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'

export default function EnrollmentTestPanel({ ready, result }: { ready: boolean; result: string }) {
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
  return (
    <section className="mx-auto max-w-xl space-y-5">
      <Link href="/portal/billing/test" className="text-sm text-indigo-700">← テスト決済メニューに戻る</Link>
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
        <p className="font-bold">福山隆志さん限定・請求なしのテスト</p>
        <p className="mt-2 text-sm leading-6">今回は金額とクーポンを確認する画面です。実際の請求・チケット発行・売上登録は行いません。</p>
      </div>
      <h1 className="text-2xl font-bold text-gray-900">入会金＋4回チケットのテスト決済</h1>
      <dl className="divide-y divide-gray-100 rounded-2xl bg-white px-5 shadow-sm">
        <div className="flex justify-between py-4"><dt>入会金</dt><dd>5,000円</dd></div>
        <div className="flex justify-between py-4"><dt>4回チケット</dt><dd>5,000円</dd></div>
        <div className="flex justify-between py-4 text-green-700"><dt>入会時クーポン（自動適用）</dt><dd>−1,000円</dd></div>
        <div className="flex justify-between py-5 text-xl font-bold"><dt>合計（テスト）</dt><dd>9,000円</dd></div>
      </dl>
      {result && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">{result}</p>}
      {message && <p role="status" className="rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-950">{message}</p>}
      {!ready && <p role="status" className="text-sm text-amber-800">テスト接続の設定を準備中です。</p>}
      <button onClick={start} disabled={!ready || busy} className="w-full rounded-xl bg-indigo-600 px-5 py-4 font-bold text-white disabled:opacity-50">
        {busy ? '開いています…' : 'Stripeで9,000円のテスト画面を確認する'}
      </button>
      <p className="text-xs leading-6 text-gray-500">クーポンは自動適用されます。金額の確認だけならカード入力は不要です。</p>
      <Link href="/portal" className="block py-2 text-center text-sm text-indigo-700">生徒ホームに戻る</Link>
    </section>
  )
}
