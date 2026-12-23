'use client'
import {useCallback,useEffect,useState} from 'react'
import EnrollmentPilotBreakdown from './EnrollmentPilotBreakdown'
type Offer={state:string;url:string;paid_at:string|null;pricing:{fee:number;lineDiscount:number;total:number}}
export default function StudentEnrollmentSettings({studentId,name,email}:{studentId:string;name:string;email:string|null}){
 const endpoint='/api/dashboard/enrollment-pilot?student_id='+encodeURIComponent(studentId)
 const [offer,setOffer]=useState<Offer|null>(null),[fee,setFee]=useState(5000),[discount,setDiscount]=useState(0)
 const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState<string|null>(null)
 const load=useCallback(async()=>{setBusy(true);try{const r=await fetch(endpoint,{cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.error);setOffer(d.offer);if(d.offer){setFee(d.offer.pricing.fee);setDiscount(d.offer.pricing.lineDiscount)}setLoaded(true);setMessage('')}catch(e){setMessage(e instanceof Error?e.message:'確認できません。')}finally{setBusy(false)}},[endpoint])
 useEffect(()=>{void load()},[load])
 const paid=offer?.state==='paid',changed=!!offer&&(fee!==offer.pricing.fee||discount!==offer.pricing.lineDiscount)
 async function issue(){
  if(busy||paid)return;setBusy(true);setPreview(null)
  try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({enrollment_fee_jpy:fee,discount_jpy:discount})}),d=await r.json();if(!r.ok)throw new Error(d.error);setOffer(d.offer);setFee(d.offer.pricing.fee);setDiscount(d.offer.pricing.lineDiscount);setPreview(d.preview_url);setMessage(d.offer.state==='paid'?'決済済みです。再度請求する必要はありません。':'専用リンクを発行しました。登録・ログイン後、この金額でお支払いいただけます。')}
  catch(e){setOffer(null);setLoaded(false);setMessage(e instanceof Error?e.message:'発行できません。再確認してください。')}finally{setBusy(false)}
 }
 return <section className="mx-auto max-w-2xl space-y-5 rounded-2xl bg-white p-5 text-slate-900 shadow-sm sm:p-8">
  <h1 className="text-2xl font-bold">{name}さんの入会・決済設定</h1>
  <p className="text-sm text-slate-600">登録先メール：{email||'未登録'}</p>
  {!email&&<p className="rounded-xl bg-amber-50 p-4">生徒台帳にメールアドレスを登録してから、リンクを発行してください。</p>}
  <fieldset disabled={busy||paid||!loaded} className="space-y-5 disabled:opacity-60"><legend className="mb-4 font-bold">お支払い条件</legend>
   <label className="block font-medium">入会金<select aria-label="入会金" value={fee} onChange={e=>{setFee(Number(e.target.value));setPreview(null)}} className="mt-2 block w-full rounded-lg border p-3"><option value={5000}>5,000円</option><option value={0}>無料（0円）</option></select></label>
   <label className="block font-medium">LINEクーポン<select aria-label="LINEクーポン" value={discount} onChange={e=>{setDiscount(Number(e.target.value));setPreview(null)}} className="mt-2 block w-full rounded-lg border p-3"><option value={0}>適用なし（チケット5,000円）</option><option value={1000}>適用あり（1,000円引き・チケット4,000円）</option></select></label>
  </fieldset>
  <EnrollmentPilotBreakdown fee={fee} discount={discount}/>
  <p className="rounded-xl bg-amber-50 p-4 text-sm">本番決済の設定です。リンク発行だけでは請求されません。生徒がStripeで支払いを確定すると、実際に{(fee+5000-discount).toLocaleString('ja-JP')}円が請求されます。</p>
  {changed&&<p className="font-bold text-amber-800">変更は未保存です。発行し直すと以前の決済画面を停止し、専用ページに新しい条件を反映します。</p>}
  {paid?<p className="rounded-xl bg-green-50 p-4 font-bold text-green-800">決済済み・4回チケット発行済みです。金額の変更や再発行はできません。</p>:<button disabled={busy||!loaded||!email} onClick={()=>void issue()} className="w-full rounded-xl bg-indigo-600 p-4 font-bold text-white disabled:opacity-50">{busy?'確認中…':changed?'この条件で専用リンクを発行し直す':'この条件で専用リンクを発行・確認する'}</button>}
  <p role="status" className="whitespace-pre-wrap">{message}</p>
  {!loaded&&!busy&&<button className="rounded-lg border p-3" onClick={()=>void load()}>設定を再確認</button>}
  {offer&&!changed&&<div className="space-y-4 rounded-xl border p-4"><p>状態：{paid?'支払い完了':'未決済'}</p><a href={offer.url} target="_blank" rel="noreferrer" className="block break-all text-indigo-700 underline">生徒の登録・決済案内を開く</a><button className="rounded-lg border p-3" onClick={()=>void navigator.clipboard.writeText(offer.url).then(()=>setMessage('専用リンクをコピーしました。LINEで対象の生徒だけにお送りください。')).catch(()=>setMessage('コピーできませんでした。案内画面のURLをコピーしてください。'))}>専用リンクをコピー</button>{preview&&!paid&&<a href={preview} target="_blank" rel="noreferrer" className="block text-indigo-700 underline">Stripeの金額を確認</a>}<p className="text-sm text-slate-600">登録済みの生徒はログインから進みます。未登録の生徒はメール確認後に台帳へ紐付きます。リンクは対象の生徒だけに送ってください。</p></div>}
 </section>
}
