import { NextRequest, NextResponse } from 'next/server'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { isOwnedTestCheckout, isPaidTestCheckout } from '@/lib/payment-test-policy'
import { readTestLedger, recordTestOrder } from '@/lib/payment-test-ledger'

export const runtime = 'nodejs'
export const maxDuration = 60
const json = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function POST(req: NextRequest) {
  try {
    const { user, student, eligible, admin } = await getPaymentTestOwner()
    if (!user) return json({ error: 'ログインしてください。' }, 401)
    if (!eligible || !student || !admin) return json({ error: 'テスト決済の対象ではありません。' }, 403)
    if (!paymentTestReady()) return json({ error: 'テスト決済の接続設定を準備中です。' }, 503)
    const origin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://osakalivetheater.vercel.app').origin
    if (req.headers.get('origin') !== origin) return json({ error: '操作元を確認できません。' }, 403)
    const body = await req.json().catch(() => null)
    if (!body || (body.sessionId != null && (typeof body.sessionId !== 'string' || !/^cs_test_[A-Za-z0-9]+$/.test(body.sessionId) || body.sessionId.length > 255))) {
      return json({ error: '決済番号が正しくありません。' }, 400)
    }
    const before = await readTestLedger(admin, user.id, student.id)
    // A saved completed order is already verified; avoid repeating the Stripe round-trip.
    const recorded = before.purchases.some(order => order.session_id === body.sessionId)
    const ids = [...new Set<string>([...(body.sessionId && !recorded ? [body.sessionId] : []), ...before.pending.slice(0, 10)])]
    if (ids.length === 0) return json({ paid: recorded, expired: false, ledger: before })
    let paid = recorded
    let expired = false
    // Bounded concurrent retrieval also recovers payments when the checkout return tab was closed.
    await Promise.all(ids.map(async id => {
      const session = await requestTestCheckout(`/${encodeURIComponent(id)}`)
      if (!isOwnedTestCheckout(session, user.id, student.id)) throw new Error('Invalid checkout owner')
      await recordTestOrder(admin, session, user.id, student.id)
      if (id === body.sessionId) { paid = isPaidTestCheckout(session); expired = session.status === 'expired' }
    }))
    return json({ paid, expired, ledger: await readTestLedger(admin, user.id, student.id) })
  } catch {
    return json({ error: 'テスト記録の反映を確認できませんでした。決済をやり直さず「記録を再確認」を押してください。' }, 502)
  }
}
