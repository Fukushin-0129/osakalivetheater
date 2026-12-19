import { notFound } from 'next/navigation'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { isEnrollmentTestCheckout } from '@/lib/enrollment-test-policy'
import { isPaidTestCheckout } from '@/lib/payment-test-policy'
import EnrollmentTestPanel from '@/components/EnrollmentTestPanel'

export default async function EnrollmentTestPage({ searchParams }: {
  searchParams: Promise<{ session_id?: string; canceled?: string }>
}) {
  const { eligible, user, student } = await getPaymentTestOwner()
  if (!eligible || !user || !student) notFound()
  const params = await searchParams
  let result = params.canceled === 'true' ? 'テスト決済を中止しました。' : ''
  if (params.session_id) {
    result = 'テスト決済の結果を確認できませんでした。'
    if (/^cs_test_[A-Za-z0-9]{1,247}$/.test(params.session_id)) {
      try {
        const session = await requestTestCheckout('/' + encodeURIComponent(params.session_id))
        if (isEnrollmentTestCheckout(session, user.id, student.id)) {
          result = isPaidTestCheckout(session)
            ? '9,000円のテスト決済を確認しました。実際の請求・チケット発行・売上登録はありません。'
            : 'テスト決済は完了していません。'
        }
      } catch { /* Show no success without verifying the Stripe test session. */ }
    }
  }
  return <EnrollmentTestPanel ready={paymentTestReady()} result={result} />
}
