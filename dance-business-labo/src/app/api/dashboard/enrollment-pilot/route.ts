import {PILOT_STUDENT,OWNER_PILOT_STUDENT,pilotPricing} from '@/lib/enrollment-pilot-policy'
import {NextRequest,NextResponse} from 'next/server'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import {preparePilot,readPilot,reconcilePilot,PILOT_ORIGIN,livePilotReady,configurePilotFee} from '@/lib/enrollment-pilot'
export const runtime='nodejs';export const maxDuration=60
const json=(d:object,s=200)=>NextResponse.json(d,{status:s,headers:{'Cache-Control':'private,no-store'}})
async function staff(){return requireStaff(await createClient())}
function info(o:any){return {ready:livePilotReady(),offer:o?{state:o.state,url:PILOT_ORIGIN+'/enroll/'+o.access_token,paid_at:o.paid_at,ticket_id:o.ticket_id,registered:!!o.registered_user_id,pricing:pilotPricing(o)}:null}}
const target=(req:NextRequest)=>req.nextUrl.searchParams.get('participant')==='owner'?OWNER_PILOT_STUDENT:PILOT_STUDENT
export async function GET(req:NextRequest){const denied=await staff();if(denied)return denied;try{const o=await readPilot(undefined,target(req));return json(info(o?await reconcilePilot(o):null))}catch(e){return json({error:e instanceof Error?e.message:'確認できません。'},503)}}
export async function POST(req:NextRequest){const denied=await staff();if(denied)return denied;if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403);try{const {offer,url}=await preparePilot(target(req));return json({...info(offer),preview_url:url})}catch(e){return json({error:e instanceof Error?e.message:'準備できません。'},503)}}


export async function PATCH(req:NextRequest){
 const denied=await staff();if(denied)return denied
 if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403)
 if(target(req)!==OWNER_PILOT_STUDENT)return json({error:'現在は福山さんのみ変更できます。'},403)
 let body;try{body=await req.json()}catch{return json({error:'設定を確認してください。'},400)}
 if(body.enrollment_fee_jpy!==0&&body.enrollment_fee_jpy!==5000)return json({error:'入会金は5,000円または無料です。'},400)
 try{const o=await readPilot(undefined,OWNER_PILOT_STUDENT);if(!o)return json({error:'専用案内が見つかりません。'},404);return json(info(await configurePilotFee(o,body.enrollment_fee_jpy)))}catch(e){return json({error:e instanceof Error?e.message:'変更できません。'},409)}
}
