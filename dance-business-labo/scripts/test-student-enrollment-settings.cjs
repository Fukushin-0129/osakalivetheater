const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
function load(path,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(n=>n in imports?imports[n]:require(n),m,m.exports);return m.exports}
const policy=load('src/lib/enrollment-pilot-policy.ts');
const existing=fs.readFileSync('scripts/test-enrollment-live-pilot.cjs','utf8');
const schema=existing.slice(existing.indexOf('const schema=`')+14,existing.indexOf('`;\nasync function fresh')).replaceAll('${p.PILOT_STUDENT}',policy.PILOT_STUDENT).replaceAll('${p.OWNER_PILOT_STUDENT}',policy.OWNER_PILOT_STUDENT).replaceAll('${p.PILOT_TICKET_TYPE}',policy.PILOT_TICKET_TYPE);
const student='00000000-0000-0000-0000-000000000099',offer='00000000-0000-0000-0000-000000000100';
async function fresh(fn){const db=new PGlite();try{await db.exec(schema);for(const f of ['20261221030000_live_enrollment_pilot.sql','20261222010000_owner_live_enrollment.sql','20261222020000_enrollment_fee_waiver.sql','20261223010000_student_enrollment_terms.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(`insert into students values('${student}','新しい生徒');insert into enrollment_pilot_offers(id,student_id,ticket_type_id,access_token) values('${offer}','${student}','${policy.PILOT_TICKET_TYPE}','${'c'.repeat(64)}')`);await fn(db)}finally{await db.close()}}
for(const fee of [0,5000])for(const discount of [0,1000])test(`general student fee ${fee}, coupon ${discount}: pricing, receipt, ledger and duplicate notifications`,()=>fresh(async db=>{
 const pricing=policy.pilotPricing({enrollment_fee_jpy:fee,discount_jpy:discount});assert.equal(pricing.total,fee+5000-discount);
 const attempt=(await db.query(`select checkout_attempt from enrollment_pilot_offers where id='${offer}'`)).rows[0].checkout_attempt;
 await db.exec(`select configure_enrollment_terms('${offer}',${fee},${discount},'${attempt}',null)`);
 await assert.rejects(db.exec(`select configure_enrollment_terms('${offer}',5000,1000,'${attempt}',null)`),/Offer changed/);
 const o=(await db.query(`select * from enrollment_pilot_offers where id='${offer}'`)).rows[0];assert.equal(o.amount_jpy,pricing.total);
 const receipt={id:'cs_live_general',livemode:true,mode:'payment',currency:'jpy',customer:'cus_general',amount_subtotal:fee+5000,amount_total:pricing.total,total_details:{amount_discount:discount,amount_tax:0,amount_shipping:0},metadata:{kind:policy.PILOT_KIND,offer_id:offer,student_id:student,enrollment_fee_jpy:String(fee)}};
 assert.equal(policy.validPilotReceipt(receipt,{...o,customer_id:'cus_general'}),true);assert.equal(policy.validPilotReceipt({...receipt,amount_total:1},{...o,customer_id:'cus_general'}),false);
 await db.exec(`update enrollment_pilot_offers set state='pending',session_id='cs_live_general' where id='${offer}'`);
 const fulfill=`select fulfill_enrollment_pilot('${offer}','cs_live_general','2026-12-23T14:00:00+09:00')`;
 await Promise.all([db.exec(fulfill),db.exec(fulfill),db.exec(fulfill)]);
 const cards=(await db.query('select total_count,used_count from student_tickets')).rows;assert.deepEqual(cards,[{total_count:4,used_count:0}]);
 const sales=(await db.query('select category,amount from transactions order by category')).rows;assert.equal(sales.length,fee?2:1);assert.equal(sales.reduce((n,r)=>n+r.amount,0),pricing.total);assert.equal(sales.find(r=>r.category==='チケット販売').amount,5000-discount);
 const payments=(await db.query('select amount,notes from student_payments')).rows;assert.equal(payments.length,fee?2:1);assert.equal(payments.reduce((n,r)=>n+r.amount,0),pricing.total);assert.ok(payments.some(r=>r.notes.includes(discount?'1,000円引き':'クーポン適用なし')));
 await assert.rejects(db.exec(`select configure_enrollment_terms('${offer}',0,0,'${o.checkout_attempt}','cs_live_general')`),/Already paid/);
 await db.exec('set role authenticated');await assert.rejects(db.exec(`select configure_enrollment_terms('${offer}',0,0,null,null)`),/permission denied/);await assert.rejects(db.query('select * from enrollment_pilot_offers'),/permission denied/);
}));
test('no coupon request never attaches or creates a Stripe promotion',async()=>{
 const prev=global.fetch,key=process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY='rk_live_fixture';
 try{const calls=[];global.fetch=async(url,opts)=>{const path=String(url).split('/v1/')[1];calls.push(path);if(path==='products/dance_labo_four_lesson_live_v1')return Response.json({id:'dance_labo_four_lesson_live_v1',livemode:true,active:true});if(path==='checkout/sessions'){assert.equal(opts.body.has('discounts[0][promotion_code]'),false);assert.equal(opts.body.has('allow_promotion_codes'),false);assert.equal(opts.body.get('line_items[0][price_data][unit_amount]'),'5000');throw new Error('checkout-verified')}throw new Error('unexpected:'+path)};
 const api=load('src/lib/enrollment-pilot.ts',{'server-only':{},stripe:{},'@/lib/supabase/admin':{},'./enrollment-pilot-policy':policy});
 await assert.rejects(api.ensurePilotSession({id:offer,student_id:student,state:'ready',expires_at:'2099-01-01',customer_id:'cus_general',promotion_id:'promo_previous',access_token:'a'.repeat(64),enrollment_fee_jpy:5000,discount_jpy:0}),/checkout-verified/);assert.equal(calls.some(p=>p.startsWith('promotion_codes')||p.startsWith('coupons')),false);
 }finally{global.fetch=prev;if(key===undefined)delete process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY;else process.env.STRIPE_ENROLLMENT_LIVE_SECRET_KEY=key}
});
test('paid historical owner and Ohno rows remain unchanged by migration',async()=>{
 const db=new PGlite();try{await db.exec(schema);for(const f of ['20261221030000_live_enrollment_pilot.sql','20261222010000_owner_live_enrollment.sql','20261222020000_enrollment_fee_waiver.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+f,'utf8'));await db.exec(`insert into enrollment_pilot_offers(id,student_id,ticket_type_id,access_token,state,session_id,enrollment_fee_jpy,amount_jpy) values('${offer}','${policy.OWNER_PILOT_STUDENT}','${policy.PILOT_TICKET_TYPE}','${'d'.repeat(64)}','pending','cs_live_owner',0,4000);select fulfill_enrollment_pilot('${offer}','cs_live_owner',now())`);const before=(await db.query('select * from enrollment_pilot_offers')).rows;await db.exec(fs.readFileSync('supabase/migrations/20261223010000_student_enrollment_terms.sql','utf8'));assert.deepEqual((await db.query('select * from enrollment_pilot_offers')).rows,before)}finally{await db.close()}
});
