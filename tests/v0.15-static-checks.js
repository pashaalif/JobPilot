#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const app = read('app.js');
const features = read('features.js');
const css = read('style.css');
const html = read('index.html');
const sync = read('sync.js');
const readme = read('README.txt');
let passed = 0;
const pending = [];
function check(name, fn) {
  pending.push((async () => {
    try { await fn(); passed++; console.log(`PASS ${name}`); }
    catch (e) { console.error(`FAIL ${name}\n  ${e.message}`); process.exitCode = 1; }
  })());
}
function extractFunction(source, signature) {
  const start = source.indexOf(signature);
  assert(start >= 0, `Missing function ${signature}`);
  const brace = source.indexOf('{', start);
  let depth = 0, quote = '', escape = false, template = false, lineComment = false, blockComment = false;
  for (let i = brace; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && n === '/') { blockComment = false; i++; } continue; }
    if (quote) { if (escape) escape = false; else if (c === '\\') escape = true; else if (c === quote) quote = ''; continue; }
    if (c === '/' && n === '/') { lineComment = true; i++; continue; }
    if (c === '/' && n === '*') { blockComment = true; i++; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Could not extract ${signature}`);
}
check('loadApplications marks dataLoadFailed only for localStorage read/JSON parse failures', () => {
  const fn = extractFunction(app, 'function loadApplications()');
  assert.strictEqual((fn.match(/dataLoadFailed\s*=\s*true/g) || []).length, 1);
  assert(fn.indexOf('catch (error)') < fn.indexOf('dataLoadFailed = true'));
  assert(fn.includes('migrationVersion !== "1"'));
  assert(fn.includes('Optional IndexedDB migration snapshot failed'));
  assert(!/putRecord[\s\S]{0,500}dataLoadFailed\s*=\s*true/.test(fn));
});
check('text-only vacancy extraction path is enabled and uses JobPilotAI', () => {
  assert(app.includes('pastedText.length >= 20'));
  assert(app.includes('window.JobPilotAI.generateText(extractionPrompt, 0.1)'));
  assert(app.includes('parseAIJSON(await window.JobPilotAI.generateText'));
  assert(app.includes('description")?.addEventListener("input", updatePosterUI'));
});
check('email draft parsing supports Subject/Subjek/Perihal and removes the subject line from body', () => {
  assert(features.includes('/^(?:subject|subjek|perihal)\\s*:\\s*(.+)$/i'));
  assert(features.includes("parseEmailDraft(out.value"));
  assert(features.includes("parseEmailDraft(text"));
});
check('No Response and required-document CSS rules exist', () => {
  assert(css.includes('.status-no-response{'));
  assert(css.includes('.inline-add-required{'));
  assert(css.includes('.required-document-header{'));
});
check('required documents support add, remove, and preserving the current form draft', () => {
  assert(app.includes('function captureDetailFormDraft(id)'));
  assert(app.includes('id="addRequiredDocument"'));
  assert(app.includes('data-remove-req-doc="${i}"'));
  assert(app.includes('body.querySelectorAll("[data-remove-req-doc]")'));
  assert(app.includes('const currentJob = applications.find(item => item.id === id) || job;'));
  assert(app.includes('captureDetailFormDraft(id);'));
});
check('master profile is persistent and resettable', () => {
  assert(features.includes("const PROFILE_KEY = 'jobpilot.v15.userProfile'"));
  assert(features.includes('function persistMasterProfile(value)'));
  assert(features.includes("$('#resetDocProfile')?.addEventListener"));
  assert(html.includes('id="resetDocProfile"'));
});
check('required storage keys and IndexedDB database remain unchanged', () => {
  for (const key of ['jobpilot.v02.applications','jobpilot.v03.geminiSettings','jobpilot.v06.extra','jobpilot.v07.supabaseConfig','jobpilot-local-db']) {
    assert([app,features,sync,read('local-db.js')].some(src => src.includes(key)), `Missing compatibility key ${key}`);
  }
});
check('version metadata is v0.15', () => {
  assert(html.includes('v0.15'));
  assert(app.includes('version: "0.15"'));
  assert(sync.includes('appVersion: "0.15"'));
  assert(readme.startsWith('JOBPILOT v0.15'));
});
check('pasted-text description input updates extraction button availability', () => {
  const ui = extractFunction(app, 'function updatePosterUI()');
  assert(ui.includes('pastedText.length >= 20'));
  assert(ui.includes('$("#extractPoster").disabled = !canExtract'));
});
check('runtime: Subject/Subjek/Perihal parser extracts subject and strips it from body', () => {
  const fn = extractFunction(features, 'function parseEmailDraft(');
  const context = {};
  vm.runInNewContext(`${fn}; globalThis.parseEmailDraft = parseEmailDraft;`, context);
  const result = context.parseEmailDraft('Subject: Application — Barista\n\nDear Hiring Team,\nThank you.', 'Fallback');
  assert.strictEqual(result.subject, 'Application — Barista');
  assert.strictEqual(result.body, 'Dear Hiring Team,\nThank you.');
  const idResult = context.parseEmailDraft('Subjek: Lamaran Kasir\n\nYth. HRD', 'Fallback');
  assert.strictEqual(idResult.subject, 'Lamaran Kasir');
  assert.strictEqual(idResult.body, 'Yth. HRD');
});
check('runtime: valid localStorage data stays writable when optional IndexedDB snapshot fails', async () => {
  const fn = extractFunction(app, 'function loadApplications()');
  const storage = new Map([
    ['jobpilot.v02.applications', JSON.stringify([{id:'job-1',publicId:'JP-000001',company:'Example',role:'Cashier'}])]
  ]);
  const context = {
    console: { warn() {}, error() {} },
    JSON, Date, Set, Number, String, Math,
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value))
    },
    window: { JobPilotLocalDB: { putRecord: () => Promise.reject(new Error('IndexedDB unavailable')) } },
    makeId: () => 'generated-id',
    showToast: () => {}
  };
  vm.runInNewContext(`const STORAGE_KEY = 'jobpilot.v02.applications'; let dataLoadFailed = false; ${fn}; globalThis.runLoad = () => ({items:loadApplications(), failed:dataLoadFailed});`, context);
  const result = context.runLoad();
  await new Promise(resolve => setImmediate(resolve));
  assert.strictEqual(result.failed, false);
  assert.strictEqual(JSON.parse(storage.get('jobpilot.v02.applications')).length, 1);
  assert.strictEqual(storage.get('jobpilot.v12.migrationVersion'), '1');
});
check('runtime: absent IndexedDB does not block localStorage migration or rewrite a completed migration snapshot', async () => {
  const fn = extractFunction(app, 'function loadApplications()');
  const storage = new Map([
    ['jobpilot.v02.applications', JSON.stringify([{id:'job-2',publicId:'JP-000002',company:'Example',role:'Server'}])],
    ['jobpilot.v12.migrationVersion', '1']
  ]);
  const context = {
    console: { warn() {}, error() {} }, JSON, Date, Set, Number, String, Math,
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value))
    },
    window: {}, makeId: () => 'generated-id', showToast: () => {}
  };
  vm.runInNewContext(`const STORAGE_KEY = 'jobpilot.v02.applications'; let dataLoadFailed = false; ${fn}; globalThis.runLoad = () => ({items:loadApplications(), failed:dataLoadFailed});`, context);
  const result = context.runLoad();
  await new Promise(resolve => setImmediate(resolve));
  assert.strictEqual(result.failed, false);
  assert.strictEqual(storage.get('jobpilot.v12.migrationVersion'), '1');
  assert(!storage.has('jobpilot.v12.preMigrationBackup'));
});
Promise.all(pending).then(() => {
  console.log(`\n${passed} v0.15 checks passed.`);
});
