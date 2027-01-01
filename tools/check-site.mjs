#!/usr/bin/env node
// Dependency-free checks for the static site's primary HTML documents.
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const attr = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:(["'])(.*?)\\1|([^\\s>]+))`, 'is'))?.slice(2).find((value) => value !== undefined) ?? null;
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gis'))].map((match) => match[0]);

async function isValidLocalTarget(targetPath) {
  try {
    const targetStat = await stat(targetPath);
    if (targetStat.isFile()) return true;
    if (!targetStat.isDirectory()) return false;
    return (await stat(resolve(targetPath, 'index.html'))).isFile();
  } catch { return false; }
}

export async function validateDocuments(documents, siteRoot = root) {
  const errors = [];
  const idsByDocument = new Map();
  const paths = new Map(Object.keys(documents).map((name) => [name, resolve(siteRoot, name)]));

  for (const [name, html] of Object.entries(documents)) {
    const report = (message) => errors.push(`${name}: ${message}`);
    const idMatches = [...html.matchAll(/\bid\s*=\s*(["'])(.*?)\1/gis)];
    const ids = idMatches.map((match) => match[2]);
    const idSet = new Set(ids);
    idsByDocument.set(name, idSet);

    if (!/^<!doctype html>/i.test(html.trimStart())) report('Missing HTML5 doctype.');
    const htmlTag = tags(html, 'html')[0] ?? '';
    if (!attr(htmlTag, 'lang')?.trim()) report('HTML root must declare a language.');
    if (!/<title>\s*[^<]+\s*<\/title>/i.test(html)) report('Missing or empty document title.');
    const meta = tags(html, 'meta');
    const hasMeta = (key, value) => meta.some((tag) => attr(tag, key)?.toLowerCase() === value && Boolean(attr(tag, 'content')?.trim()));
    if (!hasMeta('name', 'description')) report('Missing or empty meta description.');
    if (!hasMeta('property', 'og:title')) report('Missing or empty og:title.');
    if (!hasMeta('property', 'og:description')) report('Missing or empty og:description.');
    if (!tags(html, 'title').length) report('Missing document title.');
    if (!tags(html, 'meta').some((tag) => attr(tag, 'name')?.toLowerCase() === 'viewport' && Boolean(attr(tag, 'content')?.trim()))) report('Missing or empty viewport meta tag.');

    for (const [index, tag] of tags(html, 'img').entries()) {
      if (attr(tag, 'alt') === null) report(`Image ${index + 1} is missing alt text (use alt="" when decorative).`);
      const width = attr(tag, 'width')?.trim();
      const height = attr(tag, 'height')?.trim();
      if (!width || !/^\d+(?:\.\d+)?$/.test(width) || Number(width) <= 0 || !height || !/^\d+(?:\.\d+)?$/.test(height) || Number(height) <= 0) {
        report(`Image ${index + 1} must declare positive numeric width and height attributes.`);
      }
      const loading = attr(tag, 'loading')?.trim().toLowerCase();
      if (loading !== 'lazy' && loading !== 'eager') report(`Image ${index + 1} must declare loading="lazy" or loading="eager".`);
    }
    const duplicateIds = new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
    for (const duplicate of duplicateIds) report(`Duplicate id: ${duplicate}`);

    // Catch common keyboard and screen-reader failures with small static checks.
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const tag = `<a ${match[1]}>`;
      if (attr(tag, 'href') === null) continue;
      const text = match[2].replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/gi, ' ').trim();
      const label = attr(tag, 'aria-label')?.trim();
      const labelledBy = attr(tag, 'aria-labelledby')?.trim();
      if (!text && !label && !labelledBy) report('Link has no accessible name.');
      if (labelledBy && !labelledBy.split(/\s+/).every((id) => idSet.has(id))) report(`Link references missing aria-labelledby target: ${labelledBy}`);
    }
    for (const match of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button\s*>/gi)) {
      const tag = `<button ${match[1]}>`;
      const text = match[2].replace(/<[^>]*>/g, '').trim();
      if (!text && !attr(tag, 'aria-label')?.trim() && !attr(tag, 'aria-labelledby')?.trim()) report('Button has no accessible name.');
    }
    for (const tag of tags(html, 'input')) {
      const type = (attr(tag, 'type') ?? 'text').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
      const id = attr(tag, 'id');
      const labelled = id && tags(html, 'label').some((label) => attr(label, 'for') === id);
      const wrapped = tags(html, 'label').some((label) => new RegExp(`<input\\b[^>]*\\bid\\s*=\\s*(["'])${id ?? '(?!)'}\\1`, 'i').test(label));
      if (!labelled && !wrapped && !attr(tag, 'aria-label')?.trim() && !attr(tag, 'aria-labelledby')?.trim()) report('Input has no accessible label.');
    }

    for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gis)) {
      const href = match[2].trim();
      if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) continue;
      let url;
      try { url = new URL(href, 'https://local.invalid/'); }
      catch { report(`Invalid local link: ${href}`); continue; }
      let pathname;
      let fragment;
      try { pathname = decodeURIComponent(url.pathname); fragment = decodeURIComponent(url.hash.slice(1)); }
      catch { report(`Invalid local link encoding: ${href}`); continue; }
      const targetName = pathname.replace(/^\/+/, '') || name;
      const targetPath = resolve(siteRoot, targetName);
      if (targetPath !== siteRoot && !targetPath.startsWith(siteRoot + sep)) {
        report(`Local link escapes site root: ${href}`);
        continue;
      }
      if (fragment) {
        if (documents[targetName] === undefined) {
          if (!(await isValidLocalTarget(targetPath))) report(`Missing local target or directory index: ${href}`);
        }
      } else {
        if (!(await isValidLocalTarget(targetPath))) report(`Missing local target or directory index: ${href}`);
      }
    }
  }

  // Validate fragments after collecting IDs from every document, including forward links.
  for (const [name, html] of Object.entries(documents)) {
    for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gis)) {
      const href = match[2].trim();
      if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) continue;
      try {
        const url = new URL(href, 'https://local.invalid/');
        if (!url.hash) continue;
        const targetName = decodeURIComponent(url.pathname).replace(/^\/+/, '') || name;
        const fragment = decodeURIComponent(url.hash.slice(1));
        if (documents[targetName] !== undefined && !idsByDocument.get(targetName)?.has(fragment)) {
          errors.push(`${name}: Broken fragment link: ${href}`);
        }
      } catch { /* Invalid URL was reported in the first pass. */ }
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = ['index.html', 'sz.html'];
  const documents = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(resolve(root, name), 'utf8')])));
  const errors = await validateDocuments(documents);
  if (errors.length) {
    console.error(`Site check failed (${errors.length} issue${errors.length === 1 ? '' : 's'}):`);
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`Site check passed: ${names.join(', ')} have valid metadata, languages, image alternatives, IDs, and local fragments.`);
  }
}
