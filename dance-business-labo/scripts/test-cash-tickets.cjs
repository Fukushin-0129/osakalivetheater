const fs=require('fs'),assert=require('assert/strict');
const b=process.cwd();
const {PGlite}=require('@electric-sql/pglite');
const src=fs.readFileSync(b+'/scripts/test-attendance-tickets.cjs','utf8');
const ids={sid:'00000000-0000-0000-0000-000000000001',tid:'00000000-0000-0000-0000-000000000002',card:'00000000-0000-0000-0000-000000000003',lid:'00000000-0000-0000-0000-000000000004'};
let schema=src.split('const schema = `')[1].split('`\nasync function run')[0].replace(/\$\{(sid|tid|card|lid)\}/g,(_,k)=>ids[k]);
schema+='create table transactions(id uuid primary key default gen_random_uuid(),transaction_date date,type text,category text,amount integer,description text,student_id uuid); alter table student_payments add column updated_at timestamptz;';
async function fresh(fn){let db=new PGlite();try{await db.exec(schema);await db.exec(fs.readFileSync(b+'/supabase/migrations/20261213000000_atomic_attendance_tickets.sql','utf8'));await db.exec(fs.readFileSync(b+'/supabase/migrations/20261214000000_cash_ticket_purchases.sql','utf8'));await db.exec(fs.readFileSync(b+'/supabase/migrations/20261214010000_cash_ticket_purchase_day.sql','utf8'));await fn(db);}finally{await db.close();}}
const sid=ids.sid,tid=ids.tid,lid=ids.lid;
const call=(request='10000000-0000-0000-0000-000000000001', extra='')=>`select receive_cash_ticket('${request}','${sid}','2026-12-13','${tid}',4,4000${extra});`;
async function counters(db){return (await db.query('select (select count(*) from student_tickets)::int cards,(select count(*) from student_payments)::int payments,(select count(*) from transactions)::int sales')).rows[0];}
(async()=>{
await fresh(async db=>{
 await db.exec(call()); assert.deepEqual(await counters(db),{cards:2,payments:1,sales:1});
 await db.exec(call()); assert.deepEqual(await counters(db),{cards:2,payments:1,sales:1});
 await assert.rejects(db.exec(call().replace(',4,4000',',4,5000')),/保存済み/);
 await db.exec(`update student_tickets set used_count=4 where id='${ids.card}';insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','present');`);
 assert.equal((await db.query(`select used_count from student_tickets where id<>'${ids.card}'`)).rows[0].used_count,1);
 await db.exec(`update attendance set status='absent';`);
 assert.equal((await db.query(`select used_count from student_tickets where id<>'${ids.card}'`)).rows[0].used_count,0);
 await db.exec(`update attendance set status='present'; insert into lessons values ('20000000-0000-0000-0000-000000000001','2026-12-14 19:00+00'),('20000000-0000-0000-0000-000000000002','2026-12-15 19:00+00'),('20000000-0000-0000-0000-000000000003','2026-12-16 19:00+00');insert into attendance(student_id,lesson_id,status) select '${sid}',id,'present' from lessons where id::text like '20000000%';`);
 assert.deepEqual(await counters(db),{cards:3,payments:2,sales:1});
 const pending=(await db.query("select id from student_payments where status='pending'")).rows[0].id;
 await db.exec(`select receive_cash_ticket('30000000-0000-0000-0000-000000000001','${sid}','2026-12-16',null,null,null,'${pending}');`);
 assert.deepEqual(await counters(db),{cards:3,payments:2,sales:2});
 console.log('PASS new cash ticket: retry, attendance, refund, 4th-use renewal, cash confirmation without extra card');
});
await fresh(async db=>{
 await db.exec(`insert into student_payments(student_id,amount,payment_date,payment_type,reference_id,status) values('${sid}',4000,'2026-11-25','ticket_purchase','${ids.card}','pending');`);
 const pay=(await db.query('select id from student_payments')).rows[0].id;
 await assert.rejects(db.exec(call()),/入金確認待ち/);
 const confirm=r=>`select receive_cash_ticket('${r}','${sid}','2026-12-13',null,null,null,'${pay}');`;
 await db.exec(confirm('10000000-0000-0000-0000-000000000001'));
 await db.exec(confirm('10000000-0000-0000-0000-000000000002'));
 assert.deepEqual(await counters(db),{cards:1,payments:1,sales:1});
 assert.equal((await db.query('select used_count from student_tickets')).rows[0].used_count,0);
 console.log('PASS pending renewal: no extra card, one sale, counter unchanged, repeated confirmation safe');
});
await fresh(async db=>{
 await db.exec("create function fail_sale() returns trigger language plpgsql as $$begin raise exception 'injected sale failure';end$$;create trigger fail_sale before insert on transactions for each row execute function fail_sale();");
 await assert.rejects(db.exec(call()),/injected sale failure/);
 assert.deepEqual(await counters(db),{cards:1,payments:0,sales:0});
 assert.equal((await db.query('select count(*)::int n from cash_ticket_receipts')).rows[0].n,0);
 console.log('PASS sale failure rolls back card, payment, and request');
});
await fresh(async db=>{
 await db.exec("set app.staff='false';");await assert.rejects(db.exec(call()),/管理者/);
 assert.deepEqual(await counters(db),{cards:1,payments:0,sales:0});console.log('PASS student cannot receive cash');
});
await fresh(async db=>{
 await db.exec(`delete from student_tickets;insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','present');`);
 await db.exec(call());
 const used=async()=> (await db.query('select used_count from student_tickets')).rows[0].used_count;
 assert.equal(await used(),1);await db.exec(call());assert.equal(await used(),1);
 await db.exec("update attendance set status='absent';");assert.equal(await used(),0);
 await db.exec("update attendance set status='present';");assert.equal(await used(),1);
 console.log('PASS attendance before cash purchase consumes first use once and supports refund');
});
await fresh(async db=>{
 await db.exec(`delete from student_tickets;insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','late');update attendance_ticket_usage set state='legacy';`);
 await db.exec(call());assert.equal((await db.query('select used_count from student_tickets')).rows[0].used_count,1);
 assert.equal((await db.query('select state from attendance_ticket_usage')).rows[0].state,'charged');
 console.log('PASS first registered card reconciles same-day legacy late attendance');
});
await fresh(async db=>{
 await db.exec(`insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','present');update attendance_ticket_usage set state='legacy',ticket_id=null;update attendance set ticket_used=false;`);
 await db.exec(call());assert.equal((await db.query(`select used_count from student_tickets where id<>'${ids.card}'`)).rows[0].used_count,0);
 console.log('PASS existing historical cards are not guessed or charged again');
});
})().catch(e=>{console.error(e);process.exitCode=1});
