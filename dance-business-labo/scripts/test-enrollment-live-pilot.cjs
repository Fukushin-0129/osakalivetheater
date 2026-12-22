const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
function load(p){const m={exports:{}};new Function('require','module','exports',ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(require,m,m.exports);return m.exports}
const p=load('src/lib/enrollment-pilot-policy.ts');
const offer={id:'10000000-0000-0000-0000-000000000001',student_id:p.PILOT_STUDENT,customer_id:'cus_pilot'};
const receipt={id:'cs_live_valid',livemode:true,mode:'payment',currency:'jpy',amount_subtotal:10000,amount_total:9000,total_details:{amount_discount:1000,amount_tax:0,amount_shipping:0},customer:'cus_pilot',metadata:{kind:p.PILOT_KIND,offer_id:offer.id,student_id:p.PILOT_STUDENT}};
test('only exact 9000 JPY live receipt for configured customer and student qualifies',()=>{assert.equal(p.validPilotReceipt(receipt,offer),true);for(const patch of [{id:'cs_test_any'},{livemode:false},{currency:'usd'},{amount_total:10000},{amount_subtotal:9000},{customer:'cus_foreign'},{total_details:{amount_discount:0,amount_tax:0,amount_shipping:0}},{metadata:{...receipt.metadata,offer_id:'other'}}])assert.equal(p.validPilotReceipt({...receipt,...patch},offer),false);assert.equal(p.validPilotReceipt(receipt,{...offer,student_id:'other'}),false)});
const schema=`create role anon;create role authenticated;create role service_role;
create table students(id uuid primary key,name text);
create table ticket_types(id uuid primary key,price integer,total_count integer,valid_days integer);
create table student_tickets(id uuid primary key default gen_random_uuid(),student_id uuid,ticket_type_id uuid,purchased_at date,expires_at date,total_count integer,used_count integer);
create table student_payments(id uuid primary key default gen_random_uuid(),student_id uuid,amount integer,payment_date date,payment_type text,reference_id uuid,status text,notes text);
create table transactions(id uuid primary key default gen_random_uuid(),transaction_date date,type text,category text,amount integer,description text,student_id uuid);
insert into students values('${p.PILOT_STUDENT}','大埜 治代'),('${p.OWNER_PILOT_STUDENT}','福山 隆志');insert into ticket_types values('${p.PILOT_TICKET_TYPE}',5000,4,3650);`;
async function fresh(fn){const db=new PGlite();try{await db.exec(schema);await db.exec(fs.readFileSync('supabase/migrations/20261221030000_live_enrollment_pilot.sql','utf8'));await db.exec(fs.readFileSync('supabase/migrations/20261222010000_owner_live_enrollment.sql','utf8'));await db.exec(fs.readFileSync('supabase/migrations/20261222020000_enrollment_fee_waiver.sql','utf8'));await db.exec(`insert into enrollment_pilot_offers(id,student_id,ticket_type_id,access_token,state,session_id) values('${offer.id}','${p.PILOT_STUDENT}','${p.PILOT_TICKET_TYPE}','${'a'.repeat(64)}','pending','cs_live_valid');`);await fn(db)}finally{await db.close()}}
const fulfill=`select fulfill_enrollment_pilot('${offer.id}','cs_live_valid','2026-12-22T00:05:00+09:00')`;
async function counts(db){return (await db.query('select (select count(*)::int from student_tickets) tickets,(select count(*)::int from student_payments) payments,(select count(*)::int from transactions) transactions')).rows[0]}
test('paid fulfillment creates 4-use card, fee 5000 and ticket 4000 once, including concurrent retries',()=>fresh(async db=>{await db.exec(fulfill);await Promise.all([db.exec(fulfill),db.exec(fulfill)]);assert.deepEqual(await counts(db),{tickets:1,payments:2,transactions:2});assert.deepEqual((await db.query('select total_count,used_count,purchased_at::text from student_tickets')).rows[0],{total_count:4,used_count:0,purchased_at:'2026-12-22'});const amounts=(await db.query('select category,amount from transactions order by amount')).rows;assert.deepEqual(amounts,[{category:'チケット販売',amount:4000},{category:'入会金',amount:5000}]);assert.equal((await db.query("select state,discount_jpy from enrollment_pilot_offers")).rows[0].state,'paid')}));
test('unpaid setup, sandbox session, unrelated session and nonparticipant cannot issue tickets',()=>fresh(async db=>{assert.deepEqual(await counts(db),{tickets:0,payments:0,transactions:0});for(const sid of ['cs_test_valid','cs_live_other'])await assert.rejects(db.exec(fulfill.replace('cs_live_valid',sid)),/Invalid paid session/);await assert.rejects(db.exec(`insert into enrollment_pilot_offers(student_id,ticket_type_id,access_token) values('00000000-0000-0000-0000-000000000099','${p.PILOT_TICKET_TYPE}','${'b'.repeat(64)}')`));assert.deepEqual(await counts(db),{tickets:0,payments:0,transactions:0});await db.exec("update enrollment_pilot_offers set state='ready'");await assert.rejects(db.exec(fulfill),/Invalid order state/)}));
test('ledger failure rolls back every card/payment and retry then succeeds',()=>fresh(async db=>{await db.exec("create function fail_sale() returns trigger language plpgsql as $$begin raise exception 'injected failure';end$$;create trigger fail_sale before insert on transactions for each row execute function fail_sale();");await assert.rejects(db.exec(fulfill),/injected failure/);assert.deepEqual(await counts(db),{tickets:0,payments:0,transactions:0});assert.equal((await db.query('select state from enrollment_pilot_offers')).rows[0].state,'pending');await db.exec('drop trigger fail_sale on transactions');await db.exec(fulfill);assert.deepEqual(await counts(db),{tickets:1,payments:2,transactions:2})}));


test('owner and Ohno receipts, customers and promo codes cannot cross',()=>{
 const owner={...offer,id:'10000000-0000-0000-0000-000000000002',student_id:p.OWNER_PILOT_STUDENT,customer_id:'cus_owner'};
 const paid={...receipt,customer:'cus_owner',metadata:{...receipt.metadata,offer_id:owner.id,student_id:owner.student_id}};
 assert.equal(p.validPilotReceipt(paid,owner),true);
 assert.equal(p.validPilotReceipt(paid,offer),false);
 assert.equal(p.validPilotReceipt(receipt,owner),false);
 assert.notEqual(p.pilotParticipant(owner.student_id).code,p.pilotParticipant(offer.student_id).code);
 assert.equal(p.pilotParticipant('other'),null);
});
test('owner real payment issues only owner card and ledger, preserves Ohno unpaid offer and remains idempotent',()=>fresh(async db=>{
 const id='10000000-0000-0000-0000-000000000002';
 await db.exec(`insert into enrollment_pilot_offers(id,student_id,ticket_type_id,access_token,state,session_id) values('${id}','${p.OWNER_PILOT_STUDENT}','${p.PILOT_TICKET_TYPE}','${'b'.repeat(64)}','pending','cs_live_owner')`);
 const call=`select fulfill_enrollment_pilot('${id}','cs_live_owner',now())`;
 await Promise.all([db.exec(call),db.exec(call)]);
 assert.deepEqual(await counts(db),{tickets:1,payments:2,transactions:2});
 for(const table of ['student_tickets','student_payments','transactions'])assert.deepEqual((await db.query(`select distinct student_id from ${table}`)).rows,[{student_id:p.OWNER_PILOT_STUDENT}]);
 assert.equal((await db.query(`select state from enrollment_pilot_offers where id='${offer.id}'`)).rows[0].state,'pending');
 await assert.rejects(db.exec(`select fulfill_enrollment_pilot('${offer.id}','cs_live_owner',now())`),/Invalid paid session/);
}));

test('admission waiver combines with ticket coupon and rejects mismatched amounts',()=>{
 const o={...offer,enrollment_fee_jpy:0};const paid={...receipt,amount_subtotal:5000,amount_total:4000,metadata:{...receipt.metadata,enrollment_fee_jpy:'0'}};
 assert.deepEqual(p.pilotPricing(o),{fee:0,feeDiscount:5000,ticket:5000,lineDiscount:1000,subtotal:5000,total:4000});
 assert.equal(p.validPilotReceipt(paid,o),true);assert.equal(p.validPilotReceipt(paid,offer),false);assert.equal(p.validPilotReceipt(receipt,o),false);
 assert.equal(p.validPilotReceipt({...paid,metadata:{...paid.metadata,enrollment_fee_jpy:'5000'}},o),false);
 assert.throws(()=>p.pilotPricing({enrollment_fee_jpy:1000}));
});
test('waived admission is retained on offer; only ticket income is issued once, with stale edits and paid edits rejected',()=>fresh(async db=>{
 const owner='10000000-0000-0000-0000-000000000002';
 await db.exec(`insert into enrollment_pilot_offers(id,student_id,ticket_type_id,access_token) values('${owner}','${p.OWNER_PILOT_STUDENT}','${p.PILOT_TICKET_TYPE}','${'b'.repeat(64)}')`);
 const before=(await db.query(`select checkout_attempt from enrollment_pilot_offers where id='${owner}'`)).rows[0].checkout_attempt;
 const config=`select configure_enrollment_pilot_fee('${owner}',0,'${before}',null)`;
 await db.exec(config);await assert.rejects(db.exec(config),/Offer changed/);
 const row=(await db.query(`select enrollment_fee_jpy,amount_jpy,checkout_attempt from enrollment_pilot_offers where id='${owner}'`)).rows[0];assert.equal(row.enrollment_fee_jpy,0);assert.equal(row.amount_jpy,4000);
 await db.exec(`update enrollment_pilot_offers set session_id='cs_live_free',state='pending' where id='${owner}'`);
 const call=`select fulfill_enrollment_pilot('${owner}','cs_live_free',now())`;await Promise.all([db.exec(call),db.exec(call)]);
 assert.deepEqual(await counts(db),{tickets:1,payments:1,transactions:1});
 assert.deepEqual((await db.query('select category,amount from transactions')).rows,[{category:'チケット販売',amount:4000}]);
 const paid=(await db.query(`select enrollment_fee_jpy,fee_payment_id,state from enrollment_pilot_offers where id='${owner}'`)).rows[0];assert.deepEqual(paid,{enrollment_fee_jpy:0,fee_payment_id:null,state:'paid'});
 await assert.rejects(db.exec(`select configure_enrollment_pilot_fee('${owner}',5000,'${row.checkout_attempt}','cs_live_free')`),/Already paid/);
 await db.exec('set role authenticated');await assert.rejects(db.exec(config),/permission denied/);await db.exec('reset role');
 const ohno=(await db.query(`select checkout_attempt from enrollment_pilot_offers where id='${offer.id}'`)).rows[0].checkout_attempt;
 await assert.rejects(db.exec(`select configure_enrollment_pilot_fee('${offer.id}',0,'${ohno}','cs_live_valid')`),/Invalid admission/);
}));
