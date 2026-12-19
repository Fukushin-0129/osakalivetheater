import 'server-only'
import { paymentTestReady } from './payment-test'
import { ENROLLMENT_TEST_COUPON } from './enrollment-test-policy'

type Coupon = { id: string; livemode: boolean; valid: boolean; currency: string | null; amount_off: number | null; percent_off: number | null }
export function validEnrollmentTestCoupon(c: Coupon) {
  return c.id === ENROLLMENT_TEST_COUPON && c.livemode === false && c.valid === true &&
    c.currency === 'jpy' && c.amount_off === 1000 && c.percent_off === null
}
export async function ensureEnrollmentTestCoupon() {
  if (!paymentTestReady()) throw new Error('Test payment is not configured')
  // This fixed test-only coupon never uses a live key or a customer record.
  const headers = { Authorization: `Bearer ${process.env.STRIPE_TEST_SECRET_KEY}` }
  const url = 'https://api.stripe.com/v1/coupons'
  let response = await fetch(url + '/' + ENROLLMENT_TEST_COUPON, {
    headers, cache: 'no-store', signal: AbortSignal.timeout(10000),
  })
  if (response.status === 404) {
    response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': ENROLLMENT_TEST_COUPON },
      body: new URLSearchParams({ id: ENROLLMENT_TEST_COUPON, currency: 'jpy', amount_off: '1000', duration: 'once', name: '入会時1,000円引き（テスト）' }),
      cache: 'no-store', signal: AbortSignal.timeout(10000),
    })
    // Another request may have created the same coupon first.
    if (!response.ok) response = await fetch(url + '/' + ENROLLMENT_TEST_COUPON, {
      headers, cache: 'no-store', signal: AbortSignal.timeout(10000),
    })
  }
  if (!response.ok || !validEnrollmentTestCoupon(await response.json())) throw new Error('Test coupon could not be verified')
}
