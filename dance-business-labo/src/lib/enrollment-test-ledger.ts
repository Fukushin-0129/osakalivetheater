import 'server-only'
import type { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import { isPaidTestCheckout, type TestCheckout } from './payment-test-policy'
import { isEnrollmentTestCheckout as isOwnedTestCheckout } from './enrollment-test-policy'

type Admin = NonNullable<Awaited<ReturnType<typeof getAuthenticatedPortalStudent>>['admin']>
export type EnrollmentOrder = { session_id: string; amount_jpy: number; ticket_count: number; status: string; paid_at: string | null; created_at: string }
export type EnrollmentLedger = { tickets: number; sales: number; purchases: EnrollmentOrder[]; pending: string[] }

export async function readEnrollmentLedger(admin: Admin, userId: string, studentId: string): Promise<EnrollmentLedger> {
  const { data, error } = await admin.from('stripe_enrollment_test_orders')
    .select('session_id, amount_jpy, ticket_count, status, paid_at, created_at')
    .eq('user_id', userId).eq('student_id', studentId).order('created_at', { ascending: false })
  if (error) throw new Error('Test ledger unavailable')
  const rows: EnrollmentOrder[] = data ?? []
  const purchases = rows.filter(row => row.status === 'completed')
  return {
    tickets: purchases.reduce((sum, row) => sum + row.ticket_count, 0),
    sales: purchases.reduce((sum, row) => sum + row.amount_jpy, 0),
    purchases,
    pending: rows.filter(row => row.status === 'pending').map(row => row.session_id),
  }
}

export async function recordEnrollmentOrder(admin: Admin, session: TestCheckout, userId: string, studentId: string) {
  if (!isOwnedTestCheckout(session, userId, studentId)) throw new Error('Invalid test checkout')
  const { error } = await admin.rpc('record_owner_enrollment_test_order', {
    p_session_id: session.id, p_user_id: userId, p_student_id: studentId,
    p_status: isPaidTestCheckout(session) ? 'completed' : session.status === 'expired' ? 'expired' : 'pending',
  })
  if (error) throw new Error('Test order could not be saved')
}
