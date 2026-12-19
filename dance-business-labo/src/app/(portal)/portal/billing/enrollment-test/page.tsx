import { notFound } from 'next/navigation'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { readEnrollmentLedger, recordEnrollmentOrder } from '@/lib/enrollment-test-ledger'
import EnrollmentTestPanel from '@/components/EnrollmentTestPanel'
export default async function Page({searchParams}:{searchParams:Promise<{session_id?:string;canceled?:string}>}) {
 const {eligible,user,student,admin}=await getPaymentTestOwner()
 if(!eligible||!user||!student||!admin) notFound()
 const params=await searchParams
 let ledger=null, result=params.canceled==='true'?'決済を中止しました。':''
 try {
  ledger=await readEnrollmentLedger(admin,user.id,student.id)
  const recorded=ledger.purchases.some(p=>p.session_id===params.session_id)
  const ids=[...new Set([...(params.session_id&&!recorded?[params.session_id]:[]),...ledger.pending.slice(0,10)])]
  await Promise.all(ids.map(async id=>{
   if(!/^cs_test_[A-Za-z0-9]{1,247}$/.test(id)) throw new Error('Invalid session')
   const session=await requestTestCheckout('/'+encodeURIComponent(id))
   await recordEnrollmentOrder(admin,session,user.id,student.id)
  }))
  ledger=await readEnrollmentLedger(admin,user.id,student.id)
  if(params.session_id) result=ledger.purchases.some(p=>p.session_id===params.session_id)?'テスト決済を記録しました。4回チケットと内訳を反映済みです。':'決済はまだ完了していません。再決済せず「記録を再確認」を押してください。'
 } catch {result='記録を確認できませんでした。再決済せず「記録を再確認」を押してください。'}
 return <EnrollmentTestPanel ready={paymentTestReady()&&ledger!==null} result={result} ledger={ledger}/>
}
