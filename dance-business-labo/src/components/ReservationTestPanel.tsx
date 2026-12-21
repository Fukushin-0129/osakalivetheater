'use client'
import Link from 'next/link'
import LessonTicketSlots from '@/components/tickets/LessonTicketSlots'
import {useCallback,useEffect,useRef,useState} from 'react'
import type {ReservationTest} from '@/lib/reservation-test-policy'
type Lesson={id:string;title:string;scheduled_at:string;location:string|null}
function when(s:string){return s.slice(0,16).replace('T',' ').replace(/-/g,'/')}
export default function ReservationTestPanel({lessons,history,ready,attemptId,canceled}:{lessons:Lesson[];history:ReservationTest[];ready:boolean;attemptId:string;canceled:boolean}) {
 const [selected,setSelected]=useState<Lesson|null>(null)
 const [record,setRecord]=useState<ReservationTest|null>(null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const attempt=useRef<string|null>(null)
 const refresh=useCallback(async()=>{
  if(!attemptId)return false
  try{
   const r=await fetch('/api/portal/reservation-test?attempt='+encodeURIComponent(attemptId),{cache:'no-store'})
   const d=await r.json();if(!r.ok)throw new Error(d.error)
   setRecord(d.record);setMessage(d.record.status==='completed'?'':'決済はまだ完了していません。購入済みの場合は、再決済せず結果を再確認してください。')
   return d.record.status==='completed'
  }catch(e){setMessage(e instanceof Error?e.message:'記録を確認できませんでした。');return false}
 },[attemptId])
 useEffect(()=>{
  if(!attemptId)return
  let stopped=false,timer:ReturnType<typeof setTimeout>|undefined,count=0
  async function poll(){const done=await refresh();if(!done&&!stopped&&!canceled&&++count<10)timer=setTimeout(poll,2500)}
  void poll();return()=>{stopped=true;if(timer)clearTimeout(timer)}
 },[attemptId,canceled,refresh])
 async function buy(){
  if(!selected||busy)return
  setBusy(true);setMessage('Stripeのテスト決済画面を開いています…');attempt.current??=crypto.randomUUID()
  try{
   const r=await fetch('/api/portal/reservation-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({attemptId:attempt.current,lessonId:selected.id}),signal:AbortSignal.timeout(55000)})
   const d=await r.json();if(!r.ok)throw new Error(d.error);window.location.assign(d.url)
  }catch(e){setMessage(e instanceof Error?e.message:'接続を確認してください。');setBusy(false)}
 }
 return <section className="mx-auto max-w-xl space-y-5">
  <Link href="/portal" className="text-sm text-indigo-700">← 生徒ホームへ</Link>
  <h1 className="text-2xl font-bold">レッスン予約（福山さん専用テスト）</h1>
  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">請求なしのテストです。通常の予約・出席・チケット・売上には反映されません。実際の席は確保しません。</p>
  <ol className="flex gap-2 text-sm font-bold text-indigo-700"><li>① レッスン</li><li>→ ② チケット購入</li><li>→ ③ 予約完了</li></ol>
  {!ready&&<p role="alert">接続を確認できません。時間をおいて再読み込みしてください。</p>}
  {message&&<p role="status" className="rounded-xl bg-blue-50 p-4 text-sm">{message}</p>}
  {attemptId ? record?.status==='completed' ? <div className="space-y-4 rounded-2xl border border-green-200 bg-white p-5">
   <h2 className="text-xl font-bold text-green-700">✓ テスト予約が完了しました</h2>
   <p className="font-semibold">{record.lesson_title}</p><p>{when(record.scheduled_at)}</p><p>{record.location}</p>
   <section aria-label="予約後のチケット残数" className="space-y-4 rounded-xl bg-indigo-50 p-4">
    <h3 className="font-bold text-indigo-950">レッスンチケット</h3>
    <p className="text-sm text-gray-600">4回チケット購入済み：5,000円（テスト）</p>
    <LessonTicketSlots reservedDate={record.scheduled_at.slice(0,10)} />
    <p className="text-xs text-gray-600">青い丸は参加日、点線の丸は予約予定日です。予約予定はまだ使用確定ではありません。</p>
    <div className="rounded-xl bg-white p-4">
     <p className="text-sm text-gray-600">現在の残り回数</p>
     <p className="mt-1 text-3xl font-bold text-indigo-700">4回</p>
     <p className="mt-2 text-sm text-gray-600">予約中1回 ／ 使用済み0回</p>
    </div>
    <div className="rounded-xl border border-dashed border-indigo-300 bg-white/70 p-4">
     <p className="text-sm font-semibold text-indigo-800">今回のレッスンに参加した後の残り</p>
     <p className="mt-1 text-3xl font-bold text-indigo-700">3回 <span className="text-sm font-medium">（見込み・未確定）</span></p>
     <p className="mt-2 text-sm text-gray-600">予約の時点では、チケットの使用は確定していません。</p>
    </div>
    <p className="text-sm text-gray-700">今、ほかのレッスンを予約できる回数：3回</p>
   </section>
   <div className="space-y-3 rounded-xl border border-gray-200 p-4 text-sm leading-relaxed text-gray-700">
    <p><strong>参加したら：</strong>先生の出席確認で初めて1回分が引かれ、残り3回になります。</p>
    <p><strong>予約をキャンセルしたら：</strong>予約に充てていた1回分が戻り、4回分を予約に使えます。参加前なので、チケット自体は減りません。</p>
    <p className="text-xs text-gray-500">これはテストでの残数の見え方です。実際の予約・出席・チケット残数は変更していません。</p>
   </div>
  </div> : <div className="space-y-3 rounded-xl bg-white p-5"><h2 className="font-bold">{canceled?'決済を中止しました':'決済結果を確認しています'}</h2>{record&&<p>{record.lesson_title} ／ {when(record.scheduled_at)}</p>}<p className="text-sm">決済が完了するまでは予約されません。</p><button onClick={()=>void refresh()} className="w-full rounded-xl border border-indigo-200 p-3 text-indigo-700">決済結果を再確認</button></div>
   : selected ? <div className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
    <h2 className="text-lg font-bold">このレッスンを予約</h2><p>{selected.title}</p><p>{when(selected.scheduled_at)}<br/>{selected.location}</p>
    <div className="rounded-xl bg-indigo-50 p-4"><p className="font-bold">テストチケット：0回</p><p className="mt-2 text-sm">予約には1回分が必要です。4回チケットを購入すると、このレッスンのテスト予約が完了します。</p></div>
    <p className="text-xl font-bold">4回チケット　5,000円</p>
    <button disabled={!ready||busy} onClick={()=>void buy()} className="w-full rounded-xl bg-indigo-600 p-4 font-bold text-white disabled:opacity-50">{busy?'決済画面を開いています…':'チケットを購入して予約する（テスト）'}</button>
    <p className="rounded-lg bg-gray-50 p-3 text-sm">テストカード：4242 4242 4242 4242<br/>有効期限：12/34 ／ セキュリティコード：123<br/>実際のカード情報は入力しないでください。</p>
    <button disabled={busy} onClick={()=>{setSelected(null);attempt.current=null;setMessage('')}} className="text-sm text-indigo-700 underline">レッスンを選び直す</button>
   </div> : <div className="space-y-3">
    <p className="text-sm text-gray-600">毎回チケット0回から、購入して予約する流れを試せます。以前のテスト購入分は持ち込みません。</p>
    <h2 className="font-bold">予約するレッスンを選んでください</h2>
    {lessons.map(l=><button key={l.id} disabled={!ready} onClick={()=>setSelected(l)} className="block w-full space-y-2 rounded-xl border border-indigo-100 bg-white p-4 text-left disabled:opacity-50"><span className="block font-bold">{l.title}</span><span className="block text-sm">{when(l.scheduled_at)}<br/>{l.location}</span><span className="block text-sm font-bold text-indigo-700">このレッスンを選ぶ →</span></button>)}
    {!lessons.length&&<p>現在選べるレッスンがありません。</p>}
   </div>}
  {(attemptId||selected)&&<a href="/portal/reserve/test" className="block rounded-xl border border-indigo-200 bg-white p-3 text-center text-indigo-700">最初から試す</a>}
  {history.length>0&&<details className="rounded-xl bg-white p-4"><summary className="cursor-pointer font-semibold">過去のテスト予約</summary>{history.map(h=><Link key={h.id} href={'/portal/reserve/test?attempt='+h.id} className="mt-3 block border-t pt-3 text-sm text-indigo-700">{when(h.scheduled_at)} {h.lesson_title} ／ 予約完了 →</Link>)}</details>}
 </section>
}
