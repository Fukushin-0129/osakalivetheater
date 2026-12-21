import {notFound} from 'next/navigation'
import {getPaymentTestOwner} from '@/lib/payment-test'
import ProlineCouponTestPanel from '@/components/ProlineCouponTestPanel'
export default async function Page(){
 const {eligible}=await getPaymentTestOwner()
 if(!eligible)notFound()
 return <ProlineCouponTestPanel/>
}
