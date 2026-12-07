import { notFound } from 'next/navigation'
import { getPaymentTestOwner, paymentTestReady } from '@/lib/payment-test'
import TestPaymentPanel from '@/components/TestPaymentPanel'

export default async function TestPaymentPage({ searchParams }: {
  searchParams: Promise<{ test_session?: string; canceled?: string }>
}) {
  const { eligible } = await getPaymentTestOwner()
  if (!eligible) notFound()
  const params = await searchParams
  return <TestPaymentPanel ready={paymentTestReady()} initialSessionId={typeof params.test_session === 'string' ? params.test_session : null} canceled={params.canceled === 'true'} />
}
