import {NextRequest,NextResponse} from 'next/server'
import {readPilot,reconcilePilot,ensurePilotSession,PILOT_ORIGIN} from '@/lib/enrollment-pilot'
export const runtime='nodejs';export const maxDuration=60
const json=(d:object,s=200)=>NextResponse.json(d,{status:s,headers:{'Cache-Control':'private,no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}})
export async function GET(_req:NextRequest,{params}:{params:Promise<{token:string}>}){try{const o=await readPilot((await params).token);if(!o)return json({error:'ご案内が見つかりません。'},404);const r=await reconcilePilot(o);return json({state:r.state,paid_at:r.paid_at,expires_at:r.expires_at})}catch(e){return json({error:e instanceof Error?e.message:'確認できません。'},503)}}
export async function POST(req:NextRequest,{params}:{params:Promise<{token:string}>}){if(req.headers.get('origin')!==PILOT_ORIGIN)return json({error:'操作元を確認できません。'},403);try{const o=await readPilot((await params).token);if(!o)return json({error:'ご案内が見つかりません。'},404);const {offer,url}=await ensurePilotSession(o);return json({state:offer.state,url})}catch(e){return json({error:e instanceof Error?e.message:'接続できません。'},503)}}
