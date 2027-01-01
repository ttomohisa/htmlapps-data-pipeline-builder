'use strict';
const assert = require('node:assert/strict');

module.exports = async function checkPreview(page, width) {
  await page.reload();
  if (width === 390) await page.locator('[data-mobile-panel="palette"]').tap();
  await page.locator('.palette-node[data-node-type="jsonl-input"]').click();
  const long = '文字 <em>text</em> & "quotes" '.repeat(50) + '\nlast line';
  const lines = Array.from({length: 150}, (_, id) => JSON.stringify(
    id === 0 ? {id, note: long} : id === 149 ? {id, bonus: true} : {id}
  ));
  await page.locator('[data-file-input]').setInputFiles({
    name:'log.jsonl', mimeType:'application/x-ndjson', buffer:Buffer.from(lines.join('\n'))
  });
  const preview = page.locator('#inspectorContent');
  await preview.locator('.preview-table').waitFor();
  assert.equal(await preview.locator('tbody tr').count(), 100);
  assert.deepEqual(await preview.locator('.schema-name').allTextContents(), ['id','note','bonus']);
  assert.match(await preview.locator('.schema-type').last().innerText(), /^(Boolean|真偽)$/);
  const dialog = page.locator('#cellDialog');
  for (const host of [preview, page.locator('#previewDialog')]) {
    if (host !== preview) await preview.locator('[data-preview-expand]').click();
    const button = host.locator('.preview-cell');
    await button.waitFor();
    assert.equal(await button.count(), 1, 'only the shortened cell gets a tab stop');
    if (width === 390) await button.tap();
    else await button.click();
    await dialog.waitFor();
    assert.equal(await dialog.locator('#cellValue').textContent(), long);
    assert.equal(await dialog.locator('em').count(), 0, 'cell contents stay plain text');
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientWidth <= innerWidth));
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.ok(await button.evaluate(el => document.activeElement === el));
    await page.keyboard.press('Enter');
    await dialog.waitFor();
    await dialog.locator('[data-close-dialog]').click();
    assert.ok(await host.isVisible(), 'closing a cell preserves its preview');
  }
  await page.keyboard.press('Escape');
  const storageKey = 'data-pipeline-builder-recipes-v1';
  await page.evaluate(key => localStorage.setItem(key, '{not json'), storageKey);
  await page.reload();
  await page.locator('#recipeList [role="alert"]').waitFor();
  assert.equal(await page.locator('.recipe-empty').count(), 0);
  await page.locator('#saveRecipeBtn').click();
  await page.locator('#recipeNameInput').fill('A new recipe');
  await page.locator('#recipeNameSave').click();
  await page.locator('#toast.show').waitFor();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), '{not json');
};
