import Link from 'next/link'
import {notFound} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import StudentEnrollmentSettings from '@/components/StudentEnrollmentSettings'
export default async function Page({params}:{params:Promise<{id:string}>}){
 const client=await createClient();if(await requireStaff(client))notFound()
 const {id}=await params
 const {data:student}=await client.from('students').select('id,name,email').eq('id',id).single()
 if(!student)notFound()
 return <div className="space-y-5"><Link className="inline-block text-indigo-700 underline" href={'/students/'+id}>← 生徒の詳細に戻る</Link><StudentEnrollmentSettings studentId={student.id} name={student.name} email={student.email}/></div>
}
