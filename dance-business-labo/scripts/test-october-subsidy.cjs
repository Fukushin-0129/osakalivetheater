const fs=require('node:fs'),assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const sid='4f59130f-c3fa-4c84-b56a-4fc7e863d5f2',card='7a1e40f5-fb14-49b3-90d8-5a1db284a032';
const migration=fs.readFileSync('supabase/migrations/20261216010000_reconcile_yamamoto_october_subsidy.sql','utf8');
async function setup(){const db=new PGlite();await db.exec(`
create table students(id uuid primary key,name text);
create table student_tickets(id uuid primary key,student_id uuid,purchased_at date,total_count int,used_count int);
create table student_payments(id uuid primary key,student_id uuid,amount numeric,payment_date date,payment_type text,reference_id uuid,status text,subsidy_amount numeric,subsidy_received boolean,subsidy_received_date date,notes text);
create table transactions(id uuid primary key,student_id uuid,transaction_date date,type text,category text,amount numeric,description text);
insert into students values('${sid}','山本 琉翔');
insert into student_tickets values('${card}','${sid}','2026-10-16',4,4);
insert into transactions values('00000000-0000-0000-0000-000000000001',null,'2026-08-28','income','other',123,'Existing sale');`);return db;}
(async()=>{
 let db=await setup();
 try{
 const before=(await db.query('select * from student_tickets')).rows;
 await db.exec(migration);await db.exec(migration);
 const p=(await db.query("select *,payment_date::text as pd,subsidy_received_date::text as rd from student_payments")).rows;
 assert.equal(p.length,1);assert.equal(p[0].reference_id,card);assert.equal(Number(p[0].amount),4000);assert.equal(Number(p[0].subsidy_amount),4000);assert.equal(p[0].subsidy_received,true);assert.equal(p[0].pd,'2026-10-16');assert.equal(p[0].rd,'2026-11-30');
 assert.equal((await db.query('select * from transactions')).rows.length,2);
 assert.deepEqual((await db.query('select * from student_tickets')).rows,before);
 }finally{await db.close();}
 for(const conflict of ["insert into transactions values('00000000-0000-0000-0000-000000000002',null,'2026-10-16','income','other',4000,'Unlinked sale')",`insert into student_payments(id,student_id,payment_date) values('00000000-0000-0000-0000-000000000003','${sid}','2026-10-16')`,"update student_tickets set used_count=3"]){
 db=await setup();try{await db.exec(conflict);await assert.rejects(db.exec(migration));await db.exec('rollback');assert.equal((await db.query("select * from student_payments where id='8be315ff-697d-51d1-97dc-18545535691d'")).rows.length,0);}finally{await db.close();}
 }
 console.log('PASS: October payment/sale restored once, receipt date correct, card/balance unchanged, duplicates and changed baseline rejected');
})().catch(e=>{console.error(e);process.exitCode=1});
