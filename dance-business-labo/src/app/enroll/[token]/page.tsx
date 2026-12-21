import {notFound} from 'next/navigation'
import EnrollmentPilotInvite from '@/components/EnrollmentPilotInvite'
export const metadata={title:'Dance Labo ご入会のお手続き',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Page({params}:{params:Promise<{token:string}>}){const {token}=await params;if(!/^[0-9a-f]{64}$/.test(token))notFound();return <EnrollmentPilotInvite token={token}/>}
