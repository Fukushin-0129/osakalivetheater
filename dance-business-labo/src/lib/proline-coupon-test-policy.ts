import type { EnrollmentCheckout } from './enrollment-test-policy'
import { ENROLLMENT_TEST_COUPON } from './enrollment-test-policy'
export const PROLINE_TEST_FORM='mXWIQJkHTj'
export const PROLINE_TEST_UID='alexub'
export const PROLINE_TEST_EMAIL='osakalivetheater@yahoo.co.jp'
export const PROLINE_TEST_KIND='owner_proline_coupon_test_v1'
export function validProlineCouponEvent(data: unknown) {
 const d=data as {event?:string;form_id?:string;uid?:string;form_data?:Record<string,unknown>}
 return d?.event==='form.send' && d.form_id===PROLINE_TEST_FORM && d.uid===PROLINE_TEST_UID &&
  typeof d.form_data?.['form5-1']==='string' && d.form_data['form5-1'].trim().toLowerCase()===PROLINE_TEST_EMAIL
}
export function validProlineTestCheckout(s:EnrollmentCheckout,userId:string,studentId:string,couponId:string) {
 return s.livemode===false && /^cs_test_[A-Za-z0-9]+$/.test(s.id) && s.mode==='payment' &&
  s.currency==='jpy' && s.amount_subtotal===5000 && s.amount_total===4000 &&
  s.total_details?.amount_discount===1000 && s.total_details?.amount_tax===0 && s.total_details?.amount_shipping===0 &&
  s.metadata?.kind===PROLINE_TEST_KIND && s.metadata.test_user_id===userId && s.metadata.test_student_id===studentId && s.metadata.test_coupon_id===couponId
}
export function prolineTestParams(origin:string,userId:string,studentId:string,couponId:string) {
 return new URLSearchParams({mode:'payment',locale:'ja','payment_method_types[0]':'card',
  'metadata[kind]':PROLINE_TEST_KIND,'metadata[test_user_id]':userId,'metadata[test_student_id]':studentId,'metadata[test_coupon_id]':couponId,
  'discounts[0][coupon]':ENROLLMENT_TEST_COUPON,
  'line_items[0][price_data][currency]':'jpy','line_items[0][price_data][unit_amount]':'5000',
  'line_items[0][price_data][product_data][name]':'4回レッスンチケット（LINEクーポンテスト・請求なし）','line_items[0][quantity]':'1',
  success_url:origin+'/portal/billing/line-coupon-test?result=success',cancel_url:origin+'/portal/billing/line-coupon-test?result=canceled'
 })
}
