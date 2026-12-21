import {createHash} from 'node:crypto'
import {NextRequest,NextResponse} from 'next/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {validProlineCouponEvent,PROLINE_TEST_EMAIL,PROLINE_TEST_UID,PROLINE_TEST_FORM} from '@/lib/proline-coupon-test-policy'
export const runtime='nodejs'
export async function POST(req:NextRequest,{params}:{params:Promise<{token:string}>}) {
 try {
  const {token}=await params
  if(!/^[0-9a-f]{64}$/.test(token))return NextResponse.json({error:'Invalid request'},{status:403})
  const admin=createAdminClient()
  const {data:config,error}=await admin.from('proline_coupon_test_config').select('id').eq('id',1).eq('token_hash',createHash('sha256').update(token).digest('hex')).maybeSingle()
  if(error||!config)return NextResponse.json({error:'Invalid request'},{status:403})
  const text=await req.text()
  if(text.length>65536)return NextResponse.json({error:'Too large'},{status:413})
  let data:unknown
  try{data=JSON.parse(text)}catch{
   const body=new URLSearchParams(text)
   data={event:body.get('event'),form_id:body.get('form_id'),uid:body.get('uid'),form_data:{'form5-1':body.get('form_data[form5-1]')}}
  }
  if(!validProlineCouponEvent(data))return NextResponse.json({received:true,eligible:false})
  const {error:saveError}=await admin.from('proline_coupon_tests').upsert({email:PROLINE_TEST_EMAIL,proline_uid:PROLINE_TEST_UID,source_form:PROLINE_TEST_FORM},{onConflict:'email',ignoreDuplicates:true})
  if(saveError)throw new Error('Unavailable')
  return NextResponse.json({received:true})
 }catch{return NextResponse.json({error:'Unable to record'},{status:503})}
}
