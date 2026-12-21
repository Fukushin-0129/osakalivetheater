import {randomUUID} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {getPaymentTestOwner,paymentTestReady,requestTestCheckout} from '@/lib/payment-test'
import {isPaidTestCheckout} from '@/lib/payment-test-policy'
import {ensureProlineTestPromotion} from '@/lib/proline-test-promotion'
import {PROLINE_TEST_CODE,PROLINE_TEST_EMAIL,validProlineTestCheckout,prolineTestParams} from '@/lib/proline-coupon-test-policy'
export const runtime='nodejs'
export const maxDuration=60
const json=(data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
async function context(){
 const a=await getPaymentTestOwner()
 if(!a.eligible||!a.user||!a.student||!a.admin)throw new Error('Forbidden')
 return {admin:a.admin,user:a.user,student:a.student}
}
type Context=Awaited<ReturnType<typeof context>>
async function read(c:Context){
 const {data,error}=await c.admin.from('proline_coupon_tests').select('*').eq('email',PROLINE_TEST_EMAIL).maybeSingle()
 if(error)throw new Error('Unavailable')
 return data
}
async function reconcile(c:Context){
 let row=await read(c)
 if(row?.status==='pending'&&row.session_id){
  const session=await requestTestCheckout('/'+encodeURIComponent(row.session_id))
  if(!validProlineTestCheckout(session,c.user.id,c.student.id,row.id))throw new Error('Invalid receipt')
  if(isPaidTestCheckout(session)){
   const {error}=await c.admin.from('proline_coupon_tests').update({status:'used',used_at:new Date().toISOString()}).eq('id',row.id).eq('session_id',session.id).eq('user_id',c.user.id).eq('student_id',c.student.id).eq('status','pending')
   if(error)throw new Error('Cannot save')
  }else if(session.status==='expired'){
   const {error}=await c.admin.from('proline_coupon_tests').update({status:'available',session_id:null,checkout_attempt:randomUUID(),user_id:null,student_id:null}).eq('id',row.id).eq('session_id',session.id).eq('status','pending')
   if(error)throw new Error('Cannot release')
  }
  row=await read(c)
 }
 return row
}
export async function GET(){
 let c:Context
 try{c=await context()}catch{return json({error:'福山さん限定のテストです。'},403)}
 try{
  const row=await reconcile(c)
  return json({ready:paymentTestReady(),coupon:row?{status:row.status,used_at:row.used_at,session_id:row.session_id,code:PROLINE_TEST_CODE,expires_at:row.expires_at}:null})
 }catch{return json({error:'記録を確認できません。購入済みの場合は再決済せず、再確認してください。'},503)}
}
export async function POST(req:NextRequest){
 let c:Context
 try{c=await context()}catch{return json({error:'福山さん限定のテストです。'},403)}
 try{
  const origin=new URL(process.env.NEXT_PUBLIC_APP_URL||'https://osakalivetheater.vercel.app').origin
  if(req.headers.get('origin')!==origin)return json({error:'操作元を確認できません。'},403)
  if(!paymentTestReady())return json({error:'テスト接続を確認できません。'},503)
  const row=await reconcile(c)
  if(!row)return json({error:'先に体験LINEからテストクーポンを受け取ってください。'},409)
  if(row.status==='used')return json({url:origin+'/portal/billing/line-coupon-test?result=success'})
  if(new Date(row.expires_at).getTime()<=Date.now()&&row.status==='available')return json({error:'クーポンの有効期限が過ぎています。'},409)
  let promotion={promotion_id:row.promotion_id,stripe_customer_id:row.stripe_customer_id}
  if(!row.session_id){
   promotion=await ensureProlineTestPromotion(row)
   const {error}=await c.admin.from('proline_coupon_tests').update(promotion).eq('id',row.id).eq('status','available')
   if(error)throw new Error('Cannot save promotion')
  }
  const session=row.session_id?await requestTestCheckout('/'+encodeURIComponent(row.session_id)):
   await requestTestCheckout('',prolineTestParams(origin,c.user.id,c.student.id,row.id,promotion.promotion_id,promotion.stripe_customer_id),'owner-proline-coupon:'+row.id+':'+row.checkout_attempt)
  if(!validProlineTestCheckout(session,c.user.id,c.student.id,row.id))throw new Error('Invalid checkout')
  if(!isPaidTestCheckout(session)&&(!session.url||new URL(session.url).origin!=='https://checkout.stripe.com'))throw new Error('Invalid URL')
  const {error}=await c.admin.from('proline_coupon_tests').update({status:'pending',session_id:session.id,user_id:c.user.id,student_id:c.student.id}).eq('id',row.id).eq('status','available')
  if(error)throw new Error('Cannot save')
  return json({url:isPaidTestCheckout(session)?origin+'/portal/billing/line-coupon-test?result=success':session.url})
 }catch{return json({error:'テスト決済を開けませんでした。再確認してから、同じボタンで試してください。'},502)}
}
