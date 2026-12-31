#!/usr/bin/env node
// Small dependency-free checks for the static homepage.
import { readFile, access } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = resolve(root, 'index.html');
const html = await readFile(htmlPath, 'utf8');
const errors = [];
const report = (message) => errors.push(message);
const has = (pattern) => pattern.test(html);
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'is'))?.[2] ?? null;
const tags = (name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gis'))].map((match) => match[0]);

if (!/^<!doctype html>/i.test(html.trimStart())) report('Missing HTML5 doctype.');
if (!/<html\b[^>]*\blang=["'][a-z]{2}(?:-[A-Z]{2})?["']/i.test(html)) report('HTML root must declare a language.');
if (!/<title>\s*[^<]+\s*<\/title>/i.test(html)) report('Missing or empty document title.');
if (tags('h1').length !== 1) report(`Expected one h1, found ${tags('h1').length}.`);
if (!tags('main').length) report('Missing main landmark.');
if (!tags('nav').length || tags('nav').some((tag) => !attr(tag, 'aria-label') && !attr(tag, 'aria-labelledby'))) {
  report('Every navigation landmark needs an accessible name.');
}
if (!has(/:focus-visible\s*\{/i)) report('Missing visible keyboard focus styling.');
if (!has(/prefers-reduced-motion\s*:\s*reduce/i)) report('Missing reduced-motion support.');

for (const [index, tag] of tags('img').entries()) {
  if (attr(tag, 'alt') === null) report(`Image ${index + 1} is missing alt text (use alt="" when decorative).`);
}
for (const [index, tag] of tags('svg').entries()) {
  if (attr(tag, 'aria-hidden')?.toLowerCase() === 'true') continue;
  if (attr(tag, 'role') === 'img' && (attr(tag, 'aria-label') || attr(tag, 'aria-labelledby') || /<title\b/i.test(tag))) continue;
  report(`SVG ${index + 1} needs to be hidden from assistive technology or have an accessible name.`);
}
for (const [index, tag] of tags('a').entries()) {
  const href = attr(tag, 'href');
  if (href === null || !href.trim()) report(`Link ${index + 1} has no href.`);
  else if (href.trim() === '#') report(`Link ${index + 1} uses an empty fragment.`);
}
for (const [index, match] of [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button\s*>/gi)].entries()) {
  const tag = `<button ${match[1]}>`;
  const text = match[2].replace(/<[^>]*>/g, '').replace(/&(?:nbsp|#\d+|#x[\da-f]+);/gi, ' ').trim();
  if (!attr(tag, 'aria-label') && !attr(tag, 'aria-labelledby') && !text) {
    report(`Button ${index + 1} has no accessible name.`);
  }
}

const ids = [...html.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gis)].map((match) => match[2]);
const idSet = new Set(ids);
for (const duplicate of ids.filter((id, index) => ids.indexOf(id) !== index)) report(`Duplicate id: ${duplicate}`);
for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gis)) {
  const href = match[2].trim();
  if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) continue;
  let pathname;
  let fragment;
  try {
    const url = new URL(href, 'https://local.invalid/');
    pathname = decodeURIComponent(url.pathname);
    fragment = decodeURIComponent(url.hash.slice(1));
  } catch {
    report(`Invalid local link: ${href}`);
    continue;
  }
  if (fragment && (!pathname || pathname === '/') && !idSet.has(fragment)) {
    report(`Broken fragment link: ${href}`);
    continue;
  }
  const relativePath = pathname.replace(/^\/+/, '') || 'index.html';
  const target = resolve(root, relativePath);
  if (target !== root && !target.startsWith(root + sep)) {
    report(`Local link escapes site root: ${href}`);
    continue;
  }
  try {
    await access(target);
  } catch {
    report(`Missing local target: ${href}`);
  }
  if (fragment && (pathname === '/' || pathname === '')) continue;
  if (fragment && target === htmlPath && !idSet.has(fragment)) report(`Broken fragment link: ${href}`);
}

if (errors.length) {
  console.error(`Site check failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(`Site check passed: ${tags('a').length} links, ${ids.length} IDs, image alternatives, landmarks, keyboard focus, and reduced motion.`);
}
