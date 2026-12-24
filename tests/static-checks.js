'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const features = fs.readFileSync(path.join(root, 'features.js'), 'utf8');
const toolTypes = ['email', 'whatsapp', 'interview', 'followupEmail', 'followupWhatsApp'];
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.strictEqual(new Set(ids).size, ids.length, 'HTML must not contain duplicate IDs');
for (const type of toolTypes) {
  const id = `view-tool-${type}`;
  assert(html.includes(`id="${id}" data-tool-panel="${type}"`), `Missing dedicated page for ${type}`);
  const pageStart = html.indexOf(`id="${id}"`);
  const nextPage = html.indexOf('<section class="view', pageStart + 1);
  const page = html.slice(pageStart, nextPage < 0 ? html.length : nextPage);
  for (const field of ['data-tool-job', 'data-tool-cv', 'data-tool-language', 'data-tool-profile', 'data-tool-instructions', 'data-tool-context', 'data-tool-output', 'data-tool-generate', 'data-tool-save']) {
    assert(page.includes(field), `${type} page missing ${field}`);
  }
  assert(html.includes(`data-tool-view="${id.replace("view-", "")}"`), `Missing navigation item for ${type}`);
}
assert(/\.nav-submenu\[hidden\]\{display:block!important\}/.test(fs.readFileSync(path.join(root, 'style.css'), 'utf8')), 'All submenu groups must remain expanded');
assert(app.includes('function renderApplications()') && app.includes('Showing ${startIndex+1}–${startIndex+pageItems.length} of ${filtered.length}'), 'Application result counts and pagination must be present');
assert(app.includes('sortApplications') && app.includes('methodFilter') && app.includes('followupFilter'), 'Application sort/filter controls must be wired');
assert(features.includes('SELECTED CV CONTENT') && features.includes('DATE AND APPLICATION CONTEXT') && features.includes('ADDITIONAL TASK INSTRUCTIONS'), 'AI prompt must include selected CV, dates, and task instructions');
assert(features.includes('saveDraft(job.id,type,text,true)'), 'Generated tool drafts must save by their own type');
assert(features.includes('data-tool-panel="${e.detail.view.replace'), 'Tool page context preview routing must be wired');
console.log('JobPilot v0.12 static checks: PASS');
console.log(`Dedicated generator pages: ${toolTypes.join(', ')}`);
console.log('Unique HTML IDs, navigation coverage, application controls, and AI context checks passed.');
