import {notFound,redirect} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import {PILOT_STUDENT,OWNER_PILOT_STUDENT} from '@/lib/enrollment-pilot-policy'
export default async function Page({searchParams}:{searchParams:Promise<{participant?:string}>}){
 if(await requireStaff(await createClient()))notFound()
 const id=(await searchParams).participant==='owner'?OWNER_PILOT_STUDENT:PILOT_STUDENT
 redirect('/students/'+id+'/enrollment')
}
