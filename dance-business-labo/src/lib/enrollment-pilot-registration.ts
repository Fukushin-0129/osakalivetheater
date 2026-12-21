import 'server-only'
import {createClient} from '@/lib/supabase/server'
import {createAdminClient} from '@/lib/supabase/admin'
import {pilotParticipant} from './enrollment-pilot-policy'
import {eligiblePilotUser} from './enrollment-pilot-registration-policy'
export async function pilotRegistration(o:any,claim=false){
 if(!pilotParticipant(o.student_id))throw new Error('対象のアカウントではありません。')
 const admin=createAdminClient()
 const {data:student,error}=await admin.from('students').select('id,email').eq('id',o.student_id).single()
 if(error||!student?.email)throw new Error('登録先を先生に確認してください。')
 const client=await createClient();const {data:{user}}=await client.auth.getUser()
 const eligible=eligiblePilotUser(user,student.email,o.registered_user_id)
 if(eligible&&claim){const {error:e}=await admin.rpc('claim_enrollment_pilot',{p_offer_id:o.id,p_user_id:user!.id});if(e)throw new Error('アカウントの紐付けを先生に確認してください。')}
 return {email:student.email,eligible,stage:eligible?'registered':user?'other_account':'register'}
}
