const fs = require('fs');
const assert = require('assert');
const html = fs.readFileSync('index.html','utf8');
const app = fs.readFileSync('app.js','utf8');
const features = fs.readFileSync('features.js','utf8');
const css = fs.readFileSync('style.css','utf8');
const panels = ['email','whatsapp','interview','followupEmail','followupWhatsApp'];
assert(html.includes('data-view="additional-documents"'), 'Additional Documents Library nav missing');
assert(app.includes('"additional-documents"'), 'Additional Documents Library must be registered as a navigable view');
assert(html.includes('>Generate Documents</button>'), 'Documents label must say Generate Documents');
assert(html.includes('JobPilot v0.13'), 'Document title must identify v0.13');
for (const panel of panels) {
  assert(html.includes(`data-tool-panel="${panel}"`), `Missing generator panel ${panel}`);
}
assert((html.match(/data-tool-versions/g)||[]).length === 5, 'Each C&P generator needs a draft version selector');
assert(features.includes('if(versions)versions.addEventListener'), 'Draft version handler must be null-safe');
assert(features.includes('window.JobPilotImageTools?.compressFile'), 'Additional document images should use local compression');
assert(app.includes('window.JobPilotImageTools = window.JobPilotImageTools'), 'Shared local image compression helper missing');
assert(app.includes('requiredDocLink${i}') && app.includes('linkedDocumentId'), 'Application checklist must link to library records');
assert(features.includes('data-edit-extra-doc'), 'Additional documents should support editing');
assert(css.includes('.sidebar .nav::-webkit-scrollbar{display:none'), 'Sidebar scrollbar hiding rule missing');
assert(features.includes('AI provider request failed') && features.includes('Gemini request failed'), 'Tailored provider errors missing');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const duplicates = ids.filter((id,i)=>ids.indexOf(id)!==i);
assert.deepStrictEqual([...new Set(duplicates)], [], 'Duplicate HTML IDs found: '+[...new Set(duplicates)].join(', '));
console.log('JobPilot v0.13 static checks: PASS');
console.log('Navigation, all five generator panels, draft version handlers, local compression, linked checklist, library edit, tailored errors, and unique IDs checked.');
