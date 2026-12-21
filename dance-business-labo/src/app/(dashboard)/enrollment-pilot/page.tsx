import {notFound} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import EnrollmentPilotAdmin from '@/components/EnrollmentPilotAdmin'
export default async function Page({searchParams}:{searchParams:Promise<{participant?:string}>}){if(await requireStaff(await createClient()))notFound();return <EnrollmentPilotAdmin owner={(await searchParams).participant==='owner'}/>}

