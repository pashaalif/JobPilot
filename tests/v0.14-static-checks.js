const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const app = read("app.js");
const features = read("features.js");
const sync = read("sync.js");
const localDb = read("local-db.js");
const checks = [];
function check(name, fn) {
  try { fn(); checks.push({name, status:"PASS"}); }
  catch (e) { checks.push({name, status:"FAIL", error:e.message}); }
}
function functionSource(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert(start >= 0, `Function ${name} not found`);
  const brace = source.indexOf("{", start);
  let depth = 0, quote = "", escaped = false;
  for (let i = brace; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === quote) quote = "";
      continue;
    }
    if (c === "'" || c === '"' || c === "`") { quote = c; continue; }
    if (c === "{") depth++;
    if (c === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Could not extract function ${name}`);
}

check("No duplicate API-key/settings/test bindings in bindPosterEvents", () => {
  const body = functionSource(app, "bindPosterEvents");
  for (const selector of ['$("#addApiKey").addEventListener', '$("#saveAISettings").addEventListener', '$("#testGemini").addEventListener']) {
    assert.strictEqual(body.split(selector).length - 1, 1, `${selector} must appear once`);
  }
  for (const event of ["dragenter","dragover","dragleave","drop"]) assert.strictEqual(body.split(`dropzone.addEventListener("${event}"`).length - 1, 1, `${event} must appear once`);
});
check('No escaped literal-newline joins remain in app.js', () => {
  assert(!/\.join\("\\\\n"\)/.test(app), 'Found .join("\\\\n")');
});
check("prettyDate formats an ISO timestamp", () => {
  const src = functionSource(app, "prettyDate");
  const context = {Date};
  vm.runInNewContext(`${src}; this.prettyDate = prettyDate;`, context);
  const result = context.prettyDate("2026-10-14T05:10:00.000Z");
  assert(result && result !== "Not dated", `Unexpected date: ${result}`);
});
check("Only one CV type selector exists in detail edit form", () => {
  const start = app.indexOf('<form id="detailEditForm"');
  const end = app.indexOf("</form>", start);
  assert(start >= 0 && end > start, "detail form not found");
  const form = app.slice(start, end);
  assert.strictEqual((form.match(/name="cvType"/g)||[]).length, 1);
});
check("Generate document guards non-string typeOverride and click handler passes no event", () => {
  assert(features.includes("let type=(typeof typeOverride==='string'&&typeOverride)?typeOverride:$('#docType').value;"));
  assert(features.includes("$('#generateDoc').addEventListener('click',()=>generate());"));
});
check("Uploaded CV records include updatedAt", () => {
  assert(/extra\.uploaded\.push\(\{[^}]*updatedAt:new Date\(\)\.toISOString\(\)/s.test(features));
});
check("Indonesian WhatsApp phone normalization works", () => {
  const src = functionSource(features, "normalizeWaPhone");
  const context = {};
  vm.runInNewContext(`${src}; this.normalizeWaPhone = normalizeWaPhone;`, context);
  assert.strictEqual(context.normalizeWaPhone("0812-3456-7890"), "6281234567890");
});
check("PDF.js worker URL is configured before PDF extraction", () => {
  assert(features.includes("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"));
  assert(features.indexOf("GlobalWorkerOptions.workerSrc") < features.indexOf("pdfjsLib.getDocument({data:bytes})"));
});
check("Shared AI helper is exposed and used by document generation", () => {
  assert(app.includes("window.JobPilotAI = { generateText: generateTextWithKeyRotation }"));
  assert(features.includes("window.JobPilotAI?.generateText"));
  assert(app.includes("[400, 401, 403, 429].includes(response.status)"));
});
check("Tombstone filtering is applied to applications and extra records", () => {
  assert(sync.includes("deletedIds[item.id]"));
  assert(sync.includes("filter(notDeleted)"));
  assert(sync.includes("mergeApplications(local.applications, cloud.applications, mergedExtra.deletedIds || {})"));
  assert(app.includes("updateDeletedId(id)"));
  assert(features.includes("function recordDeletion(idValue)"));
});
check("Pre-cloud snapshot uses IndexedDB and old localStorage snapshots are migrated", () => {
  assert(sync.includes("jobpilot.v14.preCloudApplyBackup"));
  assert(sync.includes("window.JobPilotLocalDB.putRecord(backupKey, snapshot)"));
  assert(localDb.includes("async putRecord(key,value)"));
  assert(localDb.includes("jobpilot.v12.preMigrationBackup"));
});
check("Storage keys and IndexedDB database name are preserved", () => {
  for (const key of ["jobpilot.v02.applications","jobpilot.v03.geminiSettings","jobpilot.v06.extra","jobpilot.v07.supabaseConfig","jobpilot-local-db"]) {
    assert([app,features,sync,localDb].some(s=>s.includes(key)), `Missing ${key}`);
  }
});
check("Version metadata updated to v0.14", () => {
  assert(sync.includes('appVersion: "0.14"'));
  assert(read("index.html").includes("JobPilot v0.14"));
  assert(read("README.txt").includes("v0.14"));
});

const failed = checks.filter(x => x.status !== "PASS");
console.log(checks.map(x => `${x.status} — ${x.name}${x.error ? `: ${x.error}` : ""}`).join("\n"));
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed.`);
if (failed.length) process.exitCode = 1;
