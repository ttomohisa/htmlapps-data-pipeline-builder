import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const __dirname=fileURLToPath(new URL('.',import.meta.url));
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {increase,notesFor,assetNames,publish}=require('../scripts/release.cjs');
const text=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const version=JSON.parse(text('app.config.json')).version, tag='v'+version, commit='a'.repeat(40);
const names=assetNames(tag), files=Object.fromEntries(names.map(n=>[n,Buffer.from(n)]));
function item(name) {return {name,size:files[name].length,state:'uploaded',digest:'sha256:'+createHash('sha256').update(files[name]).digest('hex')};}
function mock({ref=null,release=null,hiddenDraft=false,failUpload=false,failRead=false}={}) {
  const writes=[];
  const api=async(method,p,{data,missing,file}={})=>{
    if (method!=='GET') writes.push([method,p]);
    if (failRead && method==='GET') throw Error('Request failed');
    if (method==='GET'&&p.startsWith('/git/ref/')) {
      if (!ref&&!missing) throw Error('No tag');
      return ref;
    }
    if (method==='GET'&&p.startsWith('/releases/tags/')) return hiddenDraft&&release?.draft?null:release;
    if (method==='GET'&&p.includes('?per_page=')) return release?[release]:[];
    if (method==='POST'&&p==='/git/refs') {
      assert.equal(data.sha,commit);assert.equal(data.ref,'refs/tags/'+tag);
      if (ref) throw Error('Already exists');return ref={object:{type:'commit',sha:commit}};
    }
    if (method==='POST'&&p==='/releases') {
      assert.equal(data.target_commitish,commit);assert.equal(data.draft,true);
      if (release) throw Error('No overwrites');return release={...data,id:1,assets:[]};
    }
    if (method==='POST'&&p.includes('/assets?name=')) {
      if(failUpload)throw Error('Upload interrupted');
      const n=decodeURIComponent(p.split('=')[1]);assert.deepEqual(file,files[n]);
      assert.ok(release.draft);assert.ok(!release.assets.find(a=>a.name===n));const a=item(n);release.assets.push(a);return a;
    }
    if (method==='PATCH'&&p==='/releases/1') {assert.deepEqual(data,{draft:false});return Object.assign(release,data);}
    if (method==='GET'&&p==='/releases/1') return release;
    throw Error('Unexpected '+method+' '+p);
  };
  return {writes,pub:()=>publish({api,tag,commit,notes:'notes',files}),get release(){return release}};
}
const correctRef={object:{type:'commit',sha:commit}};
const state=(draft,assets=names.map(item))=>({id:1,tag_name:tag,target_commitish:commit,prerelease:false,draft,assets});
test('only increasing stable versions publish; bad values and rollback fail closed',()=>{
  assert.equal(increase('1.9.9','1.10.0'),true);assert.equal(increase(version,version),false);
  for (const bad of ['1.0','01.0.4','1.0.4-beta.1','1.0.4;echo','../../v1',null]) assert.throws(()=>increase(version,bad));
  assert.throws(()=>increase('2.0.0','1.99.99'));
});
test('current release has a nonempty changelog body and same-build Pages workflow',()=>{
  assert.ok(notesFor(text('CHANGELOG.md'),version));
  assert.throws(()=>notesFor(text('CHANGELOG.md'),'999.0.1'));
  const wf=text('.github/workflows/deploy-pages.yml');
  for(const part of ['needs: [build, deploy]',"github.ref == 'refs/heads/main'","node scripts/release.cjs gate","node scripts/release.cjs publish","name: standalone-html-${{ github.sha }}","python3 scripts/package-release.py"])assert.ok(wf.includes(part),part);
});
test('creates a lightweight tag, verifies four digests before publishing the draft',async()=>{
  const m=mock();await m.pub();assert.equal(m.writes[0][1],'/git/refs');assert.deepEqual(m.writes.at(-1),['PATCH','/releases/1']);
  assert.equal(m.release.draft,false);assert.deepEqual(m.release.assets.map(a=>a.name),names);
});
test('already published: verify bytes; never overwrite',async()=>{
  const m=mock({ref:correctRef,release:state(false)});await m.pub();assert.deepEqual(m.writes,[]);
});
test('resume a same-commit partial hidden draft by appending only missing assets',async()=>{
  const m=mock({ref:correctRef,release:state(true,[item(names[0])]),hiddenDraft:true});await m.pub();
  assert.equal(m.writes.filter(w=>w[1].includes('assets?')).length,3);assert.equal(m.release.draft,false);
});
test('same-commit orphan tag can resume without moving or deleting it',async()=>{
  const m=mock({ref:correctRef});await m.pub();assert.ok(!m.writes.some(w=>w[1]==='/git/refs'));
});
test('rejects unrelated tag, annotated tag, draft from different commit or missing tag',async()=>{
  for (const options of [{ref:{object:{type:'commit',sha:'b'.repeat(40)}}},{ref:{object:{type:'tag',sha:commit}}},
    {ref:correctRef,release:{...state(true),target_commitish:'main'}},{release:state(true)}]){
    const m=mock(options);await assert.rejects(m.pub());assert.deepEqual(m.writes,[]);
  }
});
test('fail closed on damaged published assets or mismatched partial uploads',async()=>{
  for(const r of [state(false,[]),state(false,[...names.map(item),item(names[0])]),
    state(true,[{...item(names[0]),digest:'bad'}]),state(true,[{...item(names[0]),state:'starter'}]),
    state(false,[{...item(names[0]),name:'unexpected'}])]){
    const m=mock({ref:correctRef,release:r});await assert.rejects(m.pub());assert.deepEqual(m.writes,[]);
  }
});
test('API failures cannot publish an incomplete release',async()=>{
  const unavailable=mock({failRead:true});await assert.rejects(unavailable.pub());assert.deepEqual(unavailable.writes,[]);
  const upload=mock({failUpload:true});await assert.rejects(upload.pub());assert.equal(upload.release.draft,true);assert.ok(!upload.writes.some(w=>w[0]==='PATCH'));
});
