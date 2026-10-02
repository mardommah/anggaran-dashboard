import { expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { app } from './index';
import type { Env } from './types';

function harness() {
  const sqlite = new Database(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  sqlite.exec(readFileSync('migrations/0001_initial.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0002_proposal_catalog.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0003_proposal_images.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0004_realization_requests.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0005_user_profile.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0006_one_open_application.sql','utf8'));
  sqlite.exec(readFileSync('migrations/0007_follow_up_review.sql','utf8'));
  const records = new Map<string,Uint8Array>();
  const db = {
    prepare(sql:string) {
      const query=sqlite.prepare(sql);
      const statement=(values:unknown[]=[])=>({
        bind(...items:unknown[]){return statement(items)},
        async first<T>(){return (query.get(...values as []) || null) as T|null},
        async all(){return {results:query.all(...values as [])}},
        async run(){const result=query.run(...values as []);return {meta:{changes:result.changes}}},
        runSync(){const result=query.run(...values as []);return {meta:{changes:result.changes}}}
      });
      return statement();
    },
    async batch(statements:Array<{runSync:()=>unknown}>){return sqlite.transaction(()=>statements.map(x=>x.runSync()))();}
  };
  const env={DB:db,IMAGES:{input(stream:ReadableStream){return {transform(){return {output(){return {response(){return new Response(stream)}}}}}}}},UPLOADS:{async put(key:string,bytes:Uint8Array){records.set(key,bytes)},async get(key:string){const bytes=records.get(key);return bytes?{body:new Blob([new Uint8Array(bytes)]).stream()}:null},async delete(key:string){records.delete(key)}} ,ADMIN_SETUP_KEY:'setup-test'} as unknown as Env;
  async function call(path:string, method='GET', data?:unknown, cookie='', extra:Record<string,string>={}) {
    const body=data instanceof FormData?data:data===undefined?undefined:JSON.stringify(data);
    const headers={...(data instanceof FormData?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{}),...extra};
    const response=await app.fetch(new Request('http://localhost'+path,{method,headers,body}),env);
    const result=response.headers.get('content-type')?.includes('application/json')?await response.json() as Record<string,any>:null;
    return {status:response.status,result,cookie:response.headers.get('set-cookie')?.split(';')[0]||''};
  }
  return {call,records,sqlite};
}

async function saveProfile(call: ReturnType<typeof harness>['call'], cookie: string, name: string, email: string) {
  expect((await call('/api/me','PATCH',{name,email,pic_phone:'081234567890',position:'PIC',organization_name:name},cookie)).status).toBe(200);
  return (await call('/api/me','GET',undefined,cookie)).result!.entity_id as string;
}
const nextDay = () => new Date(Date.now() + 8 * 60 * 60 * 1000 + 86400000).toISOString().slice(0, 10);
const previousDay = () => new Date(Date.now() + 8 * 60 * 60 * 1000 - 86400000).toISOString().slice(0, 10);

test('alur lengkap: admin, akses, revisi, bukti, realisasi, dashboard', async () => {
  const {call,sqlite}=harness();
  expect((await call('/api/me')).status).toBe(401);
  expect((await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'salah'})).status).toBe(403);
  expect((await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'})).status).toBe(201);
  expect((await call('/api/setup','POST',{email:'other@example.test',name:'Other',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'})).status).toBe(409);
  expect((await call('/api/login','POST',{email:'admin@example.test',password:'salah'})).status).toBe(401);
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  expect(admin).toStartWith('session=');
  expect((await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1'},admin)).status).toBe(400);
  expect((await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin)).status).toBe(201);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  expect((await call('/api/users','GET',undefined,user)).status).toBe(403);
  const entity=await saveProfile(call,user,'PT Contoh','user@example.test');
  const id=(await call('/api/applications','POST',{entity_id:entity,proposal_received_at:'2026-10-02'},user)).result!.id;
  expect((await call('/api/applications/'+id+'/submit','POST',undefined,user)).status).toBe(400);
  const fakeImage=new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'bukti.jpg',{type:'image/jpeg'});
  const form=new FormData();form.append('file',fakeImage);
  const proof=new FormData();proof.append('file',fakeImage);
  expect((await call('/api/applications/'+id+'/attachments','POST',form,user,{'x-attachment-purpose':'proposal'})).status).toBe(201);
  expect((await call('/api/applications/'+id+'/submit','POST',undefined,user)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/submit','POST',undefined,user)).status).toBe(409);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'rejected',reason:'tidak'},user)).status).toBe(403);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'revision_requested',reason:''},admin)).status).toBe(400);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'revision_requested',reason:'Perbaiki dokumen'},admin)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/resubmit','POST',undefined,user)).status).toBe(400);
  const revision=new FormData();revision.append('file',fakeImage);
  expect((await call('/api/applications/'+id+'/attachments','POST',revision,user,{'x-attachment-purpose':'revisi'})).status).toBe(201);
  expect((await call('/api/applications/'+id+'/resubmit','POST',undefined,user)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(409);
  expect((await call('/api/applications/'+id+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Dihubungi',due_on:nextDay()},admin)).status).toBe(201);
  expect((await call('/api/applications/'+id+'/attachments','POST',proof, user, {'x-attachment-purpose':'follow_up_1'})).status).toBe(201);
  expect((await call('/api/applications/'+id+'/follow-ups/1/review','POST',{decision:'approved'},admin)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/realizations','POST',{amount_idr:1000000,occurred_at:'2026-10-02'},admin)).status).toBe(400);
  expect((await call('/api/applications/'+id+'/attachments','POST',proof,admin,{'x-attachment-purpose':'realisasi'})).status).toBe(201);
  expect((await call('/api/applications/'+id+'/realizations','POST',{amount_idr:1000000,occurred_at:'2026-10-02'},admin)).status).toBe(201);
  const listed=(await call('/api/applications','GET',undefined,admin)).result as unknown as Array<{id:string;realized_amount_idr:number|null}>;
  expect(listed.find((item)=>item.id===id)?.realized_amount_idr).toBe(1000000);
  expect((await call('/api/applications/'+id+'/realizations','POST',{amount_idr:1000000,occurred_at:'2026-10-02'},admin)).status).toBe(409);
  expect((await call('/api/applications/'+id+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Ulang',due_on:nextDay()},admin)).status).toBe(409);
  const detail=(await call('/api/applications/'+id,'GET',undefined,user)).result!;
  expect(detail.events.map((x:{kind:string})=>x.kind)).toEqual(['submitted','revision_requested','submitted','approved']);
  expect(detail.attachments).toHaveLength(4);
  const dashboard=(await call('/api/dashboard','GET',undefined,admin)).result!;
  expect(dashboard.total_idr).toBe(1000000);
  expect(dashboard.proposals).toBe(1);
  expect(dashboard.donors).toBe(1);
  expect(dashboard.followUps[0].count).toBe(1);
  expect(dashboard.lists.donors[0].name).toBe('PT Contoh');
  expect(dashboard.lists.proposals[0].name).toBe('PT Contoh');
  expect(dashboard.lists.followUps[0].stage).toBe(1);
  expect(sqlite.query('SELECT COUNT(*) AS n FROM decisions').get() as {n:number}).toEqual({n:2});
});

test('admin mengganti email login dengan kata sandi dan mencabut sesi', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const cookie=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  expect((await call('/api/change-email','POST',{email:'baru@example.test',current:'salah'},cookie)).status).toBe(403);
  expect((await call('/api/change-email','POST',{email:'tidak-valid',current:'Abcdef1!'},cookie)).status).toBe(400);
  expect((await call('/api/change-email','POST',{email:'baru@example.test',current:'Abcdef1!'},cookie)).status).toBe(200);
  expect((await call('/api/me','GET',undefined,cookie)).status).toBe(401);
  expect((await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).status).toBe(401);
  expect((await call('/api/login','POST',{email:'baru@example.test',password:'Abcdef1!'})).status).toBe(200);
});

test('admin mengubah dan menonaktifkan pengguna tanpa menghapus riwayat', async () => {
  const {call,sqlite}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const target=(await call('/api/users','GET',undefined,admin)).result!.find((user:{role:string})=>user.role==='user');
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  const entity=await saveProfile(call,user,'PT Tetap','user@example.test');
  await call('/api/applications','POST',{entity_id:entity},user);
  expect((await call('/api/users/'+target.id,'PATCH',{name:'Ubah',email:'ubah@example.test',active:true},user)).status).toBe(403);
  expect((await call('/api/users/'+target.id,'DELETE',undefined,user)).status).toBe(403);
  const adminId=(await call('/api/me','GET',undefined,admin)).result!.id;
  expect((await call('/api/users/'+adminId,'PATCH',{name:'Lain',email:'lain@example.test',active:false},admin)).status).toBe(403);
  expect((await call('/api/users/'+adminId,'DELETE',undefined,admin)).status).toBe(403);
  expect((await call('/api/users/'+target.id,'PATCH',{name:'Ubah',email:'invalid',active:true},admin)).status).toBe(400);
  expect((await call('/api/users/'+target.id,'PATCH',{name:'Ubah',email:'ubah@example.test',active:true},admin)).status).toBe(200);
  expect((await call('/api/me','GET',undefined,user)).status).toBe(401);
  expect((await call('/api/login','POST',{email:'ubah@example.test',password:'Abcdef1!'})).status).toBe(200);
  expect((await call('/api/users/'+target.id,'DELETE',undefined,admin)).status).toBe(200);
  expect((await call('/api/login','POST',{email:'ubah@example.test',password:'Abcdef1!'})).status).toBe(401);
  expect((sqlite.query('SELECT COUNT(*) AS n FROM applications WHERE owner_user_id=?').get(target.id) as {n:number}).n).toBe(1);
  expect((await call('/api/users/'+target.id,'PATCH',{name:'Ubah',email:'ubah@example.test',active:true},admin)).status).toBe(200);
  expect((await call('/api/login','POST',{email:'ubah@example.test',password:'Abcdef1!'})).status).toBe(200);
});

test('katalog proposal aktif dapat dipilih, tutup menolak pengajuan baru', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  expect((await call('/api/proposals','POST',{name:'Program A'},user)).status).toBe(403);
  const created=await call('/api/proposals','POST',{name:'Program A',description:'Bantuan tahunan',status:'active'},admin);
  expect(created.status).toBe(201);
  const proposalId=created.result!.id;
  expect((await call('/api/proposals','GET',undefined,user)).result![0].status).toBe('active');
  const entity=await saveProfile(call,user,'PT Contoh','user@example.test');
  const application=await call('/api/applications','POST',{entity_id:entity,proposal_id:proposalId},user);
  expect(application.status).toBe(201);
  expect((await call('/api/applications','GET',undefined,user)).result![0].proposal_name).toBe('Program A');
  expect((await call('/api/proposals/'+proposalId,'PATCH',{name:'Program A',description:'Tutup',status:'closed'},user)).status).toBe(403);
  expect((await call('/api/proposals/'+proposalId,'PATCH',{name:'Program A',description:'Tutup',status:'closed'},admin)).status).toBe(200);
  expect((await call('/api/applications','POST',{entity_id:entity,proposal_id:proposalId},user)).status).toBe(400);
  expect((await call('/api/applications/'+application.result!.id,'GET',undefined,user)).status).toBe(200);
});

test('satu pengajuan terbuka per pengguna dan proposal', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  const entity=await saveProfile(call,user,'Instansi','user@example.test');
  const proposal=(await call('/api/proposals','POST',{name:'Program',status:'active'},admin)).result!.id;
  const data={entity_id:entity,proposal_id:proposal,proposal_received_at:'2026-10-02'};
  const first=(await call('/api/applications','POST',data,user)).result!.id;
  expect((await call('/api/applications','POST',data,user)).status).toBe(409);
  const proof=new FormData();
  proof.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'bukti.jpg',{type:'image/jpeg'}));
  expect((await call('/api/applications/'+first+'/attachments','POST',proof,user)).status).toBe(201);
  expect((await call('/api/applications/'+first+'/submit','POST',undefined,user)).status).toBe(200);
  expect((await call('/api/applications','POST',data,user)).status).toBe(409);
  expect((await call('/api/applications/'+first+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(409);
  expect((await call('/api/applications/'+first+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Tinjau awal',due_on:nextDay()},admin)).status).toBe(201);
  expect((await call('/api/applications/'+first+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_1'})).status).toBe(201);
  expect((await call('/api/applications/'+first+'/follow-ups/1/review','POST',{decision:'approved'},admin)).status).toBe(200);
  expect((await call('/api/applications/'+first+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(200);
  expect((await call('/api/applications','POST',data,user)).status).toBe(201);
});

test('bukti follow up ditolak berlanjut sampai tahap 3 lalu pengajuan gagal', async () => {
  const {call,sqlite}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  const entity=await saveProfile(call,user,'Instansi','user@example.test');
  const proposal=(await call('/api/proposals','POST',{name:'Program',status:'active'},admin)).result!.id;
  const id=(await call('/api/applications','POST',{entity_id:entity,proposal_id:proposal,proposal_received_at:'2026-10-02'},user)).result!.id;
  const path='/api/applications/'+id;
  const proof=new FormData();proof.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'bukti.jpg',{type:'image/jpeg'}));
  expect((await call(path+'/attachments','POST',proof,user)).status).toBe(201);
  expect((await call(path+'/submit','POST',undefined,user)).status).toBe(200);
  expect((await call(path+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Tahap awal',due_on:nextDay()},admin)).status).toBe(201);
  expect((await call(path+'/follow-ups/1/review','POST',{decision:'approved'},admin)).status).toBe(400);
  expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_1'})).status).toBe(201);
  expect((await call(path+'/follow-ups/1/review','POST',{decision:'rejected',note:'Perbaiki',next_due_on:nextDay()},admin)).status).toBe(200);
  expect((await call(path+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(409);
  let detail=(await call(path,'GET',undefined,user)).result!;
  expect(detail.followUps.map((item:{stage:number;status:string})=>[item.stage,item.status])).toEqual([[1,'rejected'],[2,'pending']]);
  sqlite.query('UPDATE follow_ups SET due_on=? WHERE application_id=? AND stage=2').run(previousDay(),id);
  expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_2'})).status).toBe(409);
  expect((await call(path+'/follow-ups/2','PATCH',{due_on:nextDay()},admin)).status).toBe(200);
  expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_2'})).status).toBe(201);
  expect((await call(path+'/follow-ups/2/review','POST',{decision:'rejected',note:'Masih kurang',next_due_on:nextDay()},admin)).status).toBe(200);
  expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_3'})).status).toBe(201);
  expect((await call(path+'/follow-ups/3/review','POST',{decision:'rejected',note:'Gagal tiga kali'},admin)).status).toBe(200);
  detail=(await call(path,'GET',undefined,user)).result!;
  expect(detail.status).toBe('rejected');
  expect(detail.followUps[2].status).toBe('rejected');
  expect(detail.events.at(-1).kind).toBe('rejected');
  const retry=(await call('/api/applications','POST',{entity_id:entity,proposal_id:proposal,proposal_received_at:'2026-10-02'},user));
  expect(retry.status).toBe(201);
  const retryPath='/api/applications/'+retry.result!.id;
  expect((await call(retryPath+'/attachments','POST',proof,user)).status).toBe(201);
  expect((await call(retryPath+'/submit','POST',undefined,user)).status).toBe(200);
  expect((await call(retryPath+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Tahap awal',due_on:nextDay()},admin)).status).toBe(201);
  expect((await call(retryPath+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_1'})).status).toBe(201);
  expect((await call(retryPath+'/follow-ups/1/review','POST',{decision:'rejected',note:'Ulang',next_due_on:nextDay()},admin)).status).toBe(200);
  expect((await call(retryPath+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_2'})).status).toBe(201);
  expect((await call(retryPath+'/follow-ups/2/review','POST',{decision:'approved'},admin)).status).toBe(200);
  expect((await call(retryPath+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(200);
});

test('profil pengguna membatasi instansi pengajuan dan menyimpan perubahan', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'Satu',email:'satu@example.test',password:'Abcdef1!'},admin);
  await call('/api/users','POST',{name:'Dua',email:'dua@example.test',password:'Abcdef1!'},admin);
  const satu=(await call('/api/login','POST',{email:'satu@example.test',password:'Abcdef1!'})).cookie;
  const dua=(await call('/api/login','POST',{email:'dua@example.test',password:'Abcdef1!'})).cookie;
  expect((await call('/api/me','PATCH',{name:'Satu',email:'satu@example.test'},satu)).status).toBe(400);
  const entitySatu=await saveProfile(call,satu,'Instansi Satu','satu@example.test');
  const entityDua=await saveProfile(call,dua,'Instansi Dua','dua@example.test');
  expect((await call('/api/entities','GET',undefined,satu)).result).toHaveLength(1);
  expect((await call('/api/applications','POST',{entity_id:entityDua},satu)).status).toBe(403);
  expect((await call('/api/applications','POST',{entity_id:entitySatu},satu)).status).toBe(201);
  expect((await call('/api/me','PATCH',{name:'Nama Baru',email:'baru@example.test',pic_phone:'081111',position:'Manajer',organization_name:'Instansi Baru'},satu)).status).toBe(200);
  const profile=(await call('/api/me','GET',undefined,satu)).result!;
  expect(profile.name).toBe('Nama Baru');
  expect(profile.organization_name).toBe('Instansi Baru');
  expect(profile.entity_id).toBe(entitySatu);
  expect((await call('/api/login','POST',{email:'baru@example.test',password:'Abcdef1!'})).status).toBe(200);
});

test('gambar proposal opsional, hanya admin dapat unggah', async () => {
  const {call,records}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  const id=(await call('/api/proposals','POST',{name:'Program',status:'active'},admin)).result!.id;
  const path=`/api/proposals/${id}/images/thumbnail`;
  expect((await call('/api/proposals','GET',undefined,user)).result![0].thumbnail_url).toBeNull();
  const form=new FormData();
  form.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'foto.jpg',{type:'image/jpeg'}));
  expect((await call(path,'POST',form,user)).status).toBe(403);
  expect((await call(path,'POST',form,admin)).status).toBe(200);
  expect((await call('/api/proposals','GET',undefined,user)).result![0].thumbnail_url).toBe(path);
  expect((await call(path,'GET',undefined,user)).status).toBe(200);
  expect(records.size).toBe(1);
  expect((await call(path,'POST',form,admin)).status).toBe(200);
  expect(records.size).toBe(1);
});

test('pengajuan: metadata, follow up, keputusan, realisasi uang, jasa, barang', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'User',email:'user@example.test',password:'Abcdef1!'},admin);
  const user=(await call('/api/login','POST',{email:'user@example.test',password:'Abcdef1!'})).cookie;
  const entity=await saveProfile(call,user,'Komunitas A','user@example.test');
  const proposal=(await call('/api/proposals','POST',{name:'Bantuan',status:'active'},admin)).result!.id;
  const proof=new FormData();
  proof.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'bukti.jpg',{type:'image/jpeg'}));
  for (const kind of ['money','service','goods'] as const) {
    const id=(await call('/api/applications','POST',{entity_id:entity,proposal_id:proposal,proposal_received_at:'2026-10-02'},user)).result!.id;
    const path='/api/applications/'+id;
    expect((await call(path,'GET',undefined,user)).result!.proposal_received_at).toBe('2026-10-02');
    expect((await call(path+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Kontak awal',due_on:nextDay()},admin)).status).toBe(409);
    expect((await call(path+'/attachments','POST',proof,user)).status).toBe(201);
    expect((await call(path+'/submit','POST',undefined,user)).status).toBe(200);
    expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_1'})).status).toBe(409);
    expect((await call(path+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(409);
    expect((await call(path+'/follow-ups','POST',{occurred_at:'2026-10-02',note:'Kontak awal',due_on:nextDay()},admin)).status).toBe(201);
    expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'follow_up_1'})).status).toBe(201);
    expect((await call(path,'GET',undefined,user)).result!.attachments.some((attachment:{purpose:string})=>attachment.purpose==='follow_up_1')).toBe(true);
    expect((await call(path+'/follow-ups/1/review','POST',{decision:'approved'},admin)).status).toBe(200);
    expect((await call(path+'/decision','POST',{decision:'approved',reason:''},user)).status).toBe(403);
    expect((await call(path+'/decision','POST',{decision:'approved',reason:''},admin)).status).toBe(200);
    expect((await call(path+'/attachments','POST',proof,user,{'x-attachment-purpose':'realisasi'})).status).toBe(201);
    const request={kind,description:kind==='service'?'Pelatihan':kind==='goods'?'Buku':'Transfer',amount_idr:kind==='money'?250000:null,occurred_at:'2026-10-04'};
    expect((await call(path+'/realization-request','POST',request,user)).status).toBe(201);
    expect((await call(path+'/realization-decision','POST',{decision:'approved'},user)).status).toBe(403);
    expect((await call(path+'/realization-decision','POST',{decision:'rejected',note:'Perbaiki bukti'},admin)).status).toBe(200);
    expect((await call(path,'GET',undefined,user)).result!.realizationRequest.status).toBe('rejected');
    expect((await call(path+'/realization-request','POST',request,user)).status).toBe(201);
    expect((await call(path+'/realization-decision','POST',{decision:'approved'},admin)).status).toBe(200);
    const detail=(await call(path,'GET',undefined,user)).result!;
    expect(detail.realizationRequest.status).toBe('approved');
    expect(detail.realizations[0].amount_idr).toBe(kind==='money'?250000:0);
    expect((await call(path+'/realization-request','POST',request,user)).status).toBe(409);
  }
  const rejected=(await call('/api/applications','POST',{entity_id:entity,proposal_id:proposal,proposal_received_at:'2026-10-02'},user)).result!.id;
  const rejectedPath='/api/applications/'+rejected;
  expect((await call(rejectedPath+'/attachments','POST',proof,user)).status).toBe(201);
  expect((await call(rejectedPath+'/submit','POST',undefined,user)).status).toBe(200);
  expect((await call(rejectedPath+'/decision','POST',{decision:'rejected',reason:'Tidak sesuai'},admin)).status).toBe(200);
  expect((await call(rejectedPath+'/realization-request','POST',{kind:'goods',description:'Buku',occurred_at:'2026-10-04'},user)).status).toBe(409);
  expect((await call(rejectedPath,'GET',undefined,user)).result!.status).toBe('rejected');
});

test('proposal terjadwal aktif hanya dalam rentang tanggal Makassar', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  const day=(offset:number)=>new Date(Date.now()+8*60*60*1000+offset*86400000).toISOString().slice(0,10);
  const current=(await call('/api/proposals','POST',{name:'Sekarang',description:'',status:'scheduled',starts_on:day(-1),ends_on:day(1)},admin)).result!.id;
  const future=(await call('/api/proposals','POST',{name:'Mendatang',description:'',status:'scheduled',starts_on:day(1),ends_on:day(2)},admin)).result!.id;
  const past=(await call('/api/proposals','POST',{name:'Lampau',description:'',status:'scheduled',starts_on:day(-2),ends_on:day(-1)},admin)).result!.id;
  expect((await call('/api/proposals','POST',{name:'Salah',status:'scheduled',starts_on:day(1),ends_on:day(-1)},admin)).status).toBe(400);
  const list=(await call('/api/proposals','GET',undefined,admin)).result as unknown as Array<{id:string;effective_status:string}>;
  expect(list.find((item)=>item.id===current)?.effective_status).toBe('active');
  expect(list.find((item)=>item.id===future)?.effective_status).toBe('scheduled');
  expect(list.find((item)=>item.id===past)?.effective_status).toBe('closed');
  const entity=(await call('/api/entities','POST',{name:'PT Contoh'},admin)).result!.id;
  expect((await call('/api/applications','POST',{entity_id:entity,proposal_id:current},admin)).status).toBe(201);
  expect((await call('/api/applications','POST',{entity_id:entity,proposal_id:future},admin)).status).toBe(400);
  expect((await call('/api/applications','POST',{entity_id:entity,proposal_id:past},admin)).status).toBe(400);
});

test('akses lintas pengguna, origin asing, format dan ukuran gambar', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  await call('/api/users','POST',{name:'A',email:'a@example.test',password:'Abcdef1!'},admin);
  await call('/api/users','POST',{name:'B',email:'b@example.test',password:'Abcdef1!'},admin);
  const a=(await call('/api/login','POST',{email:'a@example.test',password:'Abcdef1!'})).cookie;
  const b=(await call('/api/login','POST',{email:'b@example.test',password:'Abcdef1!'})).cookie;
  expect((await call('/api/entities','POST',{name:'X'},a,{'Origin':'https://evil.example'})).status).toBe(403);
  expect((await call('/api/entities','POST',{name:'X'},a)).status).toBe(403);
  const entity=await saveProfile(call,a,'X','a@example.test');
  const id=(await call('/api/applications','POST',{entity_id:entity},a)).result!.id;
  expect((await call('/api/applications/'+id,'GET',undefined,b)).status).toBe(404);
  const privateFile=new FormData();privateFile.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'private.jpg',{type:'image/jpeg'}));
  const privateId=(await call('/api/applications/'+id+'/attachments','POST',privateFile,a)).result!.id;
  expect((await call('/api/attachments/'+privateId,'GET',undefined,b)).status).toBe(404);
  const unauthorizedPurpose=new FormData();unauthorizedPurpose.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'proof.jpg',{type:'image/jpeg'}));
  expect((await call('/api/applications/'+id+'/attachments','POST',unauthorizedPurpose,a,{'x-attachment-purpose':'realisasi'})).status).toBe(409);
  const bad=new FormData();bad.append('file',new File(['this is not image bytes'],'bad.jpg',{type:'image/jpeg'}));
  expect((await call('/api/applications/'+id+'/attachments','POST',bad,a)).status).toBe(415);
  const huge=new FormData();huge.append('file',new File([new Uint8Array(5_000_001)],'huge.jpg',{type:'image/jpeg'}));
  expect((await call('/api/applications/'+id+'/attachments','POST',huge,a)).status).toBe(413);
  expect((await call('/api/applications/'+id+'/attachments','POST',bad,b)).status).toBe(404);
});

test('dashboard kosong, penolakan final, dan ganti kata sandi mencabut sesi', async () => {
  const {call}=harness();
  await call('/api/setup','POST',{email:'admin@example.test',name:'Admin',password:'Abcdef1!'},'',{'x-setup-key':'setup-test'});
  const admin=(await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).cookie;
  const empty=(await call('/api/dashboard','GET',undefined,admin)).result!;
  expect(empty.proposals).toBe(0);
  expect(empty.total_idr).toBe(0);
  const entity=(await call('/api/entities','POST',{name:'Target kosong'},admin)).result!.id;
  expect((await call('/api/dashboard','GET',undefined,admin)).result!.pending).toBe(1);
  const id=(await call('/api/applications','POST',{entity_id:entity,proposal_received_at:'2026-10-02'},admin)).result!.id;
  const file=new FormData();file.append('file',new File([new Uint8Array([255,216,255,...Array(20).fill(0)])],'b.jpg',{type:'image/jpeg'}));
  await call('/api/applications/'+id+'/attachments','POST',file,admin);
  await call('/api/applications/'+id+'/submit','POST',undefined,admin);
  expect((await call('/api/applications/'+id+'/decision','POST',{decision:'rejected',reason:'Tidak sesuai'},admin)).status).toBe(200);
  expect((await call('/api/applications/'+id+'/resubmit','POST',undefined,admin)).status).toBe(409);
  expect((await call('/api/change-password','POST',{current:'salah',password:'Newpass1!'},admin)).status).toBe(403);
  expect((await call('/api/change-password','POST',{current:'Abcdef1!',password:'Newpass1!'},admin)).status).toBe(200);
  expect((await call('/api/me','GET',undefined,admin)).status).toBe(401);
  expect((await call('/api/login','POST',{email:'admin@example.test',password:'Abcdef1!'})).status).toBe(401);
  expect((await call('/api/login','POST',{email:'admin@example.test',password:'Newpass1!'})).status).toBe(200);
});

test('login dibatasi per IP dan jendela satu menit', async () => {
  const {call}=harness();
  for(let i=0;i<20;i++) expect((await call('/api/login','POST',{email:'none@example.test',password:'salah'},'',{'CF-Connecting-IP':'192.0.2.1'})).status).toBe(401);
  expect((await call('/api/login','POST',{email:'none@example.test',password:'salah'},'',{'CF-Connecting-IP':'192.0.2.1'})).status).toBe(429);
  expect((await call('/api/login','POST',{email:'none@example.test',password:'salah'},'',{'CF-Connecting-IP':'192.0.2.2'})).status).toBe(401);
});
