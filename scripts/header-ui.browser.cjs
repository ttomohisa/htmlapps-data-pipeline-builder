// Focused native header QA; device capture/data processing are not exercised here.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const checkRecipeControls = require('./recipe-controls.browser.cjs');
const checkPreview = require('./preview.browser.cjs');
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'app.config.json'), 'utf8'));
const evidence = path.resolve(root, 'test-results/header-ui');

async function main() {
  fs.mkdirSync(evidence, {recursive: true});
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for (const language of ['ja', 'en']) for (const [width, height] of [[320,568],[360,640],[390,844],[1360,900]]) {
      const context = await browser.newContext({viewport:{width,height}, locale:language, hasTouch:width===390, reducedMotion:'reduce'});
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
        // Preserve the released header palette, not the editor's white panel surface.
        const palette = await page.locator('header').evaluate(el => {
          const probe = document.createElement('span');
          probe.style.backgroundColor = 'rgba(245,245,242,.94)';
          const ctx = document.createElement('canvas').getContext('2d');
          const pixel = color => {
            ctx.clearRect(0,0,1,1); ctx.fillStyle=color; ctx.fillRect(0,0,1,1);
            return Array.from(ctx.getImageData(0,0,1,1).data);
          };
          const style = getComputedStyle(el);
          return {surface:pixel(style.backgroundColor),expected:pixel(probe.style.backgroundColor),
            border:style.borderBottomColor,title:getComputedStyle(el.querySelector('h1')).color};
        });
        assert.deepEqual(palette.surface, palette.expected, label + ': original translucent header');
        assert.equal(palette.title, 'rgb(32, 37, 33)');
        assert.equal(palette.border, 'rgb(217, 221, 217)');
        // The empty-state diagram is decorative. Its single edge must meet both nodes,
        // rather than ending in open space or cutting through the destination box.
        const glyph = page.locator('#canvasEmpty .empty-card > svg');
        assert.equal(await glyph.getAttribute('aria-hidden'),'true');
        assert.ok(await glyph.evaluate(svg => {
          const nodes = svg.querySelectorAll('rect'), edges = svg.querySelectorAll('path');
          if (nodes.length !== 2 || edges.length !== 1) return false;
          const a=nodes[0].getBBox(),b=nodes[1].getBBox(),edge=edges[0];
          const first=edge.getPointAtLength(0),last=edge.getPointAtLength(edge.getTotalLength());
          return Math.abs(first.x-a.x-a.width)<0.1 && Math.abs(first.y-a.y-a.height/2)<0.1
            && Math.abs(last.x-b.x)<0.1 && Math.abs(last.y-b.y-b.height/2)<0.1;
        }), label + ': both ends of the connector are attached');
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
        if (width===320 || width===1360) await checkRecipeControls(page,width);
        if (width===390 || width===1360) await checkPreview(page,width);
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
