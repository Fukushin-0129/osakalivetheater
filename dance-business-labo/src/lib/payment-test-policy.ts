// This pilot is intentionally limited to the owner's linked student account.
export const TEST_PAYMENT_AMOUNT = 1000
export const TEST_PAYMENT_KIND = 'owner_payment_test_ledger_v2'

export function isPaymentTestOwner(
  user: { id: string; email?: string; email_confirmed_at?: string | null } | null,
  student: { id: string; name: string } | null,
) {
  return Boolean(
    user?.email_confirmed_at &&
    user.email?.toLowerCase() === 'osakalivetheater@yahoo.co.jp' &&
    student?.name.replace(/[\s\u3000]/g, '') === '福山隆志',
  )
}

export function isTestPaymentConfigured(env: Record<string, string | undefined>) {
  return env.STRIPE_TEST_PAYMENTS_ENABLED === 'true' &&
    /^sk_test_[A-Za-z0-9]+$/.test(env.STRIPE_TEST_SECRET_KEY ?? '')
}

export type TestCheckout = {
  id: string
  url?: string | null
  livemode: boolean
  mode: string
  currency: string | null
  amount_total: number | null
  status: string | null
  payment_status: string
  metadata: Record<string, string> | null
}

export function isOwnedTestCheckout(session: TestCheckout, userId: string, studentId: string) {
  return session.livemode === false && session.id.startsWith('cs_test_') &&
    session.mode === 'payment' && session.currency === 'jpy' &&
    session.amount_total === TEST_PAYMENT_AMOUNT &&
    session.metadata?.kind === TEST_PAYMENT_KIND &&
    session.metadata?.test_user_id === userId &&
    session.metadata?.test_student_id === studentId
}

export function isPaidTestCheckout(session: TestCheckout) {
  return session.status === 'complete' && session.payment_status === 'paid'
}
