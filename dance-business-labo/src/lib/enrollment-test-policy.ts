import type { TestCheckout } from './payment-test-policy'

export const ENROLLMENT_TEST_KIND = 'owner_enrollment_coupon_test_v1'
export const ENROLLMENT_TEST_COUPON = 'dance_labo_enrollment_test_1000_v1'
export const ENROLLMENT_TEST_SUBTOTAL = 10000
export const ENROLLMENT_TEST_DISCOUNT = 1000
export const ENROLLMENT_TEST_TOTAL = 9000

export type EnrollmentCheckout = TestCheckout & {
  amount_subtotal?: number | null
  total_details?: { amount_discount: number; amount_tax: number; amount_shipping: number } | null
}
export function isEnrollmentTestCheckout(session: EnrollmentCheckout, userId: string, studentId: string) {
  return session.livemode === false && /^cs_test_[A-Za-z0-9]+$/.test(session.id) &&
    session.mode === 'payment' && session.currency === 'jpy' &&
    session.amount_subtotal === ENROLLMENT_TEST_SUBTOTAL &&
    session.amount_total === ENROLLMENT_TEST_TOTAL &&
    session.total_details?.amount_discount === ENROLLMENT_TEST_DISCOUNT &&
    session.total_details?.amount_tax === 0 && session.total_details?.amount_shipping === 0 &&
    session.metadata?.kind === ENROLLMENT_TEST_KIND &&
    session.metadata?.test_user_id === userId && session.metadata?.test_student_id === studentId
}
export function enrollmentTestParams(origin: string, userId: string, studentId: string) {
  const params = new URLSearchParams({
    mode: 'payment', locale: 'ja',
    'payment_method_types[0]': 'card',
    'discounts[0][coupon]': ENROLLMENT_TEST_COUPON,
    'metadata[kind]': ENROLLMENT_TEST_KIND,
    'metadata[test_user_id]': userId, 'metadata[test_student_id]': studentId,
    success_url: origin + '/portal/billing/enrollment-test?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: origin + '/portal/billing/enrollment-test?canceled=true',
  })
  for (const [i, name] of ['入会金（テスト・請求なし）', '4回レッスンチケット（テスト・請求なし）'].entries()) {
    params.set(`line_items[${i}][price_data][currency]`, 'jpy')
    params.set(`line_items[${i}][price_data][unit_amount]`, '5000')
    params.set(`line_items[${i}][price_data][product_data][name]`, name)
    params.set(`line_items[${i}][quantity]`, '1')
  }
  return params
}
