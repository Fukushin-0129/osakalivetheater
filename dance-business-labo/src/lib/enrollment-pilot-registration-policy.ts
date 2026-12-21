export function eligiblePilotUser(user:{id:string;email?:string;email_confirmed_at?:string|null}|null,email:string,registeredId:string|null){
 return !!user?.email_confirmed_at&&user.email?.trim().toLowerCase()===email.trim().toLowerCase()&&(!registeredId||registeredId===user.id)
}
