const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const {PGlite}=require('@electric-sql/pglite')
const source=fs.readFileSync('scripts/test-attendance-tickets.cjs','utf8')
const schema=source.match(/const schema = \`([\s\S]*?)\`\nasync function run/)[1]
const ids={sid:'00000000-0000-0000-0000-000000000001',tid:'00000000-0000-0000-0000-000000000002',card:'00000000-0000-0000-0000-000000000003',lid:'00000000-0000-0000-0000-000000000004'}
const fixture=schema.replace(/\$\{(sid|tid|card|lid)\}/g,(_,k)=>ids[k])
async function run(fn) {const db=new PGlite();try{
 await db.exec(fixture+"alter table students add column cycle_free_trial_date date; alter table attendance add constraint attendance_status_check check(status in ('present','absent','late','cancelled','substituted'));")
 await db.exec(fs.readFileSync('supabase/migrations/20261213000000_atomic_attendance_tickets.sql','utf8'))
 await db.exec(fs.readFileSync('supabase/migrations/20261219000000_attendance_participation_type.sql','utf8'))
 await fn(db)
}finally{await db.close()}}
const use=db=>db.query("select used_count from student_tickets where id='"+ids.card+"'").then(r=>r.rows[0].used_count)
const insert=type=>"insert into attendance(student_id,lesson_id,status,participation_type) values('"+ids.sid+"','"+ids.lid+"','present',"+(type?"'"+type+"'":"null")+");"
test('mixed normal and trial attendees at same lesson settle independently',()=>run(async db=>{
 const second='00000000-0000-0000-0000-000000000009'
 await db.exec("insert into students(id,name) values('"+second+"','trial'); insert into student_tickets(student_id,ticket_type_id,purchased_at,total_count,used_count) values('"+second+"','"+ids.tid+"','2026-11-01',4,0);")
 await db.exec(insert('regular')+"insert into attendance(student_id,lesson_id,status,participation_type) values('"+second+"','"+ids.lid+"','present','trial');")
 assert.equal(await use(db),1)
 assert.equal((await db.query("select used_count from student_tickets where student_id='"+second+"'")).rows[0].used_count,0)
}))
test('trial stays uncharged through repeated saves and late status; does not generate purchase',()=>run(async db=>{
 await db.exec("update student_tickets set used_count=3;"+insert('trial')+"update attendance set status='late'; update attendance set participation_type='trial';")
 assert.equal(await use(db),3);assert.equal((await db.query('select count(*)::int as n from student_payments')).rows[0].n,0)
 assert.equal((await db.query('select ticket_used from attendance')).rows[0].ticket_used,false)
}))
test('normal to trial refunds exact usage once; changing back charges once',()=>run(async db=>{
 await db.exec(insert('regular'));assert.equal(await use(db),1)
 await db.exec("update attendance set participation_type='trial'; update attendance set participation_type='trial';");assert.equal(await use(db),0)
 await db.exec("update attendance set participation_type='regular'; update attendance set status='late';");assert.equal(await use(db),1)
}))
test('old clients retain trial classification on status upsert and QR-style calls',()=>run(async db=>{
 await db.exec(insert('trial'))
 await db.exec("insert into attendance(student_id,lesson_id,status) values('"+ids.sid+"','"+ids.lid+"','present') on conflict(lesson_id,student_id) do update set status=excluded.status;")
 assert.equal(await use(db),0)
 assert.equal((await db.query('select participation_type from attendance')).rows[0].participation_type,'trial')
}))
test('confirmed historical trial fallback works; explicit normal overrides date',()=>run(async db=>{
 await db.exec("update students set cycle_free_trial_date='2026-12-13';"+insert(null))
 assert.equal(await use(db),0)
 await db.exec("update attendance set participation_type='regular';");assert.equal(await use(db),1)
}))
test('select participation before attendance saves reservation without stamp; later trial attendance stays uncharged',()=>run(async db=>{
 await db.exec("insert into attendance(student_id,lesson_id,status,participation_type) values('"+ids.sid+"','"+ids.lid+"','reserved','trial');")
 assert.equal(await use(db),0)
 await db.exec("update attendance set status='present';");assert.equal(await use(db),0)
}))
test('invalid participation rolls back; nonstaff cannot reclassify present attendance',()=>run(async db=>{
 await db.exec(insert('regular'))
 await assert.rejects(db.exec("update attendance set participation_type='invalid';"))
 await db.exec("set request.jwt.claim.role='authenticated';set app.staff='false';")
 await assert.rejects(db.exec("update attendance set participation_type='trial';"),/管理者/)
 assert.equal(await use(db),1)
}))
test('portal stamp classification: explicit choice wins and legacy fallback remains',()=>{
 const module={exports:{}}
 new Function('module','exports',ts.transpileModule(fs.readFileSync('src/lib/attendance-participation.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(module,module.exports)
 const f=module.exports.participationType
 assert.equal(f('trial','2026-12-18',null),'trial')
 assert.equal(f('regular','2026-12-18','2026-12-18'),'regular')
 assert.equal(f(null,'2026-12-18','2026-12-18'),'trial')
 assert.equal(f(null,'2026-12-19','2026-12-18'),'regular')
 assert.equal(f(undefined,undefined,null),'regular')
})
