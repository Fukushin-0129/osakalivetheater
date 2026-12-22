"use client"
import {useEffect,useState} from 'react'
import EnrollmentPilotBreakdown from './EnrollmentPilotBreakdown'
type Offer={state:string;url:string;paid_at:string|null;pricing:{fee:number;total:number}}
export default function EnrollmentPilotAdmin({owner=false}:{owner?:boolean}){
 const name=owner?'福山隆志':'大埜治代'
 const endpoint='/api/dashboard/enrollment-pilot'+(owner?'?participant=owner':'')
 const [preview,setPreview]=useState<string|null>(null),[fee,setFee]=useState(5000)
 const [offer,setOffer]=useState<Offer|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function run(method='GET'){
  setBusy(true)
  try{
   const r=await fetch(endpoint,{method,cache:'no-store',...(method==='PATCH'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({enrollment_fee_jpy:fee})}:{})}),d=await r.json()
   if(!r.ok)throw new Error(d.error)
   setOffer(d.offer);setFee(d.offer?.pricing.fee??5000)
   if(method==='PATCH')setPreview(null);else if(d.preview_url)setPreview(d.preview_url)
   setMessage(method==='PATCH'?'入会金の条件を保存しました。生徒の専用ページにも反映します。':d.offer?'専用の決済案内を確認しました。':'まだ案内は作成されていません。')
  }catch(e){setMessage(e instanceof Error?e.message:'確認できません。')}finally{setBusy(false)}
 }
 useEffect(()=>{void run()},[])
 const changed=!!offer&&fee!==offer.pricing.fee
 const paid=offer?.state==='paid'
 const amount=(fee+4000).toLocaleString('ja-JP')
 return <main className="mx-auto max-w-2xl space-y-5 bg-white p-6 text-slate-900">
  <h1 className="text-2xl font-bold">{name}さんの入会・チケット決済</h1>
  {owner&&<section className="space-y-4 rounded-xl border p-4"><h2 className="font-bold">先生が設定する入会金</h2>
   <label className="block">入会金<select aria-label="入会金の設定" disabled={busy||paid||!offer} value={fee} onChange={e=>setFee(Number(e.target.value))} className="ml-3 rounded-lg border p-3"><option value={5000}>入会金5,000円</option><option value={0}>入会金無料</option></select></label>
   <p>入会金無料とLINEクーポン1,000円引きは併用できます。チケット代には常にLINE特典を適用します。</p>
   <button disabled={busy||paid||!changed} onClick={()=>void run('PATCH')} className="rounded-xl border border-indigo-400 p-3 disabled:opacity-50">この入会金の条件を保存する</button>
   {changed&&<p className="text-amber-800">内訳は変更案です。保存してから決済を準備してください。</p>}
  </section>}
  <EnrollmentPilotBreakdown fee={fee}/>
  <p className="rounded-xl bg-amber-50 p-4">本番の決済案内です。準備・条件の保存では請求されません。{name}さんが支払いを確定すると、実際に{amount}円が請求され、本番のチケット・売上に反映します。</p>
  <p role="status">{message}</p>
  <button disabled={busy||changed||paid} onClick={()=>void run('POST')} className="rounded-xl bg-indigo-600 px-6 py-4 font-bold text-white disabled:opacity-50">{busy?'準備・確認中…':amount+'円の決済を準備・確認する'}</button>
  {offer&&<section className="space-y-4 rounded-xl border p-4"><p>状態：{paid?'決済済み・4回チケット発行済み':'未決済（請求はまだありません）'}</p>
   <a className="block text-indigo-700 underline" href={offer.url} target="_blank" rel="noreferrer">生徒の案内画面を確認</a>
   <button className="rounded-lg border px-4 py-2" onClick={()=>void navigator.clipboard.writeText(offer.url).then(()=>setMessage('専用リンクをコピーしました。'))}>専用リンクをコピー</button>
   {preview&&!changed&&<p><a className="text-indigo-700 underline" href={preview} target="_blank" rel="noreferrer">Stripeの{amount}円表示を確認</a></p>}
  </section>}
 </main>
}
