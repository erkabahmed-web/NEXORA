import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { getMessage } from './getMessage.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), 'locales');
const codes = ['en', 'am', 'ti', 'om'];

async function load(code) {
  return JSON.parse(await readFile(resolve(root, code, 'translation.json'), 'utf8'));
}

function flatten(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === 'string' ? [[path, child]] : flatten(child, path);
  });
}

test('all supported locales have identical, non-empty translation keys', async () => {
  const resources = Object.fromEntries(await Promise.all(codes.map(async code => [code, await load(code)])));
  const entries = Object.fromEntries(codes.map(code => [code, flatten(resources[code])]));
  const englishKeys = entries.en.map(([key]) => key).sort();

  for (const code of codes) {
    const localeEntries = entries[code];
    assert.deepEqual(localeEntries.map(([key]) => key).sort(), englishKeys, `${code} key parity`);
    assert.ok(localeEntries.every(([, value]) => value.trim()), `${code} contains an empty translation`);
  }

  for (const code of ['am', 'ti']) {
    const script = /[\u1200-\u137F]/;
    assert.ok(entries[code].some(([, value]) => script.test(value)), `${code} has no Ethiopic text`);
    assert.ok(entries[code].every(([, value]) => !value.includes('⟦')), `${code} contains a missing-translation marker`);
  }
  assert.notDeepEqual(entries.am.map(([, value]) => value), entries.ti.map(([, value]) => value), 'Tigrinya must have its own translations');
  assert.ok(entries.om.every(([, value]) => !/[\u1200-\u137F]/.test(value)), 'Afaan Oromo must use Latin script');

  for (const code of ['am', 'ti', 'om']) {
    const english = new Map(entries.en);
    const unchangedTechnicalTerms = new Set(['language.english', 'login.shift']);
    const identical = entries[code].filter(([key, value]) => value === english.get(key) && !unchangedTechnicalTerms.has(key));
    assert.deepEqual(identical, [], `${code} contains untranslated English values`);
  }
});

test('literal translation calls in application source use defined keys', async () => {
  const sourceRoot = resolve(root, '..', '..');
  const sourceFiles = [];
  async function collect(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) await collect(path);
      else if (/\.(js|jsx)$/.test(entry.name) && !entry.name.endsWith('.test.js')) sourceFiles.push(path);
    }
  }
  await collect(sourceRoot);
  const resources = await Promise.all(codes.map(load));
  const availableKeys = new Set(flatten(resources[0]).map(([key]) => key));
  const missing = [];

  for (const path of sourceFiles) {
    const source = await readFile(path, 'utf8');
    for (const match of source.matchAll(/\bt\(['"]([^'"]+)['"]/g)) {
      if (!availableKeys.has(match[1])) missing.push(`${path}: ${match[1]}`);
    }
  }
  assert.deepEqual(missing, [], 'application source references missing translation keys');
});

test('translation lookup resolves dotted punctuation keys without fallback', async () => {
  const [en, am, ti, om] = await Promise.all(codes.map(load));
  assert.equal(getMessage(am, 'tableMessages.Search categories...'), 'ምድቦችን ፈልግ...');
  assert.equal(getMessage(ti, 'tableMessages.No categories found.'), 'ምድብ ኣይተረኽበን።');
  assert.equal(getMessage(om, 'tableMessages.Search units...'), 'Safartuu barbaadi...');
  assert.equal(getMessage(en, 'systemLibrary.tabs.fieldFormat'), 'Field Format');
  assert.equal(getMessage(en, 'tableMessages.missing.'), undefined);
});

test('requested regional locales support ETB and localized number/date formatting', () => {
  for (const locale of ['en-ET', 'am-ET', 'ti-ET', 'om-ET']) {
    assert.doesNotThrow(() => new Intl.NumberFormat(locale).format(12345.6), locale);
    assert.doesNotThrow(() => new Intl.NumberFormat(locale, { style: 'currency', currency: 'ETB' }).format(123.45), locale);
    assert.doesNotThrow(() => new Intl.DateTimeFormat(locale).format(new Date('2026-12-06T00:00:00Z')), locale);
  }
});
