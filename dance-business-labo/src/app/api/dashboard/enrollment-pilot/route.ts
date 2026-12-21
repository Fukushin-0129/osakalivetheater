import {PILOT_STUDENT,OWNER_PILOT_STUDENT} from '@/lib/enrollment-pilot-policy'
import {NextRequest,NextResponse} from 'next/server'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import {preparePilot,readPilot,reconcilePilot,PILOT_ORIGIN,livePilotReady} from '@/lib/enrollment-pilot'
export const runtime='nodejs';export const maxDuration=60
const json=(d:object,s=200)=>NextResponse.json(d,{status:s,headers:{'Cache-Control':'private,no-store'}})
async function staff(){return requireStaff(await createClient())}
function info(o:any){return {ready:livePilotReady(),offer:o?{state:o.state,url:PILOT_ORIGIN+'/enroll/'+o.access_token,paid_at:o.paid_at,ticket_id:o.ticket_id,registered:!!o.registered_user_id}:null}}
const target=(req:NextRequest)=>req.nextUrl.searchParams.get('participant')==='owner'?OWNER_PILOT_STUDENT:PILOT_STUDENT
export async function GET(req:NextRequest){const denied=await staff();if(denied)return denied;try{const o=await readPilot(undefined,target(req));return json(info(o?await reconcilePilot(o):null))}catch(e){return json({error:e instanceof Error?e.message:'確認できません。'},503)}}
export async function POST(req:NextRequest){const denied=await staff();if(denied)return denied;if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403);try{const {offer,url}=await preparePilot(target(req));return json({...info(offer),preview_url:url})}catch(e){return json({error:e instanceof Error?e.message:'準備できません。'},503)}}

