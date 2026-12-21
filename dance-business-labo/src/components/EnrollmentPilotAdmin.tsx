"use client"
import {useEffect,useState} from 'react'
export default function EnrollmentPilotAdmin({owner=false}:{owner?:boolean}){
 const name=owner?'福山隆志':'大埜治代'
 const [preview,setPreview]=useState<string|null>(null)
 const [offer,setOffer]=useState<{state:string;url:string;paid_at:string|null}|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function run(method='GET'){setBusy(true);try{const r=await fetch('/api/dashboard/enrollment-pilot'+(owner?'?participant=owner':''),{method,cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.error);setOffer(d.offer);if(d.preview_url)setPreview(d.preview_url);setMessage(d.offer?'専用の決済案内を確認しました。':'まだ案内は作成されていません。')}catch(e){setMessage(e instanceof Error?e.message:'確認できません。')}finally{setBusy(false)}}
 useEffect(()=>{void run()},[])
 return <main className="mx-auto max-w-2xl space-y-5 bg-white p-6 text-slate-900"><h1 className="text-2xl font-bold">{name}さんの入会・チケット決済</h1><p>入会金5,000円 ＋ 4回チケット5,000円 − LINEクーポン1,000円 ＝ <strong>9,000円</strong></p><p className="rounded-xl bg-amber-50 p-4">本番の決済案内です。準備ボタンを押しても請求は発生しません。{name}さんがカード決済を完了すると、入金記録と4回チケットを反映します。</p>{owner&&<p className="rounded-xl bg-red-50 p-4 font-bold">福山さんの本番動作確認です。実際に9,000円の請求が発生し、本番の4回チケット・売上に記録されます。</p>}<p role="status">{message}</p><button disabled={busy} onClick={()=>void run('POST')} className="rounded-xl bg-indigo-600 px-6 py-4 font-bold text-white disabled:opacity-50">{busy?'準備・確認中…':offer?'専用案内と決済状態を再確認':name+'さんの9,000円決済を準備する'}</button>{offer&&<section className="space-y-4 rounded-xl border p-4"><p>状態：{offer.state==='paid'?'決済済み・4回チケット発行済み':'未決済（請求はまだありません）'}</p><p className="break-all">{offer.url}</p><button className="rounded-lg border px-4 py-2" onClick={()=>void navigator.clipboard.writeText(offer.url).then(()=>setMessage('専用リンクをコピーしました。'))}>専用リンクをコピー</button><a className="ml-4 text-indigo-700 underline" href={offer.url} target="_blank" rel="noreferrer">案内画面を確認</a>{preview&&<p><a className="text-indigo-700 underline" href={preview} target="_blank" rel="noreferrer">{owner?'Stripeで本番9,000円の決済へ進む':'Stripeの9,000円表示を確認（支払わないでください）'}</a></p>}</section>}</main>
}

