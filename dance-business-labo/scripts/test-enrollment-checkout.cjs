const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
function load(file,imports={}){const mod={exports:{}}; const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;new Function('require','module','exports',code)(name=>{if(Object.hasOwn(imports,name))return imports[name];throw Error(name)},mod,mod.exports);return mod.exports}
const policy=load('src/lib/enrollment-test-policy.ts')
const ownerPolicy=load('src/lib/payment-test-policy.ts')
const identity={user:{id:'owner'},student:{id:'student'},eligible:true,admin:{}}
const session={id:'cs_test_example',livemode:false,mode:'payment',currency:'jpy',amount_total:9000,amount_subtotal:10000,total_details:{amount_discount:1000,amount_tax:0,amount_shipping:0},status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/cs_test_example',metadata:{kind:policy.ENROLLMENT_TEST_KIND,test_user_id:'owner',test_student_id:'student'}}
const attempt='12345678-1234-1234-1234-123456789abc'
function route(auth=identity,ready=true,receipt=session){const calls=[];return {calls,...load('src/app/api/portal/billing/enrollment-test/route.ts',{
 'next/server':{NextResponse:{json:(data,options)=>Response.json(data,options)}},
 '@/lib/payment-test':{getPaymentTestOwner:async()=>auth,paymentTestReady:()=>ready,requestTestCheckout:async(...args)=>{calls.push(['checkout',...args]);return receipt}},
 '@/lib/enrollment-test-coupon':{ensureEnrollmentTestCoupon:async()=>calls.push(['coupon'])},
 '@/lib/enrollment-test-policy':policy,
 '@/lib/enrollment-test-ledger':{readEnrollmentLedger:async()=>({purchases:[],pending:[]}),recordEnrollmentOrder:async()=>{}},
})}}
function request(body={attemptId:attempt},origin='https://osakalivetheater.vercel.app'){return new Request('https://osakalivetheater.vercel.app/api/portal/billing/enrollment-test',{method:'POST',headers:{Origin:origin},body:JSON.stringify(body)})}
test('server fixes two JPY 5000 items and real Stripe coupon; no live/customer metadata',()=>{
 const p=policy.enrollmentTestParams('https://osakalivetheater.vercel.app','owner','student')
 for(const i of [0,1]){assert.equal(p.get('line_items['+i+'][price_data][unit_amount]'),'5000');assert.equal(p.get('line_items['+i+'][quantity]'),'1')}
 assert.equal(p.get('discounts[0][coupon]'),policy.ENROLLMENT_TEST_COUPON)
 assert.equal(p.has('customer'),false);assert.equal(p.has('customer_email'),false);assert.equal(p.has('metadata[student_id]'),false)
})
test('reject live, wrong subtotal/discount/tax/currency, other owner and old 1000 test receipts',()=>{
 assert.equal(policy.isEnrollmentTestCheckout(session,'owner','student'),true)
 for(const patch of [{livemode:true},{id:'cs_live_example'},{amount_total:1000},{amount_subtotal:9000},{currency:'usd'},{total_details:{amount_discount:0,amount_tax:0,amount_shipping:0}},{total_details:{amount_discount:1000,amount_tax:100,amount_shipping:0}},{metadata:{kind:ownerPolicy.TEST_PAYMENT_KIND}}]){
 assert.equal(policy.isEnrollmentTestCheckout({...session,...patch},'owner','student'),false)
 }
 assert.equal(policy.isEnrollmentTestCheckout(session,'other','student'),false)
})
test('anonymous, other accounts, disabled configuration, invalid attempts and origins never reach Stripe',async()=>{
 for(const [auth,ready,body,origin,status] of [[{user:null},true,{attemptId:attempt},undefined,401],[{...identity,eligible:false},true,{attemptId:attempt},undefined,403],[identity,false,{attemptId:attempt},undefined,503],[identity,true,{},undefined,400],[identity,true,{attemptId:attempt},'https://other.example',403]]){
 const api=route(auth,ready);assert.equal((await api.POST(request(body,origin))).status,status);assert.equal(api.calls.length,0)
 }
})
test('forged amount/student ignored; retries share idempotency; only verified checkout URL returned',async()=>{
 const api=route();assert.equal((await api.POST(request({attemptId:attempt,amount:1,student_id:'forged'}))).status,200)
 assert.equal((await api.POST(request())).status,200)
 const first=api.calls[1],second=api.calls[3];assert.equal(first[3],second[3])
 assert.equal(first[2].get('metadata[test_student_id]'),'student')
 assert.equal((await route(identity,true,{...session,amount_total:10000}).POST(request())).status,502)
 assert.equal((await route(identity,true,{...session,url:'https://evil.example/pay'}).POST(request())).status,502)
})
test('coupon must be sandbox fixed JPY1000; disabled mode cannot make requests',async()=>{
 const couponMod=load('src/lib/enrollment-test-coupon.ts',{'server-only':{},'./payment-test':{paymentTestReady:()=>false},'./enrollment-test-policy':policy})
 const c={id:policy.ENROLLMENT_TEST_COUPON,livemode:false,valid:true,currency:'jpy',amount_off:1000,percent_off:null}
 assert.equal(couponMod.validEnrollmentTestCoupon(c),true)
 for(const patch of [{livemode:true},{valid:false},{amount_off:1},{currency:'usd'},{percent_off:10}])assert.equal(couponMod.validEnrollmentTestCoupon({...c,...patch}),false)
 await assert.rejects(couponMod.ensureEnrollmentTestCoupon(),/not configured/)
})
test('amount preview has no DB writes or real ticket issuance; test webhook isolation remains',()=>{
 for(const file of ['src/app/api/portal/billing/enrollment-test/route.ts','src/lib/enrollment-test-coupon.ts'])assert.doesNotMatch(fs.readFileSync(file,'utf8'),/\.from\(|\.insert\(|\.update\(|\.rpc\(/)
 const coupon=fs.readFileSync('src/lib/enrollment-test-coupon.ts','utf8');assert.doesNotMatch(coupon,/process.env.STRIPE_SECRET_KEY/);assert.match(coupon,/STRIPE_TEST_SECRET_KEY/)
 const w=fs.readFileSync('src/app/api/webhooks/stripe/route.ts','utf8');assert.ok(w.indexOf('event.livemode !== true')<w.indexOf('const supabase = getSupabase()'))
})
