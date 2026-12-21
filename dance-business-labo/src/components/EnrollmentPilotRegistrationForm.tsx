"use client"
import {useEffect,useState} from 'react'
import {createClient} from '@/lib/supabase/client'
type Registration={email:string;eligible:boolean;stage:string}
export default function EnrollmentPilotRegistrationForm({token,name,registration,onDone}:{token:string;name:string;registration:Registration;onDone:()=>Promise<unknown>}){
 const [mode,setMode]=useState<'signup'|'login'>('signup'),[password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[sent,setSent]=useState(false)
 useEffect(()=>{if(new URLSearchParams(window.location.search).get('account')==='confirmed'){setMode('login');setMessage('メール確認後は、登録したパスワードでログインしてください。')}},[])
 async function submit(e:React.FormEvent){
  e.preventDefault();if(busy)return;setBusy(true);setMessage('')
  try{
   const auth=createClient().auth
   if(mode==='signup'){
    if(password.length<8)throw new Error('パスワードは8文字以上で入力してください。')
    if(password!==confirmation)throw new Error('確認用パスワードが一致しません。')
    const {data,error}=await auth.signUp({email:registration.email,password,options:{emailRedirectTo:window.location.origin+'/auth/callback?next='+encodeURIComponent('/enroll/'+token),data:{full_name:name}}})
    if(error)throw error
    setSent(true);setPassword('');setConfirmation('');setMode('login');setMessage('確認メールを送りました。メールのリンクを開いた後、登録したパスワードでログインしてください。')
    if(data.session)await onDone()
   }else{
    const {error}=await auth.signInWithPassword({email:registration.email,password});if(error)throw error
    setPassword('');await onDone()
   }
  }catch(e){const m=e instanceof Error?e.message:'登録を確認できません。';setMessage(m==='Invalid login credentials'?'メール確認後、登録したパスワードでログインしてください。':m==='Email not confirmed'?'先に確認メールのリンクを開いてください。':m==='User already registered'?'すでに登録されています。「登録済みの方はログイン」から進んでください。':m)}finally{setBusy(false)}
 }
 async function signOut(){await createClient().auth.signOut();await onDone()}
 const field='w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900'
 return <section className="space-y-4 rounded-2xl bg-white p-6 shadow"><h2 className="text-xl font-bold">① 生徒ポータルのアカウント登録</h2><p>登録すると、レッスンの予約やチケットを確認できるようになります。この段階では請求はありません。</p>{message&&<p role="status" className="rounded-xl bg-amber-50 p-3">{message}</p>}{registration.stage==='other_account'?<><p>別のアカウントでログイン中です。{name}さんのメールアドレスでログインし直してください。</p><button className="rounded-xl border p-3" onClick={()=>void signOut()}>ログアウトして登録・ログインへ</button></>:<form onSubmit={submit} className="space-y-4"><label className="block">お名前<input className={field} value={name} readOnly autoComplete="name"/></label><label className="block">メールアドレス<input className={field} value={registration.email} readOnly type="email" autoComplete="email"/></label><p className="text-xs text-slate-600">台帳と同じメールアドレスで登録します。変更したい場合は先生へお知らせください。</p><label className="block">{mode==='signup'?'パスワードを決める（8文字以上）':'登録したパスワード'}<input className={field} type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={mode==='signup'?8:undefined} required value={password} onChange={e=>setPassword(e.target.value)}/></label>{mode==='signup'&&<label className="block">パスワードをもう一度<input className={field} type="password" autoComplete="new-password" required value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>}<button disabled={busy} className="w-full rounded-xl bg-indigo-600 p-4 font-bold text-white disabled:opacity-50">{busy?'確認中…':mode==='signup'?'登録して確認メールを受け取る':'ログインしてお支払いへ進む'}</button><button type="button" className="text-sm text-indigo-700 underline" onClick={()=>{setMode(mode==='signup'?'login':'signup');setMessage('');setPassword('');setConfirmation('')}}>{mode==='signup'?'登録済みの方はログイン':'初めての方はアカウント登録'}</button>{sent&&<p className="text-sm">確認メールが届かない場合は迷惑メールもご確認ください。メールを別のブラウザーで開いても、確認後にこのページからログインできます。</p>}</form>}</section>
}
