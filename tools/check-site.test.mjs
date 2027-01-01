import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { validateDocuments } from './check-site.mjs';

const valid = (body = '') => `<!doctype html><html lang="pl"><head><title>Example</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Description"><meta property="og:title" content="Example"><meta property="og:description" content="Description"></head><body>${body}</body></html>`;

test('accepts valid documents and cross-document fragments', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await writeFile(resolve(temp, 'page.html'), valid());
    const errors = await validateDocuments({
      'index.html': valid('<a href="page.html#target">Go</a><img src="logo.png" alt="Logo" width="72" height="64" loading="lazy"><div id="home"></div>'),
      'page.html': valid('<div id="target"></div>'),
    }, temp);
    assert.deepEqual(errors, []);
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('accepts images with positive dimensions and an explicit loading strategy', async () => {
  const errors = await validateDocuments({
    'index.html': valid('<img src="hero.png" alt="Hero" width="640" height="360" loading="eager"><img src="tile.png" alt="Tile" width="320" height="200" loading="lazy">'),
  });
  assert.deepEqual(errors, []);
});

test('reports images with missing, invalid, or non-positive dimensions and loading mode', async () => {
  const errors = await validateDocuments({
    'index.html': valid('<img src="a.png" alt="A"><img src="b.png" alt="B" width="auto" height="0" loading="auto">'),
  });
  assert.equal(errors.filter((error) => error.includes('positive numeric width and height')).length, 2);
  assert.equal(errors.filter((error) => error.includes('must declare loading=')).length, 2);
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

test('rejects local links to directories without an index document', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await mkdir(resolve(temp, 'assets'));
    const errors = await validateDocuments({ 'index.html': valid('<a href="assets">Assets</a>') }, temp);
    assert.ok(errors.some((error) => error.includes('Missing local target or directory index: assets')));
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('accepts directory links when a static index document exists', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await mkdir(resolve(temp, 'docs'));
    await writeFile(resolve(temp, 'docs', 'index.html'), valid());
    const errors = await validateDocuments({ 'index.html': valid('<a href="docs/">Docs</a>') }, temp);
    assert.deepEqual(errors, []);
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('accepts existing file targets with query strings and fragments', async () => {
  const temp = await mkdtemp(resolve(tmpdir(), 'check-site-'));
  try {
    await writeFile(resolve(temp, 'page.html'), valid('<div id="part"></div>'));
    const errors = await validateDocuments({ 'index.html': valid('<a href="page.html?view=full#part">Page</a>') }, temp);
    assert.deepEqual(errors, []);
  } finally { await rm(temp, { recursive: true, force: true }); }
});

test('checks accessible names for links, buttons, and form inputs', async () => {
  const errors = await validateDocuments({ 'index.html': valid('<a href="page.html"><svg aria-hidden="true"></svg></a><button type="button"></button><input id="query"><a href="page.html" aria-label="Open page">🔎</a>') });
  assert.ok(errors.some((error) => error.includes('Link has no accessible name')));
  assert.ok(errors.some((error) => error.includes('Button has no accessible name')));
  assert.ok(errors.some((error) => error.includes('Input has no accessible label')));
  assert.equal(errors.filter((error) => error.includes('accessible name')).length, 2);
});

test('reports missing viewport metadata and broken aria-labelledby references', async () => {
  const html = valid('<a href="page.html" aria-labelledby="missing"></a>').replace('<meta name="viewport" content="width=device-width,initial-scale=1">', '');
  const errors = await validateDocuments({ 'index.html': html });
  assert.ok(errors.some((error) => error.includes('viewport meta')));
  assert.ok(errors.some((error) => error.includes('missing aria-labelledby target')));
});
