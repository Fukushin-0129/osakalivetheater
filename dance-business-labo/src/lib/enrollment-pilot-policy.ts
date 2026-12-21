export const PILOT_STUDENT='89f081ff-3814-4129-9610-920051b3b8e4'
export const PILOT_TICKET_TYPE='875ca61a-0784-403b-aa86-e31dfa35f968'
export const PILOT_KIND='enrollment_line_pilot_v1'
export const PILOT_CODE='LINE-OHNO-1000'
export const OWNER_PILOT_STUDENT='cae99e68-9094-4c1c-ab1c-b3fc9730c7f8'
export function pilotParticipant(id:string){
 if(id===PILOT_STUDENT)return {id,name:'大埜治代',code:PILOT_CODE,owner:false}
 if(id===OWNER_PILOT_STUDENT)return {id,name:'福山隆志',code:'LINE-FUKUYAMA-LIVE-1000',owner:true}
 return null
}
export type PilotReceipt={id:string;livemode:boolean;mode?:string|null;currency?:string|null;amount_subtotal?:number|null;amount_total?:number|null;total_details?:{amount_discount:number;amount_tax:number;amount_shipping:number}|null;metadata?:Record<string,string>|null;customer?:string|object|null;status?:string|null;payment_status?:string;url?:string|null}
export function validPilotReceipt(s:PilotReceipt,o:{id:string;student_id:string;customer_id:string|null}){
 return !!pilotParticipant(o.student_id)&&s.livemode===true&&/^cs_live_[A-Za-z0-9]+$/.test(s.id)&&s.mode==='payment'&&s.currency==='jpy'&&s.amount_subtotal===10000&&s.amount_total===9000&&s.total_details?.amount_discount===1000&&s.total_details.amount_tax===0&&s.total_details.amount_shipping===0&&s.metadata?.kind===PILOT_KIND&&s.metadata.offer_id===o.id&&s.metadata.student_id===o.student_id&&typeof o.customer_id==='string'&&s.customer===o.customer_id
}

