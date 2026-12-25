// Source/release contracts; native geometry is checked separately in browser QA.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'app.config.json'), 'utf8'));
const targets = process.argv.includes('--source-only') ? ['src/index.template.html'] :
  ['src/index.template.html', 'dist/index.html', 'dist/index.self-extract.html', 'data-pipeline-builder.html'];
for (const target of targets) {
  let html = fs.readFileSync(path.join(root, target), 'utf8');
  if (target.includes('self-extract') && !html.includes('class="brand-name"')) {
    const payload = html.match(/<script\b[^>]*id="self-extract-payload"[^>]*>([\s\S]*?)<\/script>/)?.[1]
      || html.match(/['"](H4sI[A-Za-z0-9+/=]+)['"]/)?.[1];
    assert.ok(payload, target + ': gzip payload exists');
    html = zlib.gunzipSync(Buffer.from(payload.trim(), 'base64')).toString('utf8');
  }
  const header = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/)[0];
  assert.doesNotMatch(header, /class="version"|>v\d+\.\d+/, target + ': header contains no release label');
  assert.match(header, /<h1 class="brand-name" data-i18n="appName">/);
  assert.match(header, /id="langBtn"/); assert.match(header, /id="helpBtn"/);
  const about = html.match(/<details data-bk-about class="build-details">[\s\S]*?<\/dl>/)[0];
  for (const id of ['buildVersion', 'builtAt']) assert.match(about, new RegExp('id="' + id + '"'));
  assert.match(about, /MIT License/);
  assert.match(html, /new Date\(BUILD_MANIFEST\.generatedAtUtc\)/);
  console.log('PASS header UI: ' + target);
}
