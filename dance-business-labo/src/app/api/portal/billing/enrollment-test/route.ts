import { NextRequest, NextResponse } from 'next/server'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { ensureEnrollmentTestCoupon } from '@/lib/enrollment-test-coupon'
import { enrollmentTestParams, isEnrollmentTestCheckout } from '@/lib/enrollment-test-policy'

import { readEnrollmentLedger, recordEnrollmentOrder } from '@/lib/enrollment-test-ledger'

export const runtime = 'nodejs'
export const maxDuration = 60
const json = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function POST(req: NextRequest) {
  try {
    const { user, student, eligible, admin } = await getPaymentTestOwner()
    if (!user) return json({ error: 'ログインしてください。' }, 401)
    if (!eligible || !student || !admin) return json({ error: '福山さん限定のテストです。' }, 403)
    if (!paymentTestReady()) return json({ error: 'テスト接続の設定を確認してください。' }, 503)
    const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://osakalivetheater.vercel.app').origin
    if (req.headers.get('origin') !== origin) return json({ error: '操作元を確認できません。' }, 403)
    const body = await req.json().catch(() => null)
    if (!body || typeof body.attemptId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.attemptId)) {
      return json({ error: '画面を開き直してください。' }, 400)
    }
    await readEnrollmentLedger(admin, user.id, student.id)
    await ensureEnrollmentTestCoupon()
    const session = await requestTestCheckout('', enrollmentTestParams(origin, user.id, student.id),
      `owner-enrollment-test:${user.id}:${student.id}:${body.attemptId}`)
    if (!isEnrollmentTestCheckout(session, user.id, student.id) || !session.url ||
      new URL(session.url).origin !== 'https://checkout.stripe.com') {
      return json({ error: 'クーポン適用後の9,000円を確認できませんでした。' }, 502)
    }
    await recordEnrollmentOrder(admin, session, user.id, student.id)
    return json({ url: session.url })
  } catch {
    return json({ error: 'テスト決済画面を開けませんでした。時間をおいて再度お試しください。' }, 502)
  }
}
