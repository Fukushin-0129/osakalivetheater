import 'server-only'
import type { getAuthenticatedPortalStudent } from '@/lib/portal/auth'
import { isOwnedTestCheckout, isPaidTestCheckout, type TestCheckout } from './payment-test-policy'

type Admin = NonNullable<Awaited<ReturnType<typeof getAuthenticatedPortalStudent>>['admin']>
export type TestOrder = { session_id: string; amount_jpy: number; ticket_count: number; status: string; paid_at: string | null; created_at: string }
export type TestLedger = { tickets: number; sales: number; purchases: TestOrder[]; pending: string[] }

export async function readTestLedger(admin: Admin, userId: string, studentId: string): Promise<TestLedger> {
  const { data, error } = await admin.from('stripe_test_orders')
    .select('session_id, amount_jpy, ticket_count, status, paid_at, created_at')
    .eq('user_id', userId).eq('student_id', studentId).order('created_at', { ascending: false })
  if (error) throw new Error('Test ledger unavailable')
  const rows: TestOrder[] = data ?? []
  const purchases = rows.filter(row => row.status === 'completed')
  return {
    tickets: purchases.reduce((sum, row) => sum + row.ticket_count, 0),
    sales: purchases.reduce((sum, row) => sum + row.amount_jpy, 0),
    purchases,
    pending: rows.filter(row => row.status === 'pending').map(row => row.session_id),
  }
}

export async function recordTestOrder(admin: Admin, session: TestCheckout, userId: string, studentId: string) {
  if (!isOwnedTestCheckout(session, userId, studentId)) throw new Error('Invalid test checkout')
  const { error } = await admin.rpc('record_owner_test_order', {
    p_session_id: session.id, p_user_id: userId, p_student_id: studentId,
    p_status: isPaidTestCheckout(session) ? 'completed' : session.status === 'expired' ? 'expired' : 'pending',
  })
  if (error) throw new Error('Test order could not be saved')
}
