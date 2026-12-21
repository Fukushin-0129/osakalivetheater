import { notFound } from 'next/navigation'
import { getPaymentTestOwner, paymentTestReady } from '@/lib/payment-test'
import ReservationTestPanel from '@/components/ReservationTestPanel'
export default async function Page({searchParams}:{searchParams:Promise<{attempt?:string;canceled?:string}>}) {
 const {eligible,admin,user,student}=await getPaymentTestOwner()
 if(!eligible || !admin || !user || !student) notFound()
 const params=await searchParams
 const [lessons,history]=await Promise.all([
  admin.from('lessons').select('id,title,scheduled_at,location').gte('scheduled_at',new Date().toISOString()).order('scheduled_at').limit(20),
  admin.from('lesson_reservation_tests').select('id,lesson_id,lesson_title,scheduled_at,location,status,session_id,confirmed_at').eq('user_id',user.id).eq('student_id',student.id).eq('status','completed').order('created_at',{ascending:false}).limit(10)
 ])
 return <ReservationTestPanel lessons={lessons.data ?? []} history={history.data ?? []} ready={paymentTestReady()&&!lessons.error&&!history.error} attemptId={params.attempt ?? ''} canceled={params.canceled==='true'}/>
}
