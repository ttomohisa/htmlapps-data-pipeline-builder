// Prepare locally; only the main-only release job receives a write token.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const sha = /^[a-f0-9]{40}$/;
function increase(oldVersion, version) {
  if (![oldVersion, version].every(v => typeof v === 'string' && stable.test(v))) throw Error('Expected stable major.minor.patch versions');
  const left = oldVersion.split('.').map(BigInt), right = version.split('.').map(BigInt);
  for (let i = 0; i < left.length; ++i) {
    if (right[i] > left[i]) return true;
    if (right[i] < left[i]) throw Error('Release version cannot decrease');
  }
  return false;
}
function notesFor(log, version) {
  const section = log.split(/^## /m).slice(1).find(s => s.split(/\s/,1)[0] === version);
  const notes = section?.split('\n').slice(1).join('\n').trim();
  if (!notes) throw Error('Missing changelog section for '+version);
  return notes;
}
function assetNames(tag) {
  const base = 'htmlapps-data-pipeline-builder-'+tag;
  return [base+'.html',base+'.self-extract.html',base+'.zip','SHA256SUMS.txt'];
}
function verifyAsset(a, bytes) {
  const digest = 'sha256:'+createHash('sha256').update(bytes).digest('hex');
  if (a.state !== 'uploaded' || a.size !== bytes.length || a.digest !== digest) throw Error('Release asset does not match the verified build: '+a.name);
}
async function publish({api, tag, commit, notes, files}) {
  if (!stable.test(tag.slice(1)) || tag[0] !== 'v' || !sha.test(commit)) throw Error('Invalid release identity');
  const names = assetNames(tag);
  if (names.some(n => !Buffer.isBuffer(files[n]) || !files[n].length) || Object.keys(files).length !== 4) throw Error('Four verified assets required');
  const refPath = '/git/ref/tags/'+tag;
  async function ref(missing=false) {
    const value = await api('GET',refPath,{missing});
    if (value && (value.object.type !== 'commit' || value.object.sha !== commit)) throw Error('Refusing a pre-existing tag that does not point to this exact commit');
    return value;
  }
  const verifyExisting = (release, partial=false) => {
    if (!Number.isSafeInteger(release.id) || release.tag_name !== tag || release.prerelease) throw Error('Unexpected release identity');
    if (release.assets.length > names.length || new Set(release.assets.map(a=>a.name)).size !== release.assets.length) throw Error('Unexpected or duplicate assets');
    for (const a of release.assets) {
      if (!names.includes(a.name)) throw Error('Unexpected asset '+a.name);
      verifyAsset(a,files[a.name]);
    }
    if (!partial && release.assets.length !== names.length) throw Error('Incomplete release');
  };
  const existingRef = await ref(true);
  let release = await api('GET','/releases/tags/'+tag,{missing:true});
  if (release && !existingRef) throw Error('Release without its expected tag; inspect manually');
  if (release && !release.draft) {
    verifyExisting(release);
    return 'Verified existing publication (unchanged)';
  }
  // Drafts may be omitted from the by-tag endpoint. Reading the releases
  // list with a writer token includes drafts. Never replace a published asset.
  if (!release) for (let page=1;;page++) {
    const batch = await api('GET','/releases?per_page=100&page='+page);
    release = batch.find(r=>r.tag_name === tag);
    if (release || batch.length < 100) break;
  }
  if (release) {
    if (!existingRef || release.target_commitish !== commit) throw Error('Existing draft does not match the exact build commit');
    verifyExisting(release, Boolean(release.draft));
    if (!release.draft) return 'Verified existing publication (unchanged)';
  }
  if (!existingRef) await api('POST','/git/refs',{data:{ref:'refs/tags/'+tag,sha:commit}});
  await ref(); // Never update, retarget or delete a tag.
  if (!release) release = await api('POST','/releases',{data:{tag_name:tag,target_commitish:commit,name:'Data Pipeline Builder '+tag,body:notes,draft:true,prerelease:false}});
  verifyExisting(release,true);
  if (!release.draft) throw Error('Refusing to upload to a public release');
  for (const n of names) if (!release.assets.some(a=>a.name===n)) {
    const result = await api('POST','/releases/'+release.id+'/assets?name='+encodeURIComponent(n),{file:files[n]});
    verifyAsset(result,files[n]);
  }
  const releasePath='/releases/'+release.id;
  const staged=await api('GET',releasePath);
  if (!staged.draft) throw Error('Draft state changed during upload');
  verifyExisting(staged);
  await ref();
  await api('PATCH',releasePath,{data:{draft:false}});
  const result=await api('GET',releasePath);
  if (result.draft) throw Error('Release still a draft');
  verifyExisting(result);
  await ref();
  return 'Published and verified '+tag+' at '+commit;
}
async function main() {
  const {GITHUB_REF, GITHUB_SHA:commit,GITHUB_EVENT_NAME:event,GITHUB_REPOSITORY:repo}=process.env;
  if (GITHUB_REF !== 'refs/heads/main' || !sha.test(commit||'') || !['push','workflow_dispatch'].includes(event)) throw Error('Release requires a main push or dispatch');
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  if (git('rev-parse','HEAD')!==commit) throw Error('Wrong checkout');
  const version = JSON.parse(fs.readFileSync('app.config.json','utf8')).version;
  if (process.argv[2] === 'gate') {
    const before = event === 'push' ? process.env.BEFORE_SHA : git('rev-parse',commit+'^1');
    if (!sha.test(before||'') || /^0+$/.test(before)) throw Error('No usable base commit');
    git('merge-base','--is-ancestor',before,commit);
    const old=JSON.parse(git('show',before+':app.config.json')).version;
    const bump=increase(old,version);
    if (bump) notesFor(fs.readFileSync('CHANGELOG.md','utf8'),version);
    fs.appendFileSync(process.env.GITHUB_OUTPUT,'publish='+bump+'\n');
    console.log(bump ? 'Release version '+old+' -> '+version : 'Version unchanged; no publication');
  } else if (process.argv[2] === 'publish') {
    if (!stable.test(version)||!process.env.GH_TOKEN||!/^[-.\w]+\/[-.\w]+$/.test(repo||'')) throw Error('Missing or invalid release environment');
    const tag='v'+version;
    const files=Object.fromEntries(assetNames(tag).map(n=>[n,fs.readFileSync(path.join('release-out',n))]));
    const api = async(method,endpoint,{missing=false,data,file}={}) => {
      const host=file?'uploads.github.com':'api.github.com';
      const res=await fetch('https://'+host+'/repos/'+repo+endpoint,{method,redirect:'error',signal:AbortSignal.timeout(60000),
        headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':file?'application/octet-stream':'application/json'},
        body:file||(data?JSON.stringify(data):undefined)});
      if (missing && res.status===404) return null;
      if (!res.ok) throw Error('GitHub '+method+' '+endpoint+': HTTP '+res.status);
      return await res.json();
    };
    console.log(await publish({api,tag,commit,files,notes:notesFor(fs.readFileSync('CHANGELOG.md','utf8'),version)}));
  } else throw Error('Expected gate or publish');
}
module.exports={increase,notesFor,assetNames,publish};
if (require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
