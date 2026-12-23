import 'server-only'
import {randomBytes,randomUUID} from 'node:crypto'
import Stripe from 'stripe'
import {createAdminClient} from '@/lib/supabase/admin'
import {PILOT_STUDENT,PILOT_TICKET_TYPE,PILOT_KIND,pilotParticipant,pilotPricing,validPilotReceipt} from './enrollment-pilot-policy'
export const PILOT_ORIGIN='https://osakalivetheater.vercel.app'
const PRODUCT='dance_labo_four_lesson_live_v1',COUPON='dance_labo_line_1000_live_v1'
export function livePilotReady(){return /^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY||'')}
export function livePilotStripe(){if(!livePilotReady())throw new Error('Stripeの本番キーを確認してください。');return new Stripe(process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY!)}
// Dedicated pilot key: never enables other billing routes and never falls back to sandbox or legacy keys.
async function stripe(path:string,params?:URLSearchParams,key?:string,allow404=false):Promise<any>{
 if(!livePilotReady())throw new Error('Stripeの本番キーを確認してください。')
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:`Bearer ${process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY}`,'Stripe-Version':'2026-12-16.endive',...(params?{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':key!}:{})},body:params,cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(allow404&&r.status===404)return null
 if(!r.ok){const d=await r.json().catch(()=>null);throw new Error('Stripe本番接続を確認できません。'+(typeof d?.error?.code==='string'?d.error.code:''))}
 return r.json()
}
export async function readPilot(token?:string,studentId=PILOT_STUDENT){
 if(token&&!/^[0-9a-f]{64}$/.test(token))return null
 let q=createAdminClient().from('enrollment_pilot_offers').select('*')
 q=token?q.eq('access_token',token):q.eq('student_id',studentId)
 const {data,error}=await q.maybeSingle();if(error)throw new Error('入会案内を読み込めません。');return data&&pilotParticipant(data.student_id)?data:null
}
async function update(o:any,values:object){
 const {data,error}=await createAdminClient().from('enrollment_pilot_offers').update(values).eq('id',o.id).eq('checkout_attempt',o.checkout_attempt).eq('enrollment_fee_jpy',o.enrollment_fee_jpy??5000).eq('discount_jpy',o.discount_jpy??1000).neq('state','paid').select('id').maybeSingle();if(error||!data)throw new Error('決済の準備を保存できません。')
 Object.assign(o,values)
}
export async function ensurePilotWebhook(){
 const admin=createAdminClient();const {data,error}=await admin.from('enrollment_pilot_webhook_config').select('endpoint_id').eq('id',1).maybeSingle();if(error)throw new Error('通知設定を確認できません。')
 if(data){const e=await stripe('webhook_endpoints/'+data.endpoint_id);if(e.livemode!==true||e.status!=='enabled'||e.url!==PILOT_ORIGIN+'/api/webhooks/enrollment-pilot'||!e.enabled_events?.includes('checkout.session.completed'))throw new Error('決済通知の設定を確認してください。');return}
 const e=await stripe('webhook_endpoints',new URLSearchParams({url:PILOT_ORIGIN+'/api/webhooks/enrollment-pilot','enabled_events[0]':'checkout.session.completed',description:'Dance Labo 入会決済（指定会員のみ）',api_version:'2026-12-16.endive'}),'enrollment-pilot-webhook-v1')
 if(e.livemode!==true||!/^whsec_/.test(e.secret||''))throw new Error('本番通知を登録できません。')
 const {error:save}=await admin.from('enrollment_pilot_webhook_config').upsert({id:1,endpoint_id:e.id,signing_secret:e.secret});if(save)throw new Error('本番通知を保存できません。')
}
async function products(o:any){
 const participant=pilotParticipant(o.student_id);if(!participant)throw new Error('対象のアカウントではありません。')
 let product=await stripe('products/'+PRODUCT,undefined,undefined,true)
 if(!product)product=await stripe('products',new URLSearchParams({id:PRODUCT,name:'4回レッスンチケット'}),PRODUCT)
 if(product.id!==PRODUCT||product.livemode!==true||product.active!==true)throw new Error('本番商品を確認できません。')
 if((o.discount_jpy??1000)===1000){
 const couponPath='coupons/'+COUPON+'?expand[]=applies_to'
 let coupon=await stripe(couponPath,undefined,undefined,true)
 if(!coupon){
  await stripe('coupons',new URLSearchParams({id:COUPON,name:'体験LINE特典1,000円引き',currency:'jpy',amount_off:'1000',duration:'once','applies_to[products][0]':PRODUCT}),COUPON)
  coupon=await stripe(couponPath)
 }
 if(coupon.livemode!==true||coupon.valid!==true||coupon.amount_off!==1000||coupon.currency!=='jpy'||coupon.percent_off!==null||coupon.applies_to?.products?.length!==1||coupon.applies_to.products[0]!==PRODUCT)throw new Error('本番クーポンを確認できません。')
 }
 if(!o.customer_id){
  // This customer is bound to the configured student, even before portal signup.
  const {data:s,error}=await createAdminClient().from('students').select('id,name,email').eq('id',o.student_id).single()
  if(error||!s||!s.name||!s.email)throw new Error('対象の台帳を確認してください。')
  const c=await stripe('customers',new URLSearchParams({name:s.name,email:s.email,'metadata[student_id]':s.id,'metadata[enrollment_offer]':o.id}),'enrollment-customer:'+o.id)
  if(c.livemode!==true||c.metadata?.student_id!==o.student_id)throw new Error('本番の紐付けを確認できません。')
  await update(o,{customer_id:c.id})
 }
 if((o.discount_jpy??1000)===1000&&!o.promotion_id){
  const list=await stripe('promotion_codes?'+new URLSearchParams({code:participant.code,customer:o.customer_id,limit:'10'}))
  const promo=list.data?.[0]||await stripe('promotion_codes',new URLSearchParams({'promotion[type]':'coupon','promotion[coupon]':COUPON,code:participant.code,customer:o.customer_id,max_redemptions:'1',expires_at:String(Math.floor(new Date(o.expires_at).getTime()/1000))}),'enrollment-promo:'+o.id)
  if(promo.livemode!==true||promo.active!==true||promo.customer!==o.customer_id||promo.max_redemptions!==1||promo.times_redeemed!==0||promo.promotion?.coupon!==COUPON||promo.code!==participant.code)throw new Error('割引の利用条件を確認できません。')
  await update(o,{promotion_id:promo.id})
 }
}
export async function reconcilePilot(o:any){
 if(o.state==='paid'||!o.session_id)return o
 const s=await stripe('checkout/sessions/'+o.session_id+'?expand[]=payment_intent.latest_charge')
 if(!validPilotReceipt(s,o))throw new Error('決済内容が一致しません。再決済せず先生にお知らせください。')
 if(s.status==='complete'&&s.payment_status==='paid'){
  const created=s.payment_intent?.latest_charge?.created
  const paidAt=typeof created==='number'?new Date(created*1000).toISOString():new Date().toISOString()
  const {error}=await createAdminClient().rpc('fulfill_enrollment_pilot',{p_offer_id:o.id,p_session_id:s.id,p_paid_at:paidAt})
  if(error)throw new Error('お支払いは確認できました。チケット反映を確認中です。再決済しないでください。')
  return (await readPilot(o.access_token))!
 }
 return o
}
export async function ensurePilotSession(o:any){
 o=await reconcilePilot(o)
 if(o.state==='paid')return {offer:o,url:null}
 if(new Date(o.expires_at).getTime()<=Date.now())throw new Error('ご案内の期限が過ぎています。先生へご連絡ください。')
 if(o.session_id){
  const s=await stripe('checkout/sessions/'+o.session_id)
  if(!validPilotReceipt(s,o))throw new Error('決済内容を確認できません。')
  if(s.status==='open')return {offer:o,url:s.url}
  if(s.status!=='expired')throw new Error('決済結果を確認中です。しばらくして再確認してください。')
  const {data,error}=await createAdminClient().from('enrollment_pilot_offers').update({session_id:null,state:'ready',checkout_attempt:randomUUID()}).eq('id',o.id).eq('session_id',s.id).neq('state','paid').select('*').maybeSingle()
  if(error||!data)throw new Error('決済準備を再確認してください。');o=data
 }
 await products(o)
 const price=pilotPricing(o)
 const url=PILOT_ORIGIN+'/enroll/'+o.access_token
 const b=new URLSearchParams({mode:'payment',locale:'ja',customer:o.customer_id,'allowed_payment_method_types[0]':'card','metadata[kind]':PILOT_KIND,'metadata[offer_id]':o.id,'metadata[student_id]':o.student_id,'metadata[enrollment_fee_jpy]':String(price.fee),'metadata[enrollment_fee_discount_jpy]':String(price.feeDiscount),'payment_intent_data[metadata][kind]':PILOT_KIND,'payment_intent_data[metadata][offer_id]':o.id,success_url:url+'?result=success',cancel_url:url+'?result=canceled'})
 if(price.lineDiscount===1000)b.set('discounts[0][promotion_code]',o.promotion_id)
 for(const i of [0,1]){b.set(`line_items[${i}][price_data][currency]`,'jpy');b.set(`line_items[${i}][price_data][unit_amount]`,'5000');b.set(`line_items[${i}][quantity]`,'1')}
 b.set('line_items[0][price_data][unit_amount]',String(price.fee));b.set('line_items[0][price_data][product_data][name]',price.fee===0?'入会金（5,000円無料特典適用）':'入会金');b.set('line_items[1][price_data][product]',PRODUCT)
 const s=await stripe('checkout/sessions',b,'enrollment-checkout:'+o.id+':'+o.checkout_attempt)
 if(!validPilotReceipt(s,o)||!s.url||new URL(s.url).origin!=='https://checkout.stripe.com')throw new Error('設定された金額の決済を準備できません。')
 await update(o,{session_id:s.id,state:'pending'})
 return {offer:o,url:s.url}
}
export async function preparePilot(studentId=PILOT_STUDENT,settings?:{fee:number;discount:number}){
 if(!pilotParticipant(studentId))throw new Error('対象の生徒を確認してください。')
 const admin=createAdminClient()
 const {data:student,error:studentError}=await admin.from('students').select('id,name,email').eq('id',studentId).single()
 if(studentError||!student?.name||!student.email?.trim())throw new Error('先に生徒台帳にお名前とメールアドレスを登録してください。')
 const pricing=settings?pilotPricing({enrollment_fee_jpy:settings.fee,discount_jpy:settings.discount}):pilotPricing({})
 const {error}=await admin.from('enrollment_pilot_offers').upsert({student_id:studentId,ticket_type_id:PILOT_TICKET_TYPE,access_token:randomBytes(32).toString('hex'),enrollment_fee_jpy:pricing.fee,discount_jpy:pricing.lineDiscount,amount_jpy:pricing.total},{onConflict:'student_id',ignoreDuplicates:true})
 if(error)throw new Error('専用の案内を保存できません。')
 let offer=await readPilot(undefined,studentId)
 if(settings)offer=await configurePilotTerms(offer,settings.fee,settings.discount)
 if(!livePilotReady())throw new Error('Stripeの本番キーを確認してください。')
 await ensurePilotWebhook()
 return ensurePilotSession(offer)
}

// Retire the previous Stripe session before publishing changed terms. Paid offers are immutable.
export async function configurePilotTerms(o:any,fee:number,discount:number){
 pilotPricing({enrollment_fee_jpy:fee,discount_jpy:discount})
 if(!o||!pilotParticipant(o.student_id))throw new Error('対象の生徒を確認してください。')
 o=await reconcilePilot(o)
 if(o.state==='paid')throw new Error('決済済みの条件は変更できません。')
 if((o.enrollment_fee_jpy??5000)===fee&&(o.discount_jpy??1000)===discount)return o
 if(o.session_id){
  const old=await stripe('checkout/sessions/'+o.session_id)
  if(!validPilotReceipt(old,o))throw new Error('現在の決済を確認してください。')
  if(old.status==='open'){
   const expired=await stripe('checkout/sessions/'+o.session_id+'/expire',new URLSearchParams(),'enrollment-expire:'+o.session_id)
   if(expired.status!=='expired')throw new Error('決済を停止できません。条件は変更していません。')
  }else if(old.status!=='expired')throw new Error('決済結果の確認中です。条件は変更していません。')
 }
 const {error}=await createAdminClient().rpc('configure_enrollment_terms',{p_offer_id:o.id,p_fee:fee,p_discount:discount,p_expected_attempt:o.checkout_attempt,p_expected_session:o.session_id})
 if(error)throw new Error('別の操作で条件が変わりました。再確認してください。')
 return (await readPilot(o.access_token))!
}

export async function configurePilotFee(o:any,fee:number){return configurePilotTerms(o,fee,o.discount_jpy??1000)}
