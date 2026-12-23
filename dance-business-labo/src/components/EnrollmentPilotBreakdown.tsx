import {pilotPricing} from '@/lib/enrollment-pilot-policy'
export default function EnrollmentPilotBreakdown({fee,discount=1000}:{fee:number;discount?:number}){
 const p=pilotPricing({enrollment_fee_jpy:fee,discount_jpy:discount})
 const money=(n:number)=>n.toLocaleString('ja-JP')+'円'
 return <dl className="space-y-3" aria-label="お支払いの内訳">
  <div className="flex justify-between"><dt>入会金</dt><dd>5,000円</dd></div>
  {p.feeDiscount>0&&<div className="flex justify-between text-green-700"><dt>入会金無料特典</dt><dd>−5,000円</dd></div>}
  <div className="flex justify-between border-b pb-3 text-sm"><dt>入会金のお支払い</dt><dd>{money(p.fee)}</dd></div>
  <div className="flex justify-between"><dt>4回レッスンチケット</dt><dd>5,000円</dd></div>
  <div className="flex justify-between text-green-700"><dt>LINEクーポン</dt><dd>{p.lineDiscount?'−1,000円':'適用なし'}</dd></div>
  <div className="flex justify-between text-sm"><dt>チケットのお支払い</dt><dd>{money(p.ticket-p.lineDiscount)}</dd></div>
  <div className="flex justify-between border-t pt-4 text-2xl font-bold"><dt>合計</dt><dd>{money(p.total)}</dd></div>
 </dl>
}
