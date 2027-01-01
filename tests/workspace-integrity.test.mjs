import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import core from '../src/core/node-editor-core.mjs';
import recipe from '../src/recipe-utils.mjs';

const html=fs.readFileSync(new URL('../src/index.template.html',import.meta.url),'utf8');
function implementation(name) {
  const lines=html.split('\n'),start=lines.findIndex(l=>l.startsWith('    function '+name+'(')||l.startsWith('    async function '+name+'('));
  assert.notEqual(start,-1,name);
  if(lines[start].endsWith('}'))return lines[start];
  const end=lines.findIndex((l,i)=>i>start && l==='    }');
  return lines.slice(start,end+1).join('\n');
}
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}
function harness() {
  const reads=[],revoked=[],elements=new Map();
  const $=key=>{if(!elements.has(key))elements.set(key,{disabled:false,querySelector(){return this},showModal(){}});return elements.get(key)};
  const setup=new Function('$','reads','revoked','deferred', `
    let canvasRunGeneration=0,recipeRunGeneration=0,runningRecipe=null,activeRecipeName='',outputs=[{id:'output',type:'csv-output'}];
    const outputResults=new Map(),activeRecipeResults=new Map(),blobUrls=new Set(), recipes=[{id:'r',name:'R',graph:{}}],fileRuntime=new Map();
    const noop=()=>{},t=x=>x,URL={revokeObjectURL(v){revoked.push(v)}},setStatus=noop,toast=noop,renderInspector=noop,renderRecipeResults=noop,syncStatus=noop,renderResultsList=noop;
    const runtimeStatusStore={set:noop,clearAll:noop},markUpstreamStatus=noop,registry={require:()=>({titleKey:'out'})}, RecipeUtils={inputNodes:()=>[]};
    const validateRuntime=()=>({ok:true,outputs}),validateGraphRuntime=validateRuntime,runtimeMapForRecipe=()=>new Map();
    const incomingSource=()=>'input',incomingSourceInGraph=incomingSource, evaluateData=()=>{const gate=deferred();reads.push(gate);return gate.promise},evaluateDataInGraph=evaluateData;
    const createOutputResult=async(node,label)=>{if(label==='bad')throw Error('invalid table');const result={url:'blob:'+label,label};blobUrls.add(result.url);return result};
    const canvas={selectNode:noop,centerOnNode:noop},getSelectedNode=()=>({id:'output',type:'csv-output'}), OUTPUT_TYPES=new Set(['csv-output']),switchMobilePanel=noop,humanizeError=e=>e.message;
    ${['releaseUncommittedResults','invalidateOutputs','clearRecipeResults','cancelRecipeRun','runPipeline','runQuickRecipe'].map(implementation).join('\n')}
    return {outputResults,activeRecipeResults,blobUrls,invalidateOutputs,cancelRecipeRun,runPipeline,runQuickRecipe,setOutputs(n){outputs=Array.from({length:n},(_,i)=>({id:'output'+i,type:'csv-output'}))}};
  `);
  return {...setup($,reads,revoked,deferred),reads,revoked,runButton:$('runBtn')};
}
test('editing during a run keeps Run locked until the stale read settles and discards its output',async()=>{
  const app=harness(),first=app.runPipeline();
  assert.equal(app.runButton.disabled,true);
  app.invalidateOutputs();
  assert.equal(app.runButton.disabled,true);
  assert.equal(app.runButton.textContent,'running');
  await app.runPipeline();
  assert.equal(app.reads.length,1);
  app.reads[0].resolve('A');await first;
  assert.equal(app.outputResults.size,0);
  assert.equal(app.runButton.disabled,false);
  assert.equal(app.runButton.textContent,'runAllOutputs');
  const latest=app.runPipeline();app.reads[1].resolve('B');await latest;
  assert.deepEqual([...app.outputResults.values()].map(v=>v.label),['B']);assert.deepEqual([...app.blobUrls],['blob:B']);
});
test('a failing second output never exposes or leaks a partially successful first output',async()=>{
  const app=harness();app.setOutputs(2);const run=app.runPipeline();app.reads[0].resolve('one');
  await new Promise(r=>setImmediate(r));app.reads[1].resolve('bad');await run;
  assert.equal(app.outputResults.size,0);assert.deepEqual([...app.blobUrls],[]);assert.deepEqual(app.revoked,['blob:one']);
  assert.equal(app.runButton.disabled,false);
});
test('invalidating a partially completed run releases staged URLs before the next run',async()=>{
  const app=harness();app.setOutputs(2);const run=app.runPipeline();app.reads[0].resolve('one');
  await new Promise(r=>setImmediate(r));
  assert.deepEqual([...app.blobUrls],['blob:one']);
  app.invalidateOutputs();app.invalidateOutputs();
  assert.equal(app.runButton.disabled,true);
  app.reads[1].resolve('two');await run;
  assert.equal(app.runButton.disabled,false);
  assert.equal(app.outputResults.size,0);assert.deepEqual([...app.blobUrls],[]);assert.deepEqual(app.revoked,['blob:one']);
});
test('latest Quick Recipe file wins even if the previous read ends last',async()=>{
  const app=harness(),first=app.runQuickRecipe('r');app.cancelRecipeRun('r');const latest=app.runQuickRecipe('r');
  app.reads[1].resolve('B');await latest;app.reads[0].resolve('A');await first;
  assert.deepEqual([...app.activeRecipeResults.values()].map(v=>v.label),['B']);assert.deepEqual([...app.blobUrls],['blob:B']);
});
test('open a previous or unconfigured draft but reject damaged/revision-incompatible graphs before replacement',()=>{
  const registry=new core.NodeRegistry();
  registry.register({type:'csv-input',getPorts:()=>[{id:'table',direction:'output',dataType:'table'}]});
  registry.register({type:'sort',createDefaultData:()=>({keys:[{column:'',direction:'asc'}]})});
  const graph=core.createGraph({appId:'data-pipeline-builder',nodes:[registry.create('csv-input',{id:'in'}),registry.create('sort',{id:'s'})]});
  const old=recipe.parsePipeline(recipe.stringifyPipeline(graph,{appVersion:'1.0.3'}));
  assert.deepEqual(recipe.prepareForCanvas(old,core,registry),graph);
  for(const damage of [x=>{delete x.nodes[0].type},x=>{x.nodes[1].type='unregistered'},x=>{x.nodes[1].data.keys='broken'},x=>{x.nodes[1].id='in'},x=>{x.app.schemaVersion=17},x=>{x.nodes[0].definitionVersion=11}]){
    const bad=structuredClone(old);damage(bad);assert.throws(()=>recipe.prepareForCanvas(bad,core,registry));
  }
  const next=JSON.parse(recipe.stringifyPipeline(graph));next.schemaVersion=2;assert.throws(()=>recipe.parsePipeline(next));
});

test('a rejected recipe write leaves the shelf, assigned files and running recipe unchanged',async()=>{
  const graph=core.createGraph({appId:'data-pipeline-builder'}), prior=recipe.makeRecipe({id:'saved',name:'Weekly',graph,now:1});
  const init=new Function('RecipeUtils','graph','prior',`
    const lang='en', t=key=>key, RECIPE_STORAGE_KEY='recipes'; let recipes=[prior],name='New';
    const writes=[],toasts=[],cancelled=[],renders=[],quickRecipeFiles=new Map([['saved',1]]),openRecipeIds=new Set(['saved']);
    const localStorage={getItem(){return JSON.stringify([prior]);},setItem(k,v){writes.push(JSON.parse(v));throw Error('quota');}};
    const canvas={getGraph:()=>graph},openRecipeNameDialog=async()=>name,askConfirm=async()=>true;
    const cancelRecipeRun=id=>cancelled.push(id),renderRecipeShelf=()=>renders.push(true),toast=m=>toasts.push(m);
    ${['loadRecipes','refreshRecipes','recipeChanged','persistRecipes','saveCurrentRecipe','deleteRecipe'].map(implementation).join('\n')}
    return {saveCurrentRecipe,deleteRecipe,getRecipes:()=>recipes,setName:n=>name=n,writes,toasts,cancelled,renders,quickRecipeFiles,openRecipeIds};
  `);
  const app=init(recipe,graph,prior), original=structuredClone(prior);
  await app.saveCurrentRecipe();
  app.setName('Weekly');await app.saveCurrentRecipe();
  await app.deleteRecipe('saved');
  assert.deepEqual(app.writes.map(batch=>batch.length),[2,1,0]); // All three attempted a durable write.
  assert.deepEqual(app.getRecipes(),[original]);
  assert.equal(app.quickRecipeFiles.get('saved'),1);assert.ok(app.openRecipeIds.has('saved'));
  assert.deepEqual(app.renders,[]);assert.deepEqual(app.cancelled,[]);
  assert.equal(app.toasts.length,3);assert.ok(app.toasts.every(m=>m.includes('Could not save')));
});

test('a damaged recipe list is distinguished from empty storage and is never overwritten',async()=>{
  const saved=recipe.makeRecipe({name:'Weekly',graph:{nodes:[],edges:[]}});
  const init=new Function('RecipeUtils','raw',`
    const t=key=>key,RECIPE_STORAGE_KEY='recipes',writes=[],toasts=[];
    let recipeReadError=false;
    const localStorage={getItem:()=>raw,setItem:(key,value)=>writes.push(value)};
    const openRecipeNameDialog=async()=>'New',toast=msg=>toasts.push(msg);
    ${['loadRecipes','saveCurrentRecipe','persistRecipes'].map(implementation).join('\n')}
    const recipes=loadRecipes();
    return {recipeReadError,recipes,saveCurrentRecipe,writes,toasts};
  `);
  for(const raw of [null,'[]'])assert.equal(init(recipe,raw).recipeReadError,false);
  for(const raw of ['{not json','null','{}','[null]',JSON.stringify([saved,null]),JSON.stringify([saved,saved])]){
    const app=init(recipe,raw);
    assert.equal(app.recipeReadError,true);
    if(raw.includes('Weekly'))assert.equal(app.recipes[0].name,'Weekly');
    await app.saveCurrentRecipe();
    assert.deepEqual(app.writes,[]);
    assert.deepEqual(app.toasts,['recipeReadError']);
  }
});

test('rejected Pipeline JSON cannot discard the current input, results, or edit history',async()=>{
  const registry=new core.NodeRegistry();
  registry.register({type:'csv-input',getPorts:()=>[{id:'table',direction:'output',dataType:'table'}]});
  const graph=core.createGraph({appId:'data-pipeline-builder',nodes:[registry.create('csv-input',{id:'current'})]});
  const source=JSON.parse(recipe.stringifyPipeline(graph));delete source.graph.nodes[0].type;
  const init=new Function('RecipeUtils','NodeEditorCore','registry',`
    const effects=[],toasts=[],fileRuntime=new Map([['current','original-file']]);
    const toast=t=>toasts.push(t),t=x=>x,askConfirm=async()=>{effects.push('confirm');return true};
    const releaseRegisteredInput=()=>effects.push('release'),runtimeStatusStore={clearAll:()=>effects.push('clear')},invalidateOutputs=()=>effects.push('invalidate');
    const canvas={setGraph:()=>effects.push('replace')},switchMobilePanel=()=>effects.push('switch');
    ${implementation('openPipelineFile')}
    return {openPipelineFile,fileRuntime,effects,toasts};
  `);
  const app=init(recipe,core,registry);
  await app.openPipelineFile({text:async()=>JSON.stringify(source)});
  assert.deepEqual(app.effects,[]);assert.deepEqual([...app.fileRuntime],[['current','original-file']]);assert.deepEqual(app.toasts,['invalidPipeline']);
});

test('a stale recipe confirmation cannot change a recipe replaced in another tab',async()=>{
  const graph=core.createGraph({appId:'data-pipeline-builder'}), prior=recipe.makeRecipe({id:'saved',name:'Weekly',graph,now:1});
  const init=new Function('RecipeUtils','prior',`
    const lang='en', t=key=>key, RECIPE_STORAGE_KEY='recipes';
    let recipes=[prior],saved=[prior];
    const writes=[],toasts=[],quickRecipeFiles=new Map(),openRecipeIds=new Set();
    const localStorage={getItem:()=>JSON.stringify(saved),setItem:(k,v)=>writes.push(v)};
    const openRecipeNameDialog=async()=>prior.name,askConfirm=async()=>{saved=[{...prior,updatedAt:2}];return true;};
    const cancelRecipeRun=()=>{},renderRecipeShelf=()=>{},toast=m=>toasts.push(m);
    ${['loadRecipes','refreshRecipes','recipeChanged','persistRecipes','saveCurrentRecipe','deleteRecipe'].map(implementation).join('\n')}
    return {saveCurrentRecipe,deleteRecipe,getRecipes:()=>recipes,writes,toasts};
  `);
  for(const action of ['saveCurrentRecipe','deleteRecipe']){
    const app=init(recipe,prior);
    await app[action]('saved');
    assert.equal(app.writes.length,0);
    assert.equal(app.getRecipes()[0].updatedAt,2);
    assert.match(app.toasts[0],/another tab/);
  }
});
