const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(p,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(n=>n in imports?imports[n]:require(n),m,m.exports);return m.exports}
const policy=load('src/lib/enrollment-pilot-policy.ts');
test('coupon validation explicitly retrieves product restrictions, including after creation',async()=>{
 const original=global.fetch,key=process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;
 process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY='rk_live_fixture';
 try{for(const scenario of ['existing','new','wrong-product']){
  const calls=[];let reads=0;
  const product='dance_labo_four_lesson_live_v1';
  global.fetch=async(url,opts)=>{
   const path=String(url).split('/v1/')[1];calls.push(path);
   if(path==='products/'+product)return Response.json({id:product,livemode:true,active:true});
   if(path.startsWith('coupons/')){
    assert.equal(path,'coupons/dance_labo_line_1000_live_v1?expand[]=applies_to');
    if(scenario==='new'&&reads++===0)return Response.json({error:{}},{status:404});
    return Response.json({livemode:true,valid:true,amount_off:1000,currency:'jpy',percent_off:null,applies_to:{products:[scenario==='wrong-product'?'other':product]}});
   }
   if(path==='coupons'){assert.equal(opts.body.get('applies_to[products][0]'),product);return Response.json({livemode:true,valid:true,amount_off:1000,currency:'jpy',percent_off:null})}
   if(path==='checkout/sessions'){assert.equal(opts.body.get('allowed_payment_method_types[0]'),'card');assert.equal(opts.body.has('payment_method_types[0]'),false);throw new Error('reached-checkout');}
   throw new Error('unexpected-request:'+path);
  };
  const api=load('src/lib/enrollment-pilot.ts',{'server-only':{},stripe:{},'@/lib/supabase/admin':{},'./enrollment-pilot-policy':policy});
  await assert.rejects(api.ensurePilotSession({student_id:policy.OWNER_PILOT_STUDENT,state:'ready',expires_at:'2099-01-01',customer_id:'cus_fixture',promotion_id:'promo_fixture',access_token:'a'.repeat(64),enrollment_fee_jpy:0}),scenario==='wrong-product'?/本番クーポン/:/reached-checkout/);
  assert.equal(calls.includes('checkout/sessions'),scenario!=='wrong-product');
  if(scenario==='new')assert.equal(calls.filter(p=>p.startsWith('coupons/')).length,2);
 }}finally{global.fetch=original;if(key===undefined)delete process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;else process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY=key}
});
test('price change expires issued checkout first; expiry failure or changed attempt cannot publish a new price',async()=>{
 const original=global.fetch;const key=process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY='sk_live_fixture';
 try{for(const failure of ['none','expiry','race']){
 let saved=0;const calls=[];let row={id:'offer1',student_id:policy.OWNER_PILOT_STUDENT,customer_id:'cus_owner',session_id:'cs_live_old',checkout_attempt:'attempt1',enrollment_fee_jpy:5000,state:'pending',access_token:'a'.repeat(64)};
 const receipt={id:'cs_live_old',livemode:true,mode:'payment',currency:'jpy',amount_subtotal:10000,amount_total:9000,total_details:{amount_discount:1000,amount_tax:0,amount_shipping:0},customer:'cus_owner',metadata:{kind:policy.PILOT_KIND,offer_id:row.id,student_id:row.student_id},status:'open',payment_status:'unpaid'};
 global.fetch=async(url,options)=>{calls.push(String(url));if(String(url).endsWith('/expire')&&failure==='expiry')return Response.json({error:{code:'session_not_open'}},{status:400});return Response.json({...receipt,status:String(url).endsWith('/expire')?'expired':'open'})};
 const admin={from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:row})}),rpc:async(name,args)=>{assert.ok(calls.at(-1).endsWith('/expire'));assert.equal(name,'configure_enrollment_pilot_fee');assert.equal(args.p_expected_attempt,'attempt1');if(failure==='race')return{error:{}};saved++;row={...row,enrollment_fee_jpy:0,session_id:null,checkout_attempt:'attempt2'};return{error:null}}};
 const api=load('src/lib/enrollment-pilot.ts',{'server-only':{},stripe:{},'@/lib/supabase/admin':{createAdminClient:()=>admin},'./enrollment-pilot-policy':policy});
 if(failure==='none'){const updated=await api.configurePilotFee(row,0);assert.equal(updated.enrollment_fee_jpy,0);assert.equal(saved,1)}else{await assert.rejects(api.configurePilotFee(row,0));assert.equal(saved,0)}
 }}finally{global.fetch=original;if(key===undefined)delete process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;else process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY=key}
});
