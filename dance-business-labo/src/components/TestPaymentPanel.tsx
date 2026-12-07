'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

async function readReceipt(id: string): Promise<{ paid: boolean; expired: boolean }> {
  const response = await fetch(`/api/portal/billing/test-checkout?session_id=${encodeURIComponent(id)}`, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

function receiptMessage(result: { paid: boolean; expired: boolean }) {
  return result.paid ? 'テスト決済が完了しました。実際の請求はありません。' : result.expired ? 'このテスト決済は有効期限が切れています。' : '決済の完了はまだ確認できていません。少し待って再確認してください。'
}

export default function TestPaymentPanel({ ready, initialSessionId, canceled }: { ready: boolean; initialSessionId: string | null; canceled: boolean }) {
  const [busy, setBusy] = useState(Boolean(initialSessionId))
  const [message, setMessage] = useState(initialSessionId ? '決済結果を確認しています…' : canceled ? 'テスト決済を中止しました。再度試すことができます。' : '')
  const [paid, setPaid] = useState(false)
  const [sessionId, setSessionId] = useState(initialSessionId)
  const attempt = useRef<string | null>(null)

  async function verify(id: string) {
    setBusy(true)
    setMessage('決済結果を確認しています…')
    try {
      const result = await readReceipt(id)
      setPaid(result.paid === true)
      setMessage(receiptMessage(result))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '決済結果を確認できませんでした。')
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!initialSessionId) return
    let active = true
    readReceipt(initialSessionId).then(result => {
      if (active) { setPaid(result.paid === true); setMessage(receiptMessage(result)) }
    }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : '決済結果を確認できませんでした。')
    }).finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [initialSessionId])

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
        <p className="mt-2">売上台帳・月謝・チケット残数には反映されません。本物のカード情報は入力しないでください。</p>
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
        {sessionId && !paid && <button disabled={busy || !ready} onClick={() => void verify(sessionId)} className="min-h-12 w-full rounded-lg border border-indigo-300 px-4 text-indigo-700 disabled:opacity-50">決済結果を再確認</button>}
        <button disabled={busy || !ready} onClick={() => { if (paid || sessionId) { attempt.current = null; setPaid(false); setSessionId(null) } void start() }} className="min-h-12 w-full rounded-lg bg-indigo-600 px-4 font-bold text-white disabled:opacity-50">
          {busy ? '確認中…' : paid || sessionId ? '新しくテスト決済する' : 'テスト決済を試す'}
        </button>
      </div>
    </section>
  )
}
