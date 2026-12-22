import {pilotPricing} from '@/lib/enrollment-pilot-policy'
import {NextRequest,NextResponse} from 'next/server'
import {readPilot,reconcilePilot,ensurePilotSession,PILOT_ORIGIN,livePilotReady} from '@/lib/enrollment-pilot'
import {pilotRegistration} from '@/lib/enrollment-pilot-registration'
import {createAdminClient} from '@/lib/supabase/admin'
export const runtime='nodejs';export const maxDuration=60
const json=(d:object,s=200)=>NextResponse.json(d,{status:s,headers:{'Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}})
export async function GET(_req:NextRequest,{params}:{params:Promise<{token:string}>}){
 try{
  const o=await readPilot((await params).token);if(!o)return json({error:'ご案内が見つかりません。'},404)
  const reg=await pilotRegistration(o,true)
  if(!reg.eligible)return json({state:'registration',registration:reg,ready:false})
  const r=await reconcilePilot(o)
  const {data:hook}=await createAdminClient().from('enrollment_pilot_webhook_config').select('endpoint_id').eq('id',1).maybeSingle()
  return json({state:r.state,pricing:pilotPricing(r),paid_at:r.paid_at,expires_at:r.expires_at,registration:reg,ready:livePilotReady()&&!!hook})
 }catch(e){return json({error:e instanceof Error?e.message:'確認できません。'},503)}
}
export async function POST(req:NextRequest,{params}:{params:Promise<{token:string}>}){
 if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403)
 try{
  const o=await readPilot((await params).token);if(!o)return json({error:'ご案内が見つかりません。'},404)
  const reg=await pilotRegistration(o,true)
  if(!reg.eligible)return json({error:'先にアカウント登録とメール確認を完了してください。'},403)
  const {data:hook}=await createAdminClient().from('enrollment_pilot_webhook_config').select('endpoint_id').eq('id',1).maybeSingle()
  if(!livePilotReady()||!hook)return json({error:'ただいまお支払いの準備中です。先生からのご案内をお待ちください。'},503)
  const {offer,url}=await ensurePilotSession(o);return json({state:offer.state,url})
 }catch(e){return json({error:e instanceof Error?e.message:'接続できません。'},503)}
}
