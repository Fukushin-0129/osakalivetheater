export const PILOT_STUDENT='89f081ff-3814-4129-9610-920051b3b8e4'
export const PILOT_TICKET_TYPE='875ca61a-0784-403b-aa86-e31dfa35f968'
export const PILOT_KIND='enrollment_line_pilot_v1'
export const PILOT_CODE='LINE-OHNO-1000'
export const OWNER_PILOT_STUDENT='cae99e68-9094-4c1c-ab1c-b3fc9730c7f8'
export function pilotParticipant(id:string){
 if(id===PILOT_STUDENT)return {id,name:'大埜治代',code:PILOT_CODE,owner:false}
 if(id===OWNER_PILOT_STUDENT)return {id,name:'福山隆志',code:'LINE-FUKUYAMA-LIVE-1000',owner:true}
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return {id,name:'生徒',code:'LINE-'+id.replaceAll('-','').toUpperCase(),owner:false}
 return null
}
export type PilotReceipt={id:string;livemode:boolean;mode?:string|null;currency?:string|null;amount_subtotal?:number|null;amount_total?:number|null;total_details?:{amount_discount:number;amount_tax:number;amount_shipping:number}|null;metadata?:Record<string,string>|null;customer?:string|object|null;status?:string|null;payment_status?:string;url?:string|null}
export function pilotPricing(o:{enrollment_fee_jpy?:number;discount_jpy?:number}){
 const fee=o.enrollment_fee_jpy??5000
 if(fee!==0&&fee!==5000)throw new Error('入会金の設定を確認してください。')
 const discount=o.discount_jpy??1000
 if(discount!==0&&discount!==1000)throw new Error('LINEクーポンの設定を確認してください。')
 return {fee,feeDiscount:5000-fee,ticket:5000,lineDiscount:discount,subtotal:fee+5000,total:fee+5000-discount}
}
export function validPilotReceipt(s:PilotReceipt,o:{id:string;student_id:string;customer_id:string|null;enrollment_fee_jpy?:number;discount_jpy?:number}){
 let price;try{price=pilotPricing(o as {enrollment_fee_jpy?:number;discount_jpy?:number})}catch{return false}
 return !!pilotParticipant(o.student_id)&&s.livemode===true&&/^cs_live_[A-Za-z0-9]+$/.test(s.id)&&s.mode==='payment'&&s.currency==='jpy'&&s.amount_subtotal===price.subtotal&&s.amount_total===price.total&&s.total_details?.amount_discount===price.lineDiscount&&s.total_details.amount_tax===0&&s.total_details.amount_shipping===0&&s.metadata?.kind===PILOT_KIND&&s.metadata.offer_id===o.id&&s.metadata.student_id===o.student_id&&(price.fee===5000?s.metadata.enrollment_fee_jpy===undefined||s.metadata.enrollment_fee_jpy==='5000':s.metadata.enrollment_fee_jpy==='0')&&typeof o.customer_id==='string'&&s.customer===o.customer_id
}

