import {NextRequest,NextResponse} from 'next/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {livePilotStripe,reconcilePilot} from '@/lib/enrollment-pilot'
import {PILOT_KIND} from '@/lib/enrollment-pilot-policy'
export const runtime='nodejs';export const maxDuration=60
export async function POST(req:NextRequest){
 const signature=req.headers.get('stripe-signature');if(!signature)return NextResponse.json({error:'Missing signature'},{status:400})
 const admin=createAdminClient();const {data:config}=await admin.from('enrollment_pilot_webhook_config').select('signing_secret').eq('id',1).maybeSingle()
 if(!config)return NextResponse.json({error:'Not configured'},{status:503})
 let event
 try{event=livePilotStripe().webhooks.constructEvent(await req.text(),signature,config.signing_secret)}catch{return NextResponse.json({error:'Invalid signature'},{status:400})}
 if(!event.livemode||event.type!=='checkout.session.completed')return NextResponse.json({received:true,ignored:true})
 const s=event.data.object
 if(s.metadata?.kind!==PILOT_KIND)return NextResponse.json({received:true,ignored:true})
 try{
  const {data:o,error}=await admin.from('enrollment_pilot_offers').select('*').eq('id',s.metadata.offer_id).eq('session_id',s.id).maybeSingle()
  if(error||!o)throw new Error('Not ready')
  await reconcilePilot(o)
  return NextResponse.json({received:true})
 }catch{return NextResponse.json({error:'Please retry'},{status:503})}
}
