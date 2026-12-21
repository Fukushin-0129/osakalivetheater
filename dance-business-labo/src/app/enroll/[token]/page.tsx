import {pilotParticipant} from '@/lib/enrollment-pilot-policy'
import {notFound} from 'next/navigation'
import {readPilot} from '@/lib/enrollment-pilot'
import EnrollmentPilotInvite from '@/components/EnrollmentPilotInvite'
export const dynamic='force-dynamic'
export const metadata={title:'Dance Labo ご入会のお手続き',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Page({params}:{params:Promise<{token:string}>}){const {token}=await params;if(!/^[0-9a-f]{64}$/.test(token))notFound();const offer=await readPilot(token);const participant=offer&&pilotParticipant(offer.student_id);if(!participant)notFound();return <EnrollmentPilotInvite token={token} name={participant.name} owner={participant.owner}/>}

