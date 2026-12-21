'use client'
import Link from 'next/link'
import {useCallback,useEffect,useState} from 'react'
type Coupon={status:string;used_at:string|null;session_id:string|null;code:string;expires_at:string}
export default function ProlineCouponTestPanel(){
 const [coupon,setCoupon]=useState<Coupon|null>(null),[ready,setReady]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const refresh=useCallback(async()=>{
  try{const r=await fetch('/api/portal/billing/line-coupon-test',{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error);setCoupon(d.coupon);setReady(d.ready);setMessage('');return d.coupon?.status==='used'}
  catch(e){setMessage(e instanceof Error?e.message:'記録を確認できませんでした。');return false}finally{setLoading(false)}
 },[])
 useEffect(()=>{let stop=false,timer:ReturnType<typeof setTimeout>|undefined,n=0;async function poll(){const done=await refresh();if(!done&&!stop&&++n<10)timer=setTimeout(poll,3000)}void poll();return()=>{stop=true;if(timer)clearTimeout(timer)}},[refresh])
 async function buy(){if(busy)return;setBusy(true);setMessage('1,000円引きを適用してテスト決済を開いています…')
  try{const r=await fetch('/api/portal/billing/line-coupon-test',{method:'POST'});const d=await r.json();if(!r.ok)throw new Error(d.error);window.location.assign(d.url)}catch(e){setBusy(false);setMessage(e instanceof Error?e.message:'接続を確認してください。')}
 }
 return <section className="mx-auto max-w-xl space-y-5">
  <Link href="/portal" className="text-sm text-indigo-700">← 生徒ホームへ</Link>
  <h1 className="text-2xl font-bold">LINEクーポン（福山さん専用テスト）</h1>
  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">請求なしのテストです。通常のクーポン・チケット・売上には反映しません。</p>
  {message&&<p role="status" className="rounded-xl bg-blue-50 p-4 text-sm">{message}</p>}
  {loading?<p>受け取り状況を確認しています…</p>:coupon?.status==='used'?<div className="space-y-4 rounded-xl border border-green-200 bg-white p-5">
   <h2 className="text-xl font-bold text-green-700">✓ 4,000円のテスト決済が完了しました</h2>
   <p>4回チケット：5,000円<br/>LINEクーポン：−1,000円<br/><strong>テスト決済額：4,000円</strong></p>
   <p className="text-2xl font-bold text-indigo-700">テストチケット：4回分</p>
   <p>クーポン：使用済み（1回限り）</p>
   <p className="text-xs text-gray-500">{coupon.used_at?new Date(coupon.used_at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):''}</p>
  </div>:coupon?<div className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
   <h2 className="text-xl font-bold text-green-700">✓ LINEクーポンを取得しました</h2>
   <p>本レッスン1,000円オフ ／ 未使用</p><p className="rounded-lg bg-indigo-50 p-3 font-bold">割引コード：{coupon.code}</p><p className="text-sm">有効期限：{new Date(coupon.expires_at).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'})}（1回限り・決済に自動適用）</p>
   <dl className="space-y-3"><div className="flex justify-between"><dt>4回チケット</dt><dd>5,000円</dd></div><div className="flex justify-between text-green-700"><dt>LINEクーポン</dt><dd>−1,000円</dd></div><div className="flex justify-between border-t pt-3 text-xl font-bold"><dt>合計（テスト）</dt><dd>4,000円</dd></div></dl>
   <button onClick={()=>void buy()} disabled={!ready||busy} className="w-full rounded-xl bg-indigo-600 p-4 font-bold text-white disabled:opacity-50">{busy?'決済画面を開いています…':coupon.status==='pending'?'未完了のテスト決済を再開する':'4,000円でテスト購入する'}</button>
   <p className="rounded-lg bg-gray-50 p-3 text-sm">テストカード：4242 4242 4242 4242<br/>有効期限：12/34 ／ セキュリティコード：123<br/>実際のカード情報は入力しないでください。</p>
   <p className="text-xs text-gray-500">決済成功で使用済みになります。途中でやめても使用済みにはなりません。</p>
  </div>:<div className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-bold">体験用LINEで受け取ってください</h2><p>体験用LINEに「福山テスト1000」と送信し、届いたリンクを開いて「クーポンを受け取ってテスト購入へ」を押してください。メール入力は不要です。</p><p className="text-sm text-gray-600">LINEから受け取った記録を確認できるまで、割引決済はできません。</p></div>}
  <button onClick={()=>void refresh()} disabled={busy} className="w-full rounded-xl border border-indigo-200 p-3 text-indigo-700">受け取り・決済結果を再確認</button>
 </section>
}
