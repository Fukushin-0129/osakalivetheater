const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
const out={};new Function('exports',ts.transpileModule(fs.readFileSync('src/lib/finance-categories.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(out);
assert.deepEqual(out.summarizeFinanceCategories([{type:'income',category:'出演収入',amount:10000},{type:'income',category:'出演収入',amount:5000},{type:'expense',category:'出演収入',amount:3000}]).map(x=>[x.type,x.category,x.amount]),[['income','出演収入',15000],['expense','出演収入',3000]]);
(async()=>{const db=new PGlite();try{
await db.exec(`create role authenticated; create schema auth; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated; create table profiles(id uuid primary key,role text); grant select on profiles to authenticated; insert into profiles values('00000000-0000-0000-0000-000000000001','admin'),('00000000-0000-0000-0000-000000000002','student'); create table transactions(type text,category text,amount int); insert into transactions values('income','旧出演収入',1000),('expense','独自経費',500);`);
const before=(await db.query('select * from transactions')).rows;
const migration=fs.readFileSync('supabase/migrations/20261216020000_transaction_categories.sql','utf8');await db.exec(migration);await db.exec(migration);
assert.equal((await db.query('select count(*)::int as n from transaction_categories')).rows[0].n,16);
await db.exec(`set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002'`);
assert.equal((await db.query('select * from transaction_categories')).rows.length,0);
await assert.rejects(db.exec("insert into transaction_categories(type,name) values('income','不正追加')"));
await db.exec(`set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001'`);
await db.exec("insert into transaction_categories(type,name) values('income','出演収入')");
await assert.rejects(db.exec("insert into transaction_categories(type,name) values('income','出演収入')"));
await db.exec("update transaction_categories set name='出演料',is_active=false where name='出演収入'");
await db.exec('reset role');assert.deepEqual((await db.query('select * from transactions')).rows,before);
console.log('PASS: custom income classified correctly; same names separated by income/expense; admin-only access; duplicate rejected; rename/hide leave historical ledger unchanged');
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
