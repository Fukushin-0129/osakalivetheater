import {PILOT_STUDENT,OWNER_PILOT_STUDENT,pilotParticipant,pilotPricing} from '@/lib/enrollment-pilot-policy'
import {NextRequest,NextResponse} from 'next/server'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import {preparePilot,readPilot,reconcilePilot,PILOT_ORIGIN,livePilotReady,configurePilotTerms} from '@/lib/enrollment-pilot'
export const runtime='nodejs';export const maxDuration=60
const json=(d:object,s=200)=>NextResponse.json(d,{status:s,headers:{'Cache-Control':'private,no-store'}})
async function staff(){return requireStaff(await createClient())}
function info(o:any){return {ready:livePilotReady(),offer:o?{state:o.state,url:PILOT_ORIGIN+'/enroll/'+o.access_token,paid_at:o.paid_at,ticket_id:o.ticket_id,registered:!!o.registered_user_id,pricing:pilotPricing(o)}:null}}
function target(req:NextRequest){
 const id=req.nextUrl.searchParams.get('student_id')??(req.nextUrl.searchParams.get('participant')==='owner'?OWNER_PILOT_STUDENT:PILOT_STUDENT)
 if(!pilotParticipant(id))throw new Error('生徒を確認してください。')
 return id
}
export async function GET(req:NextRequest){const denied=await staff();if(denied)return denied;try{const o=await readPilot(undefined,target(req));return json(info(o?await reconcilePilot(o):null))}catch(e){return json({error:e instanceof Error?e.message:'確認できません。'},503)}}
export async function POST(req:NextRequest){
 const denied=await staff();if(denied)return denied
 if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403)
 try{
  let settings:{fee:number;discount:number}|undefined
  if(req.nextUrl.searchParams.has('student_id')){
   const b=await req.json()
   if(![0,5000].includes(b.enrollment_fee_jpy)||![0,1000].includes(b.discount_jpy))return json({error:'入会金とクーポンを選択してください。'},400)
   settings={fee:b.enrollment_fee_jpy,discount:b.discount_jpy}
  }
  const {offer,url}=await preparePilot(target(req),settings);return json({...info(offer),preview_url:url})
 }catch(e){return json({error:e instanceof Error?e.message:'準備できません。'},409)}
}
export async function PATCH(req:NextRequest){
 const denied=await staff();if(denied)return denied
 if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403)
 try{
  const o=await readPilot(undefined,target(req));if(!o)return json({error:'専用案内が見つかりません。'},404)
  const b=await req.json();const discount=b.discount_jpy??o.discount_jpy
  if(![0,5000].includes(b.enrollment_fee_jpy)||![0,1000].includes(discount))return json({error:'入会金とクーポンを確認してください。'},400)
  return json(info(await configurePilotTerms(o,b.enrollment_fee_jpy,discount)))
 }catch(e){return json({error:e instanceof Error?e.message:'変更できません。'},409)}
}
