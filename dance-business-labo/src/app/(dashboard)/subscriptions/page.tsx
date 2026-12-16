import SubscriptionsContent from '@/components/subscriptions/SubscriptionsContent'

export default async function SubscriptionsPage({ searchParams }: {
  searchParams: Promise<{ payment_id?: string | string[] }>
}) {
  const params = await searchParams
  const paymentId = typeof params.payment_id === 'string' ? params.payment_id : undefined
  return <SubscriptionsContent key={paymentId ?? 'all'} initialPaymentId={paymentId} />
}
