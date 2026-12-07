'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const postgres=require('postgres');
const {retrieveKnowledge}=require('./trip-knowledge.cjs');

test('query ranks Thai catalogue evidence in an isolated PostgreSQL fixture',async t=>{
 const port=Number(process.env.CMS_TEST_DATABASE_PORT);
 assert.ok(Number.isInteger(port)&&port>0&&port<=65535,'Use only the loopback CI database fixture');
 const pool=postgres(`postgres://cms_test:cms_local_fixture@127.0.0.1:${port}/painaidee_cms_test?sslmode=disable`,{max:1});
 t.after(()=>pool.end({timeout:3}));
 await pool.begin(async sql=>{
  await sql`CREATE TEMP TABLE places (id TEXT PRIMARY KEY,name TEXT,name_local TEXT,province TEXT,category TEXT,
     categories JSONB,tags JSONB,description TEXT,source_url TEXT,verified_at TIMESTAMPTZ,rating NUMERIC) ON COMMIT DROP`;
  await sql`CREATE TEMP TABLE place_candidates (id TEXT,name TEXT) ON COMMIT DROP`;
  await sql`INSERT INTO place_candidates VALUES ('draft','น้ำตกห้ามแสดง')`;
  await sql`INSERT INTO places VALUES
   ('local-waterfall','Mountain Falls','น้ำตกในดอย','เชียงใหม่','Waterfall','[]','[]','น้ำตกในป่า; ค่าเข้า 200 บาท',NULL,NULL,4),
   ('other-waterfall','Krabi Falls','น้ำตกกระบี่','กระบี่','Waterfall','[]','[]','ธรรมชาติ',NULL,NULL,5),
   ('curated-wat-arun','Wat Arun','วัดอรุณราชวราราม','กรุงเทพมหานคร','Temple','[]','[]','วัดริมแม่น้ำ',NULL,NULL,4),
   ('khao-sok','Khao Sok National Park','อุทยานแห่งชาติเขาสก','สุราษฎร์ธานี','Nature','[]','[]','ภูเขาและป่า',NULL,NULL,4)`;
  assert.deepEqual((await retrieveKnowledge(sql,'เชียงใหม่มีน้ำตกที่ไหนบ้าง')).map(p=>[p.id,p.summary]),
   [['local-waterfall','น้ำตกในป่า']]);
  assert.deepEqual((await retrieveKnowledge(sql,'วัดอรุณเปิดกี่โมง')).map(p=>[p.id,p.exact]),[['curated-wat-arun',true]]);
  assert.deepEqual((await retrieveKnowledge(sql,'เขาสกเปิดกี่โมง')).map(p=>[p.id,p.exact]),[['khao-sok',true]]);
  assert.deepEqual((await retrieveKnowledge(sql,'แนะนำที่เที่ยวเชียงใหม่')).map(p=>p.id),['local-waterfall']);
 });
});
