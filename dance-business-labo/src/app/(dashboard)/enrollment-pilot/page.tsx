import {notFound} from 'next/navigation'
import {createClient} from '@/lib/supabase/server'
import {requireStaff} from '@/lib/supabase/require-staff'
import EnrollmentPilotAdmin from '@/components/EnrollmentPilotAdmin'
export default async function Page(){if(await requireStaff(await createClient()))notFound();return <EnrollmentPilotAdmin/>}
