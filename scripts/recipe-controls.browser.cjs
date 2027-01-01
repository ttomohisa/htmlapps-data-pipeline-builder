// Reproduce the saved-recipe path with two small, local CSV inputs.
'use strict';
const assert = require('node:assert/strict');

module.exports = async function checkRecipeControls(page, width) {
  const n = (id,type,x,y,data) => ({id,type,data,position:{x,y},definitionVersion:1,disabled:false});
  const e = (id,from,port,to) => ({id,source:{nodeId:from,portId:port},target:{nodeId:to,portId:id==='out'?'in':id},data:{}});
  const csv = {delimiter:'auto',encoding:'utf-8',header:true};
  const graph = {
    format:'node-editor-core',coreSchemaVersion:1,app:{id:'data-pipeline-builder',schemaVersion:1},
    viewport:{x:0,y:0,zoom:1},
    nodes:[n('sales','csv-input',0,0,csv),n('master','csv-input',0,200,csv),
      n('join','join',250,50,{keys:[{left:'sku',right:'sku'}],type:'inner'}),
      n('output','csv-output',520,50,{filename:'result',delimiter:'comma',header:true})],
    edges:[e('left','sales','table','join'),e('right','master','table','join'),e('out','join','out','output')]
  };
  const recipe = {format:'data-pipeline-builder',schemaVersion:1,appVersion:'1.0.3',graph};
  await page.locator('#pipelineFileInput').setInputFiles({name:'recipe.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(recipe))});
  await page.locator('#confirmOk').click();
  await page.locator('#recipeShelf > summary').click();
  await page.locator('#saveRecipeBtn').click();
  await page.locator('#recipeNameInput').fill('Monthly sales');
  await page.locator('#recipeNameSave').click();
  await page.locator('.recipe-card-head').click();
  const files=page.locator('.recipe-input input[type=file]');
  await files.nth(0).setInputFiles({name:'sales.csv',mimeType:'text/csv',buffer:Buffer.from('code\nA\nA\nB\n')});
  await files.nth(1).setInputFiles({name:'items.csv',mimeType:'text/csv',buffer:Buffer.from('sku\nA\nA\nC\n')});
  await page.locator('[data-map-columns="sales"]').click();
  await page.locator('[data-map-from]').selectOption('code');
  await page.locator('[data-map-to]').fill('sku');
  const apply=page.locator('#mapApply:enabled');
  await apply.waitFor();
  // Opening the native datalist can leave its CSS pseudo-state for a paint cycle.
  await page.locator('#mapFile').click();
  const colors=await apply.evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const s=getComputedStyle(el); resolve([s.color,s.backgroundColor]);
  }))));
  assert.equal(colors[0], 'rgb(255, 255, 255)', 'Apply label is legible on the primary action');
  assert.ok(['rgb(22, 98, 79)','rgb(15, 79, 64)'].includes(colors[1]), 'Apply has the brand background (not white-on-white)');
  if (width===320) {
    for (const button of await page.locator('#mappingDialog .dialog-actions button').all()) {
      const metrics=await button.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        return {h:el.getBoundingClientRect().height,lines:range.getClientRects().length};
      });
      assert.equal(metrics.lines,1,'footer label fits on one line at 320px');
      assert.ok(metrics.h>=44,'footer retains tap target');
    }
    for (const id of ['#mapAdd','.map-remove']) {
      const box=await page.locator(id).boundingBox();
      assert.ok(box.width>=44 && box.height>=44,id+' is tappable');
    }
  }
  await apply.click();
  const check=page.locator('[data-quick-join]');
  await check.click();
  await page.locator('[data-projected-rows="4"]').waitFor();
  const report=page.locator('[data-join-report]');
  await report.locator('summary').click();
  assert.ok((await report.innerText()).includes('2 × 2 = 4'), 'repeated keys explain row expansion');
  assert.ok(await report.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no horizontal report overflow');
  assert.ok(await check.isEnabled());

  await page.locator('.recipe-card-actions .primary').click();
  assert.match(await page.locator('#recipeResultsDialog .result-meta').innerText(), /^4(行| rows)/);
  await page.keyboard.press('Escape');
  const applyToCanvas=page.locator('.recipe-card-actions button').first();
  await applyToCanvas.click();
  await page.locator('#confirmCancel').click();
  assert.equal(await page.locator('#nodeCanvas .node-card-file[title="sales.csv"]').count(),0);
  await applyToCanvas.click();
  await page.locator('#confirmOk').click();
  await page.locator('#recipeShelf > summary').click();
  async function inspect(id) {
    if(width<=900)await page.locator('[data-mobile-panel="canvas"]').click();
    await page.locator('.nec-node[data-node-id="'+id+'"]').press('Enter');
    if(width<=900)await page.locator('[data-mobile-panel="inspector"]').click();
  }
  await inspect('sales');
  const headers=page.locator('#inspectorContent .preview-table th');
  assert.equal(await headers.first().innerText(),'sku');
  await inspect('join');
  assert.equal(await page.locator('[data-join-left]').inputValue(),'sku');
  await page.locator('[data-check-join]').click();
  await page.locator('#inspectorContent [data-projected-rows="4"]').waitFor();
  await page.locator('#runBtn').click();
  await page.locator('[data-save-result]').waitFor();
  assert.equal(await page.locator('#inspectorContent tbody tr').count(),4);
  assert.deepEqual(await headers.allTextContents(),['sku','sku_right']);
  await inspect('sales');
  await page.locator('[data-file-input]').setInputFiles({name:'other.csv',mimeType:'text/csv',buffer:Buffer.from('code\nB\n')});
  assert.equal(await headers.first().innerText(),'code');
  assert.equal(await page.locator('#resultsBtn').isEnabled(),false);

  // An unsupported imported type must be visible and repairable, even before assigning files.
  graph.nodes.find(node=>node.id==='join').data.type='outer';
  await page.locator('#pipelineFileInput').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(recipe))});
  await page.locator('#confirmOk').click();
  await inspect('join');
  const joinType=page.locator('[data-setting="join-type"]');
  assert.equal(await joinType.inputValue(),'');
  await page.locator('[data-check-join]').click();
  const warning=await page.locator('#inspectorContent [data-join-report]').innerText();
  assert.match(warning,/Inner.*Full/);
  await page.locator('#runBtn').click();
  assert.equal(await page.locator('#statusTitle').innerText(),warning);
  await joinType.selectOption('left');
  assert.equal(await joinType.inputValue(),'left');
};
