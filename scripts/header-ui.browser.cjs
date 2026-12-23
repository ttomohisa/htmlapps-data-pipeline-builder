// Focused native header QA; device capture/data processing are not exercised here.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'app.config.json'), 'utf8'));
const evidence = path.resolve(root, 'test-results/header-ui');

async function main() {
  fs.mkdirSync(evidence, {recursive: true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for (const language of ['ja', 'en']) for (const [width, height] of [[320,568],[360,640],[390,844],[1360,900]]) {
      const context = await browser.newContext({viewport:{width,height}, locale:language, reducedMotion:'reduce'});
      const page = await context.newPage(), errors = [], requests = [];
      const label = `${language}-${width}`;
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('request', r => { if (/^https?:/.test(r.url())) requests.push(r.url()); });
      try {
        await page.goto(pathToFileURL(path.join(root, 'dist/index.html')).href);
        const languageButton = page.locator('#langBtn');
        await languageButton.waitFor();
        if (await page.locator('html').getAttribute('lang') !== language) await languageButton.click();
        assert.equal(await page.locator('header .version').count(), 0);
        const title = page.locator('.brand-name');
        const tr=await title.boundingBox(), ar=await page.locator('.header-actions').boundingBox();
        assert.ok(tr.x+tr.width<=ar.x+1 && ar.x+ar.width<=width+1, label + ': title and controls fit');
        assert.ok(await title.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1));
        assert.equal(await page.locator('.privacy-pill').isVisible(),width>900);
        assert.equal(await page.locator('footer').isVisible(),width>900);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label + ': no page overflow');
        await page.screenshot({path:path.join(evidence, label + '.png')});
        const help = page.locator('#helpBtn');
        await help.click();
        assert.equal(await page.locator('#helpDialog').isVisible(), true, label + ': Help opens');
        await page.locator('#helpDialog .build-details > summary').click();
        assert.equal(await page.locator('#buildVersion').innerText(), config.version);
        assert.match(await page.locator('#builtAt').innerText(), / UTC$/);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#helpDialog').isVisible(), false, label + ': Help closes');
        await languageButton.click();
        await languageButton.click();
        assert.equal(await page.locator('html').getAttribute('lang'),language);
        assert.deepEqual(errors, [], label + ': no runtime errors');
        assert.deepEqual(requests, [], label + ': no external requests');
        console.log('PASS ' + label);
      } catch (error) {
        await page.screenshot({path:path.join(evidence, 'failure-' + label + '.png')}).catch(() => {});
        throw error;
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
