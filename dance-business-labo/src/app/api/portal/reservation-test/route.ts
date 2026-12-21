import { NextRequest, NextResponse } from 'next/server'
import { getPaymentTestOwner, paymentTestReady, requestTestCheckout } from '@/lib/payment-test'
import { isPaidTestCheckout } from '@/lib/payment-test-policy'
import { isReservationTestCheckout, reservationTestParams } from '@/lib/reservation-test-policy'
export const runtime = 'nodejs'
export const maxDuration = 60
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const json = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
export async function GET(req: NextRequest) {
 try {
  const {user,student,admin,eligible} = await getPaymentTestOwner()
  if(!eligible || !user || !student || !admin) return json({error:'福山さん限定のテストです。'},403)
  const id=req.nextUrl.searchParams.get('attempt') ?? ''
  if(!uuid.test(id)) return json({error:'テストを選び直してください。'},400)
  const {data:row,error}=await admin.from('lesson_reservation_tests').select('*').eq('id',id).eq('user_id',user.id).eq('student_id',student.id).maybeSingle()
  if(error || !row) return json({error:'テスト記録を確認できませんでした。'},404)
  if(row.status!=='completed' && row.session_id) {
   const session=await requestTestCheckout('/'+encodeURIComponent(row.session_id))
   if(!isReservationTestCheckout(session,user.id,student.id,id)) throw new Error('Invalid receipt')
   if(isPaidTestCheckout(session)) {
    const {error:updateError}=await admin.from('lesson_reservation_tests').update({status:'completed',confirmed_at:new Date().toISOString()}).eq('id',id).eq('session_id',session.id).eq('user_id',user.id).eq('student_id',student.id).neq('status','completed')
    if(updateError) throw new Error('Cannot confirm')
   } else if(session.status==='expired') return json({error:'決済の受付期限が切れました。「最初から試す」でやり直してください。'},409)
  }
  const {data:record,error:readError}=await admin.from('lesson_reservation_tests').select('id,lesson_id,lesson_title,scheduled_at,location,status,session_id,confirmed_at').eq('id',id).eq('user_id',user.id).eq('student_id',student.id).single()
  if(readError) throw new Error('Cannot read')
  return json({record})
 } catch {return json({error:'記録を確認できません。再決済せず「決済結果を再確認」を押してください。'},502)}
}
export async function POST(req: NextRequest) {
 try {
  const {user,student,admin,eligible}=await getPaymentTestOwner()
  if(!eligible || !user || !student || !admin) return json({error:'福山さん限定のテストです。'},403)
  const origin=new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://osakalivetheater.vercel.app').origin
  if(req.headers.get('origin')!==origin) return json({error:'操作元を確認できません。'},403)
  if(!paymentTestReady()) return json({error:'テスト接続を確認できません。'},503)
  const body=await req.json().catch(()=>null)
  if(!uuid.test(body?.attemptId ?? '') || !uuid.test(body?.lessonId ?? '')) return json({error:'レッスンを選び直してください。'},400)
  const {data:lesson,error:lessonError}=await admin.from('lessons').select('id,title,scheduled_at,location').eq('id',body.lessonId).gte('scheduled_at',new Date().toISOString()).maybeSingle()
  if(lessonError || !lesson) return json({error:'このレッスンは受付期間外です。選び直してください。'},400)
  const {error:insertError}=await admin.from('lesson_reservation_tests').upsert({
    id:body.attemptId,user_id:user.id,student_id:student.id,lesson_id:lesson.id,
    lesson_title:lesson.title,scheduled_at:lesson.scheduled_at,location:lesson.location
  },{onConflict:'id',ignoreDuplicates:true})
  if(insertError) throw new Error('Cannot prepare')
  const {data:row,error:readError}=await admin.from('lesson_reservation_tests').select('*').eq('id',body.attemptId).eq('user_id',user.id).eq('student_id',student.id).eq('lesson_id',lesson.id).single()
  if(readError || !row) throw new Error('Mismatched attempt')
  if(row.status==='completed') return json({url:origin+'/portal/reserve/test?attempt='+row.id})
  const session=row.session_id ? await requestTestCheckout('/'+encodeURIComponent(row.session_id)) :
   await requestTestCheckout('',reservationTestParams(origin,user.id,student.id,row.id),'owner-reservation-test:'+user.id+':'+row.id)
  if(!isReservationTestCheckout(session,user.id,student.id,row.id)) throw new Error('Invalid checkout')
  if(!isPaidTestCheckout(session) && (!session.url || new URL(session.url).origin!=='https://checkout.stripe.com')) return json({error:'決済の受付期限が切れました。「最初から試す」でやり直してください。'},409)
  const {error:updateError}=await admin.from('lesson_reservation_tests').update({session_id:session.id,status:'pending'}).eq('id',row.id).eq('user_id',user.id).eq('student_id',student.id).eq('status','selected')
  if(updateError) throw new Error('Cannot save checkout')
  return json({url:isPaidTestCheckout(session)?origin+'/portal/reserve/test?attempt='+row.id:session.url})
 } catch {return json({error:'決済画面を開けませんでした。同じボタンで再試行してください。'},502)}
}
