import { NextRequest, NextResponse } from 'next/server'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { isOwnedTestCheckout, isPaidTestCheckout, TEST_PAYMENT_AMOUNT, TEST_PAYMENT_KIND } from '@/lib/payment-test-policy'
import { readTestLedger, recordTestOrder } from '@/lib/payment-test-ledger'

export const runtime = 'nodejs'

const json = (data: object, status = 200) => NextResponse.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})

export async function POST(req: NextRequest) {
  try {
    const { user, student, eligible, admin } = await getPaymentTestOwner()
    if (!user) return json({ error: 'ログインしてください。' }, 401)
    if (!eligible || !student || !admin) return json({ error: 'テスト決済の対象ではありません。' }, 403)
    if (!paymentTestReady()) return json({ error: 'テスト決済の接続設定を準備中です。' }, 503)
    const body = await req.json().catch(() => null)
    if (!body || typeof body.attemptId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.attemptId)) {
      return json({ error: 'もう一度画面を開いてください。' }, 400)
    }
    const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://osakalivetheater.vercel.app').origin
    if (req.headers.get('origin') !== origin) return json({ error: '操作元を確認できません。' }, 403)
    // Fail closed before creating a Stripe session if the isolated ledger is unavailable.
    await readTestLedger(admin, user.id, student.id)
    const params = new URLSearchParams({
      mode: 'payment',
      locale: 'ja',
      'payment_method_types[0]': 'card',
      'line_items[0][price_data][currency]': 'jpy',
      'line_items[0][price_data][unit_amount]': String(TEST_PAYMENT_AMOUNT),
      'line_items[0][price_data][product_data][name]': 'レッスン1回・テスト決済（請求なし）',
      'line_items[0][quantity]': '1',
      'metadata[kind]': TEST_PAYMENT_KIND,
      'metadata[test_user_id]': user.id,
      'metadata[test_student_id]': student.id,
      success_url: `${origin}/portal/billing/test?test_session={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/portal/billing/test?canceled=true`,
    })
    // No customer email or live payment metadata is sent to the sandbox.
    const session = await requestTestCheckout('', params, `owner-test:${user.id}:${student.id}:${body.attemptId}`)
    if (!isOwnedTestCheckout(session, user.id, student.id) || !session.url || new URL(session.url).origin !== 'https://checkout.stripe.com') {
      return json({ error: 'テスト決済画面を確認できませんでした。' }, 502)
    }
    await recordTestOrder(admin, session, user.id, student.id)
    return json({ url: session.url })
  } catch {
    return json({ error: 'テスト決済に接続できませんでした。時間をおいて再度お試しください。' }, 502)
  }
}

export async function GET(req: NextRequest) {
  try {
    const { user, student, eligible } = await getPaymentTestOwner()
    if (!user) return json({ error: 'ログインしてください。' }, 401)
    if (!eligible || !student) return json({ error: 'テスト決済の対象ではありません。' }, 403)
    if (!paymentTestReady()) return json({ error: 'テスト決済の接続設定を準備中です。' }, 503)
    const id = req.nextUrl.searchParams.get('session_id') ?? ''
    if (!/^cs_test_[A-Za-z0-9]+$/.test(id) || id.length > 255) return json({ error: '決済番号が正しくありません。' }, 400)
    const session = await requestTestCheckout(`/${encodeURIComponent(id)}`)
    if (!isOwnedTestCheckout(session, user.id, student.id)) return json({ error: '決済を確認できませんでした。' }, 404)
    return json({ paid: isPaidTestCheckout(session), expired: session.status === 'expired', amount: session.amount_total })
  } catch {
    return json({ error: '決済結果を確認できませんでした。再確認してください。' }, 502)
  }
}
