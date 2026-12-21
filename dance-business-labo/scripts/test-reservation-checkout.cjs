const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function load(f,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(n=>{if(Object.hasOwn(imports,n))return imports[n];throw Error(n)},m,m.exports);return m.exports}
const policy=load('src/lib/reservation-test-policy.ts'),paid=load('src/lib/payment-test-policy.ts')
const id='12345678-1234-1234-1234-123456789abc',lessonId='22345678-1234-1234-1234-123456789abc'
const receipt={id:'cs_test_booking',livemode:false,mode:'payment',currency:'jpy',amount_total:5000,status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/example',metadata:{kind:policy.RESERVATION_TEST_KIND,test_user_id:'u',test_student_id:'s',test_attempt_id:id}}
test('receipt validation isolates owner, attempt, amount and sandbox',()=>{
 assert.equal(policy.isReservationTestCheckout(receipt,'u','s',id),true)
 for(const patch of [{livemode:true},{id:'cs_live_x'},{amount_total:9000},{currency:'usd'},{metadata:{...receipt.metadata,test_attempt_id:'other'}},{metadata:{...receipt.metadata,test_student_id:'other'}}])assert.equal(policy.isReservationTestCheckout({...receipt,...patch},'u','s',id),false)
 const p=policy.reservationTestParams('https://osakalivetheater.vercel.app','u','s',id)
 assert.equal(p.get('line_items[0][price_data][unit_amount]'),'5000');assert.equal(p.has('metadata[student_id]'),false)
})
function api({eligible=true,session=receipt,dbFail=false}={}){
 let row=null;const writes=[],stripe=[]
 const admin={from(table){
  const q={action:'read',filters:[],select(){return this},eq(k,v){this.filters.push([k,v]);return this},gte(){return this},neq(k,v){this.filters.push(['!'+k,v]);return this},
   upsert(v){this.action='insert';this.value=v;return this},update(v){this.action='update';this.value=v;return this},
   async single(){return this.then(x=>x)},async maybeSingle(){return this.then(x=>x)},
   then(resolve){
    if(table==='lessons')return Promise.resolve(resolve({data:{id:lessonId,title:'Test',scheduled_at:'2099-12-01T19:00:00',location:'Test room'},error:null}))
    assert.equal(table,'lesson_reservation_tests')
    if(dbFail)return Promise.resolve(resolve({data:null,error:{message:'failed'}}))
    const match=row&&this.filters.every(([k,v])=>k[0]==='!'?row[k.slice(1)]!==v:row[k]===v)
    if(this.action==='insert'){if(!row)row={...this.value,status:'selected',session_id:null,confirmed_at:null};writes.push(table)}
    if(this.action==='update'&&match){row={...row,...this.value};writes.push(table)}
    return Promise.resolve(resolve({data:row,error:null}))
   }}
  return q
 }}
 return {writes,stripe,get row(){return row},...load('src/app/api/portal/reservation-test/route.ts',{'next/server':{NextResponse:{json:(d,o)=>Response.json(d,o)}},'@/lib/payment-test':{getPaymentTestOwner:async()=>({user:{id:'u'},student:{id:'s'},admin,eligible}),paymentTestReady:()=>true,requestTestCheckout:async(...a)=>{stripe.push(a);return session}},'@/lib/payment-test-policy':paid,'@/lib/reservation-test-policy':policy})}
}
function req(origin='https://osakalivetheater.vercel.app'){return new Request(origin+'/api/portal/reservation-test',{method:'POST',headers:{origin},body:JSON.stringify({attemptId:id,lessonId,amount:1,student_id:'forged'})})}
function get(){return {nextUrl:new URL('https://osakalivetheater.vercel.app/api/portal/reservation-test?attempt='+id)}}
test('forged price ignored, unpaid cannot reserve, only test storage written',async()=>{
 const a=api();assert.equal((await a.POST(req())).status,200);assert.equal(a.row.status,'pending')
 const response=await a.GET(get());assert.equal((await response.json()).record.status,'pending');assert.equal(a.row.confirmed_at,null)
 assert.ok(a.writes.every(t=>t==='lesson_reservation_tests'))
})
test('paid return atomically confirms one test reservation, refresh never adds another',async()=>{
 const a=api({session:{...receipt,status:'complete',payment_status:'paid'}})
 await a.POST(req());assert.equal(a.row.status,'pending')
 assert.equal((await a.GET(get())).status,200);assert.equal(a.row.status,'completed');const confirmed=a.row.confirmed_at
 const stripeCount=a.stripe.length;await a.GET(get());assert.equal(a.row.confirmed_at,confirmed);assert.equal(a.stripe.length,stripeCount)
})
test('other users, foreign origins and unavailable storage fail before checkout',async()=>{
 for(const opts of [{eligible:false},{dbFail:true}]){const a=api(opts);assert.notEqual((await a.POST(req())).status,200);assert.equal(a.stripe.length,0)}
 const a=api();assert.equal((await a.POST(req('https://evil.example'))).status,403);assert.equal(a.stripe.length,0)
})
test('old/live/wrong receipts cannot confirm, production webhook ignores sandbox',async()=>{
 const a=api({session:{...receipt,livemode:true}});assert.equal((await a.POST(req())).status,502);assert.notEqual(a.row.status,'completed')
 const source=fs.readFileSync('src/app/api/portal/reservation-test/route.ts','utf8');assert.doesNotMatch(source,/\.rpc\(|sendNotification|from\('student_(tickets|reservations|payments)'\)|from\('transactions'\)/)
 const w=fs.readFileSync('src/app/api/webhooks/stripe/route.ts','utf8');assert.ok(w.indexOf('event.livemode !== true')<w.indexOf('const supabase = getSupabase()'))
})
