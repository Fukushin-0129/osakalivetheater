const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const migration = fs.readFileSync('supabase/migrations/20261213000000_atomic_attendance_tickets.sql','utf8')
const sid = '00000000-0000-0000-0000-000000000001'
const tid = '00000000-0000-0000-0000-000000000002'
const card = '00000000-0000-0000-0000-000000000003'
const lid = '00000000-0000-0000-0000-000000000004'
const schema = `
create role anon; create role authenticated; create role service_role;
create schema auth;
create function auth.role() returns text language sql as $$ select current_setting('request.jwt.claim.role',true) $$;
create function public.is_staff() returns boolean language sql as $$ select coalesce(current_setting('app.staff',true),'true')='true' $$;
create table students(id uuid primary key,name text);
create table lessons(id uuid primary key,scheduled_at timestamptz not null);
create table ticket_types(id uuid primary key,name text,total_count int,valid_days int,price int);
create table student_tickets(id uuid primary key default gen_random_uuid(),student_id uuid,ticket_type_id uuid,purchased_at date,expires_at date,total_count int,used_count int);
create table student_subscriptions(student_id uuid,status text,start_date date,end_date date);
create table student_payments(id uuid primary key default gen_random_uuid(),student_id uuid,amount int,payment_date date,payment_type text,reference_id uuid,status text,notes text);
create table attendance(id uuid primary key default gen_random_uuid(),student_id uuid,lesson_id uuid,status text,ticket_used boolean default false,notes text,unique(lesson_id,student_id));
insert into students values('${sid}','fixture');
insert into lessons values('${lid}','2026-12-13 19:00:00+00');
insert into ticket_types values('${tid}','4回チケット',4,180,4000);
insert into student_tickets values('${card}','${sid}','${tid}','2026-11-25','2027-05-24',4,0);
`
async function run(fn, before = '') {
 const db = new PGlite()
 try { await db.exec(schema + before); await db.exec(migration); await fn(db) } finally { await db.close() }
}
async function row(db,sql) { return (await db.query(sql)).rows[0] }
const present = `insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','present') on conflict(lesson_id,student_id) do update set status=excluded.status;`
const used = db => row(db,`select used_count from student_tickets where id='${card}'`)

test('attendance, usage receipt and ticket counter commit together; repeats and late status do not double charge', () => run(async db => {
 await db.exec(present); assert.equal((await used(db)).used_count,1)
 assert.equal((await row(db,'select ticket_used from attendance')).ticket_used,true)
 assert.equal((await row(db,'select state from attendance_ticket_usage')).state,'charged')
 await db.exec(present); await db.exec("update attendance set status='late'; update attendance set notes='memo';")
 assert.equal((await used(db)).used_count,1)
}))
test('cancellation and deletion refund exactly once; reinsert consumes once', () => run(async db => {
 await db.exec(present); await db.exec("update attendance set status='absent';")
 assert.equal((await used(db)).used_count,0)
 await db.exec("update attendance set status='absent'; delete from attendance;")
 assert.equal((await used(db)).used_count,0)
 await db.exec(present); assert.equal((await used(db)).used_count,1)
 await db.exec('delete from attendance;'); assert.equal((await used(db)).used_count,0)
}))
test('final stamp issues one renewal and pending payment; cancel/reapply does not issue twice', () => run(async db => {
 await db.exec(`update student_tickets set used_count=3;`); await db.exec(present)
 assert.equal((await used(db)).used_count,4)
 assert.equal((await row(db,'select count(*)::int as n from student_tickets')).n,2)
 assert.equal((await row(db,"select count(*)::int as n from student_payments where status='pending'")).n,1)
 await db.exec("update attendance set status='absent';"); await db.exec(present)
 assert.equal((await used(db)).used_count,4)
 assert.equal((await row(db,'select count(*)::int as n from student_payments')).n,1)
}))
test('payment/renewal failure rolls back attendance, ticket decrement and new card', () => run(async db => {
 await db.exec(`update student_tickets set used_count=3; create function fail_payment() returns trigger language plpgsql as $$ begin raise exception 'injected payment failure'; end $$; create trigger test_failure before insert on student_payments for each row execute function fail_payment();`)
 await assert.rejects(db.exec(present), /injected payment failure/)
 assert.equal((await used(db)).used_count,3)
 assert.equal((await row(db,'select count(*)::int as n from attendance')).n,0)
 assert.equal((await row(db,'select count(*)::int as n from student_tickets')).n,1)
 assert.equal((await row(db,'select count(*)::int as n from attendance_ticket_usage')).n,0)
}))
test('historical lesson uses ticket valid on lesson date, excludes future purchase and uses earliest expiry', () => run(async db => {
 await db.exec(`update student_tickets set expires_at='2026-12-13'; insert into student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count) values('${sid}','${tid}','2026-12-14','2026-12-20',4,0);`)
 await db.exec(present); assert.equal((await used(db)).used_count,1)
}))
test('subscriptions and students without tickets still record attendance without consuming', () => run(async db => {
 await db.exec(`insert into student_subscriptions values('${sid}','active','2026-12-01',null);`)
 await db.exec(present); assert.equal((await used(db)).used_count,0)
 assert.equal((await row(db,'select state from attendance_ticket_usage')).state,'subscription')
 await db.exec('delete from attendance; delete from student_subscriptions; delete from student_tickets;')
 await db.exec(present); assert.equal((await row(db,'select state from attendance_ticket_usage')).state,'no_ticket')
}))
test('migration and later edits never guess or alter historical consumption', () => run(async db => {
 assert.equal((await used(db)).used_count,2)
 await db.exec("update attendance set status='absent'; delete from attendance;"); await db.exec(present)
 assert.equal((await used(db)).used_count,2)
 assert.equal((await row(db,'select state from attendance_ticket_usage')).state,'legacy')
},`update student_tickets set used_count=2; ${present}`))
test('nonstaff settlement and old two-step counter writes are rejected', () => run(async db => {
 await db.exec("set request.jwt.claim.role='authenticated'; set app.staff='false';")
 await assert.rejects(db.exec(present),/管理者/)
 await db.exec("set app.staff='true';")
 await db.exec(present); assert.equal((await used(db)).used_count,1)
 await assert.rejects(db.exec('update student_tickets set used_count=2;'),/出席と同時/)
 assert.equal((await used(db)).used_count,1)
}))


test('ignored reservation insert cannot refund an existing present attendance', () => run(async db => {
 await db.exec(present)
 await db.exec(`insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','reserved') on conflict(lesson_id,student_id) do nothing;`)
 assert.equal((await used(db)).used_count,1)
 assert.equal((await row(db,'select status from attendance')).status,'present')
}))
test('a failed bulk write rolls all students back together', () => run(async db => {
 const other='00000000-0000-0000-0000-000000000009'
 await db.exec(`insert into students values('${other}','second'); insert into student_tickets(student_id,ticket_type_id,purchased_at,expires_at,total_count,used_count) values('${other}','${tid}','2026-11-25','2027-05-24',4,3); create function fail_payment() returns trigger language plpgsql as $$ begin raise exception 'injected bulk failure'; end $$; create trigger test_failure before insert on student_payments for each row execute function fail_payment();`)
 await assert.rejects(db.exec(`insert into attendance(student_id,lesson_id,status) values('${sid}','${lid}','present'),('${other}','${lid}','present');`),/injected bulk failure/)
 assert.equal((await used(db)).used_count,0)
 assert.equal((await row(db,'select count(*)::int as n from attendance')).n,0)
}))
