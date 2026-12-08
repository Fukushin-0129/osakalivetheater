import 'server-only'
import { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import { isPaymentTestOwner, isTestPaymentConfigured, type TestCheckout } from './payment-test-policy'

export async function getPaymentTestOwner() {
  const { user, student, admin } = await getAuthenticatedPortalStudent()
  return { user, student, admin, eligible: isPaymentTestOwner(user, student) }
}

export function paymentTestReady() {
  return isTestPaymentConfigured(process.env)
}

// Use a separate test-only key. Never fall back to STRIPE_SECRET_KEY.
export async function requestTestCheckout(path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<TestCheckout> {
  if (!paymentTestReady()) throw new Error('Test payment is not configured')
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_TEST_SECRET_KEY}`,
      ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(`Stripe test request failed (${response.status})`)
  return response.json()
}
