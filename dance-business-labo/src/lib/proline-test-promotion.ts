import 'server-only'
import {paymentTestReady} from './payment-test'
import {ensureEnrollmentTestCoupon} from './enrollment-test-coupon'
import {ENROLLMENT_TEST_COUPON} from './enrollment-test-policy'
import {PROLINE_TEST_CODE,PROLINE_TEST_UID} from './proline-coupon-test-policy'
type Promotion={id:string;livemode:boolean;active:boolean;code:string;customer:string;max_redemptions:number;times_redeemed:number;expires_at:number;promotion:{type:string;coupon:string}}
async function stripe(path:string,params?:URLSearchParams,key?:string){
 if(!paymentTestReady())throw new Error('Sandbox unavailable')
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:`Bearer ${process.env.STRIPE_TEST_SECRET_KEY}`,'Stripe-Version':'2026-12-16.endive',...(params?{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':key!}:{})},body:params,cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw new Error('Sandbox unavailable')
 return r.json()
}
export function validProlinePromotion(p:Promotion,customer:string,expires:number){
 return /^promo_[A-Za-z0-9]+$/.test(p.id)&&p.livemode===false&&p.active===true&&p.code===PROLINE_TEST_CODE&&p.customer===customer&&p.max_redemptions===1&&p.times_redeemed===0&&p.expires_at===expires&&p.promotion?.type==='coupon'&&p.promotion.coupon===ENROLLMENT_TEST_COUPON
}
export async function ensureProlineTestPromotion(row:{id:string;expires_at:string;stripe_customer_id:string|null;promotion_id:string|null}){
 const expires=Math.floor(new Date(row.expires_at).getTime()/1000)
 if(!Number.isFinite(expires)||expires<=Date.now()/1000)throw new Error('Expired')
 await ensureEnrollmentTestCoupon()
 let customer=row.stripe_customer_id
 if(!customer){
  const c=await stripe('customers',new URLSearchParams({name:'福山隆志 LINEクーポンテスト','metadata[proline_test_uid]':PROLINE_TEST_UID,'metadata[test_coupon_id]':row.id}),'proline-customer:'+row.id)
  if(c.livemode!==false||!/^cus_[A-Za-z0-9]+$/.test(c.id)||c.metadata?.test_coupon_id!==row.id)throw new Error('Invalid sandbox customer')
  customer=c.id as string
 }
 let promo:Promotion
 if(row.promotion_id)promo=await stripe('promotion_codes/'+encodeURIComponent(row.promotion_id))
 else{
  const list=await stripe('promotion_codes?'+new URLSearchParams({code:PROLINE_TEST_CODE,customer,limit:'10'}))
  if(list.data?.length)promo=list.data[0]
  else promo=await stripe('promotion_codes',new URLSearchParams({'promotion[type]':'coupon','promotion[coupon]':ENROLLMENT_TEST_COUPON,code:PROLINE_TEST_CODE,customer,max_redemptions:'1',expires_at:String(expires),'metadata[test_coupon_id]':row.id}),'proline-promo:'+row.id)
 }
 if(!validProlinePromotion(promo,customer,expires))throw new Error('Invalid sandbox promotion')
 return {promotion_id:promo.id,stripe_customer_id:customer}
}
