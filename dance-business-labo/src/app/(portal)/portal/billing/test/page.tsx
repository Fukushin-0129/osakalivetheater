import { redirect } from 'next/navigation'
import { notFound } from 'next/navigation'
import { getPaymentTestOwner, paymentTestReady } from '@/lib/payment-test'
import TestPaymentPanel from '@/components/TestPaymentPanel'
import { readTestLedger, type TestLedger } from '@/lib/payment-test-ledger'

export default async function TestPaymentPage({ searchParams }: {
  searchParams: Promise<{ test_session?: string; canceled?: string }>
}) {
  const { eligible, user, student, admin } = await getPaymentTestOwner()
  if (!eligible || !user || !student || !admin) notFound()
  let ledger: TestLedger | null = null
  try { ledger = await readTestLedger(admin, user.id, student.id) } catch { /* Disable checkout until migration is available. */ }
  const params = await searchParams
  if (!params.test_session && !params.canceled) redirect("/portal/billing/enrollment-test")
  return <TestPaymentPanel ready={paymentTestReady() && ledger !== null} initialLedger={ledger} initialSessionId={typeof params.test_session === 'string' ? params.test_session : null} canceled={params.canceled === 'true'} />
}
