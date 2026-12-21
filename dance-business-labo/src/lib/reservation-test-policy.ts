import type { TestCheckout } from './payment-test-policy'
export const RESERVATION_TEST_KIND = 'owner_reservation_ticket_test_v1'
export function isReservationTestCheckout(session: TestCheckout, userId: string, studentId: string, attemptId: string) {
  return session.livemode === false && /^cs_test_[A-Za-z0-9]+$/.test(session.id) &&
    session.mode === 'payment' && session.currency === 'jpy' && session.amount_total === 5000 &&
    session.metadata?.kind === RESERVATION_TEST_KIND && session.metadata?.test_user_id === userId &&
    session.metadata?.test_student_id === studentId && session.metadata?.test_attempt_id === attemptId
}
export function reservationTestParams(origin: string, userId: string, studentId: string, attemptId: string) {
  return new URLSearchParams({
    mode: 'payment', locale: 'ja', 'payment_method_types[0]': 'card',
    'metadata[kind]': RESERVATION_TEST_KIND, 'metadata[test_user_id]': userId,
    'metadata[test_student_id]': studentId, 'metadata[test_attempt_id]': attemptId,
    'line_items[0][price_data][currency]': 'jpy', 'line_items[0][price_data][unit_amount]': '5000',
    'line_items[0][price_data][product_data][name]': '4回レッスンチケット（予約テスト・請求なし）',
    'line_items[0][quantity]': '1',
    success_url: origin + '/portal/reserve/test?attempt=' + attemptId,
    cancel_url: origin + '/portal/reserve/test?attempt=' + attemptId + '&canceled=true',
  })
}
export type ReservationTest = {
 id: string; lesson_id: string; lesson_title: string; scheduled_at: string; location: string | null;
 status: string; session_id: string | null; confirmed_at: string | null
}
