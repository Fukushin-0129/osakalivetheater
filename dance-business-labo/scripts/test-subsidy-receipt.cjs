const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const { PGlite } = require('@electric-sql/pglite');
const code = ts.transpileModule(fs.readFileSync('src/lib/subsidy-receipt.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exportsObject = {};
new Function('exports', code)(exportsObject);
const patch = exportsObject.subsidyReceiptPatch;
const waiting = { amount: 4000, subsidy_amount: 4000, subsidy_received: false, subsidy_received_date: null };
const today = '2026-12-16';
assert.throws(() => patch(waiting, { subsidy_received: true }, today), /入金日/);
for (const date of ['', null, '2026-02-30', '2026/10/30', 'bad', '2026-12-17']) {
  assert.throws(() => patch(waiting, { subsidy_received: true, subsidy_received_date: date }, today));
}
const received = patch(waiting, { subsidy_received: true, subsidy_received_date: '2026-10-30' }, today);
assert.equal(received.subsidy_received_date, '2026-10-30');
assert.equal(patch(waiting, { subsidy_received: true, subsidy_received_date: today }, today).subsidy_received, true);
assert.equal(patch(waiting, { subsidy_received: true, subsidy_received_date: '2024-02-29' }, today).subsidy_received, true);
assert.deepEqual(patch({ ...waiting, ...received }, { subsidy_received: false }, today), { subsidy_amount: 4000, subsidy_received: false, subsidy_received_date: null });
assert.equal(patch({ ...waiting, ...received }, { subsidy_amount: 0 }, today).subsidy_received_date, null);
assert.equal(patch({ ...waiting, subsidy_received: true }, { subsidy_amount: 4000 }, today).subsidy_received_date, null);
assert.throws(() => patch(waiting, { subsidy_amount: 5000 }, today));
assert.throws(() => patch(waiting, { subsidy_received: 'true' }, today));
assert.deepEqual(patch(waiting, { notes: 'unrelated edit' }, today), {});
(async () => {
 const writes = [];
 const client = { from(table) {
   assert.equal(table, 'student_payments', 'receipt updates must not access transactions');
   const chain = {
     select() { return chain; }, eq() { return chain; },
     async single() { return { data: { id: 'payment', ...waiting, students: { name: 'Test student' } } }; },
     update(values) { return { eq() { return { async select() { writes.push(values); return { data: [{ id: 'payment', ...waiting, ...values }] }; } }; } }; },
   };
   return chain;
 } };
 const routeModule = { exports: {} };
 const routeCode = ts.transpileModule(fs.readFileSync('src/app/api/dashboard/payments/[id]/route.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
 const routeRequire = name => {
   if (name === '@/lib/supabase/server') return { createClient: async () => client };
   if (name === '@/lib/supabase/require-staff') return { requireStaff: async () => null };
   if (name === '@/lib/subsidy-receipt') return exportsObject;
   if (name === 'next/server') return { NextResponse: { json: (body, options = {}) => ({ body, status: options.status ?? 200 }) } };
   throw new Error('Unexpected route import: ' + name);
 };
 new Function('require', 'module', 'exports', routeCode)(routeRequire, routeModule, routeModule.exports);
 const response = await routeModule.exports.PUT({ json: async () => ({ subsidy_received: true, subsidy_received_date: '2026-09-30' }) }, { params: Promise.resolve({ id: 'payment' }) });
 assert.equal(response.status, 200);
 assert.equal(response.body.data.subsidy_received_date, '2026-09-30');
 assert.equal(writes.length, 1);
 const invalidResponse = await routeModule.exports.PUT({ json: async () => ({ subsidy_received: true, subsidy_received_date: '2026-02-30' }) }, { params: Promise.resolve({ id: 'payment' }) });
 assert.equal(invalidResponse.status, 400);
 assert.equal(writes.length, 1);
 const db = new PGlite();
 try {
  await db.exec(`create table student_payments(id int primary key,amount numeric,subsidy_amount numeric,subsidy_received boolean,payment_date date); insert into student_payments values(1,4000,4000,true,'2026-09-16'),(2,4000,4000,false,'2026-08-28'); create table transactions(id int,amount numeric,transaction_date date); insert into transactions values(1,4000,'2026-09-16');`);
  const migration = fs.readFileSync('supabase/migrations/20261216000000_subsidy_received_date.sql', 'utf8');
  await db.exec(migration); await db.exec(migration);
  const legacy = (await db.query('select * from student_payments where id=1')).rows[0];
  assert.equal(legacy.subsidy_received, true); assert.equal(legacy.subsidy_received_date, null);
  const beforeLedger = (await db.query('select * from transactions')).rows;
  await db.exec("update student_payments set subsidy_received_date='2026-10-30' where id=1");
  assert.equal((await db.query("select subsidy_received_date::text as d,payment_date::text as p from student_payments where id=1")).rows[0].d, '2026-10-30');
  assert.equal((await db.query("select payment_date::text as p from student_payments where id=1")).rows[0].p, '2026-09-16');
  await assert.rejects(db.exec("update student_payments set subsidy_received_date='2026-09-30' where id=2"));
  await db.exec("update student_payments set subsidy_received=true,subsidy_received_date='2026-09-30' where id=2");
  assert.deepEqual((await db.query('select * from transactions')).rows, beforeLedger);
  console.log('PASS: receipt dates required, valid calendar/past dates, corrections/cancel, legacy unknown dates, repeat migration and unchanged revenue/payment dates');
 } finally { await db.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
