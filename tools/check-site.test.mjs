import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { validateDocuments } from './check-site.mjs';

const valid = (body = '') => `<!doctype html><html lang="pl"><head><title>Example</title><meta name="description" content="Description"><meta property="og:title" content="Example"><meta property="og:description" content="Description"></head><body>${body}</body></html>`;

test('accepts valid documents and cross-document fragments', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await writeFile(resolve(temp, 'page.html'), valid());
    const errors = await validateDocuments({
      'index.html': valid('<a href="page.html#target">Go</a><img src="logo.png" alt="Logo"><div id="home"></div>'),
      'page.html': valid('<div id="target"></div>'),
    }, temp);
    assert.deepEqual(errors, []);
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('reports broken same-page and cross-page fragments', async () => {
  const errors = await validateDocuments({
    'index.html': valid('<a href="#missing">Nope</a><a href="sz.html#gone">Nope</a>'),
    'sz.html': valid('<div id="here"></div>'),
  });
  assert.equal(errors.filter((error) => error.includes('Broken fragment link')).length, 2);
});

test('reports absent metadata, language, image alt, and duplicate IDs', async () => {
  const html = '<!doctype html><html><head><title>Example</title><meta name="description" content=" "></head><body><img src="x"><div id="dup"></div><div id="dup"></div></body></html>';
  const errors = await validateDocuments({ 'index.html': html });
  assert.ok(errors.some((error) => error.includes('language')));
  assert.ok(errors.some((error) => error.includes('meta description')));
  assert.ok(errors.some((error) => error.includes('og:title')));
  assert.ok(errors.some((error) => error.includes('og:description')));
  assert.ok(errors.some((error) => error.includes('missing alt')));
  assert.ok(errors.some((error) => error.includes('Duplicate id: dup')));
});

test('checks link targets exist on disk', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await mkdir(resolve(temp, 'sub'));
    const errors = await validateDocuments({ 'index.html': valid('<a href="sub/missing.html">Missing</a>') }, temp);
    assert.ok(errors.some((error) => error.includes('Missing local target')));
  } finally { await rm(temp, { recursive: true, force: true }); }
});
