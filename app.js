(() => {
  "use strict";

  const STORAGE_KEY = "jobpilot.v02.applications";
  const AI_SETTINGS_KEY = "jobpilot.v03.geminiSettings";
  const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  let selectedPosterDataUrl = "";
  const views = ["dashboard", "applications", "capture", "documents", "doc-generator", "communications", "cv-library", "additional-documents", "followups", "settings", "tool-email", "tool-whatsapp", "tool-interview", "tool-followupEmail", "tool-followupWhatsApp"];
  let currentPage = 1;
  let dataLoadFailed = false;
  let applications = loadApplications();
  let nextPublicId = 1;
  let toastTimer;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function loadApplications() {
    let saved;
    let parsed;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
      parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) throw new Error("Application data is not an array; original data was left untouched.");
    } catch (error) {
      dataLoadFailed = true;
      console.error("Could not read JobPilot data; original storage will not be overwritten:", error);
      try { showToast("Application data could not be read. Original data is preserved; export or recover it before editing."); } catch {}
      return [];
    }

    // A localStorage read/parse succeeded. Optional IndexedDB recovery must never
    // disable ordinary localStorage saves.
    try {
      const used = new Set(parsed.map(x => x && x.publicId).filter(Boolean));
      let seq = Number(localStorage.getItem("jobpilot.v12.nextApplicationNumber") || 1);
      for (const item of parsed) {
        if (!item || typeof item !== "object") continue;
        if (!item.id) item.id = makeId();
        if (!item.publicId) {
          while (used.has(`JP-${String(seq).padStart(6,"0")}`)) seq++;
          item.publicId = `JP-${String(seq++).padStart(6,"0")}`;
          used.add(item.publicId);
        }
        if (!item.generatedContent || typeof item.generatedContent !== "object") item.generatedContent = {};
        if (!Array.isArray(item.requiredDocuments)) item.requiredDocuments = [];
        if (!item.cvType) item.cvType = "general";
      }

      const migrationVersion = localStorage.getItem("jobpilot.v12.migrationVersion");
      if (saved && migrationVersion !== "1" && parsed.some(x => x && x.publicId)) {
        const backupKey = "jobpilot.v12.preMigrationBackup";
        const snapshot = { createdAt: new Date().toISOString(), raw: saved };
        // Persist the migrated array and one-time marker synchronously so that
        // reloads are deterministic even if IndexedDB is unavailable.
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        localStorage.setItem("jobpilot.v12.nextApplicationNumber", String(seq));
        localStorage.setItem("jobpilot.v12.migrationVersion", "1");
        Promise.resolve()
          .then(() => {
            if (typeof window.JobPilotLocalDB?.putRecord !== "function") throw new Error("IndexedDB recovery storage is unavailable.");
            return window.JobPilotLocalDB.putRecord(backupKey, snapshot);
          })
          .catch(migrationError => console.warn("Optional IndexedDB migration snapshot failed; localStorage data remains available.", migrationError));
      }
    } catch (migrationError) {
      // Only a localStorage write failure should affect the normal save guard.
      if (migrationError && (migrationError.name === "QuotaExceededError" || migrationError.name === "SecurityError")) {
        console.warn("Application migration metadata could not be saved; existing data was read successfully.", migrationError);
      } else {
        console.warn("Application migration encountered a non-fatal issue.", migrationError);
      }
    }
    return parsed;
  }

  function persist() {
    if (dataLoadFailed) { showToast("Save blocked to protect unreadable existing data. Reload or restore a backup first."); return false; }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
      window.dispatchEvent(new CustomEvent("jobpilot:local-data-changed", { detail: { source: "applications" } }));
      return true;
    } catch (error) {
      showToast("Couldn't save data. Browser storage may be unavailable.");
      console.error(error);
      return false;
    }
  }

  function makeId() {
    return (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : `job-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function initials(name) {
    return String(name || "?").trim().split(/\s+/).slice(0, 2).map(word => word[0] || "").join("").toUpperCase();
  }

  function prettyDate(dateString) {
    if (!dateString) return "Not dated";
    const normalized = String(dateString).includes("T") ? String(dateString) : `${dateString}T12:00:00`;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return "Not dated";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function navigate(view) {
    if (!views.includes(view)) return;
    if (view === "followups") { view = "applications"; const f = $("#statusFilter"); if (f) f.value = "followups"; currentPage=1; }
    $$(".view").forEach(section => section.classList.toggle("active", section.id === `view-${view}`));
    const toolView = view.startsWith("tool-");
    $$(".nav-item").forEach(button => {
      const own = button.dataset.view === view;
      const parent = (view === "capture" && button.dataset.view === "dashboard") || ((view === "doc-generator" || view === "cv-library" || view === "additional-documents") && button.dataset.view === "documents") || (toolView && button.dataset.view === "communications");
      button.classList.toggle("active", own || parent);
      button.setAttribute("aria-current", own ? "page" : "false");
    });
    $$(".nav-subitem").forEach(button => {
      const active = button.dataset.view === view || button.dataset.toolView === view;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    // Every submenu is intentionally persistent and expanded, including future groups.
    $$(".nav-submenu").forEach(menu => { menu.hidden = false; menu.setAttribute("aria-hidden", "false"); });
    const titles = { dashboard: "Dashboard", applications: "Applications", capture: "Add a job", documents: "Documents", "doc-generator": "Generate Documents", "additional-documents": "Additional Documents Library", communications: "Communication & Preparation", "cv-library": "CV Library", followups: "Applications", settings: "Settings", "tool-email":"Application Email", "tool-whatsapp":"WhatsApp Message", "tool-interview":"Interview Preparation", "tool-followupEmail":"Follow-up Email", "tool-followupWhatsApp":"Follow-up WhatsApp" };
    $("#pageTitle").textContent = titles[view] || "JobPilot";
    $("#sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (view === "applications") renderApplications();
    if (["documents","doc-generator","communications","cv-library","additional-documents",...views.filter(v=>v.startsWith("tool-"))].includes(view)) window.dispatchEvent(new CustomEvent("jobpilot:workspace-open", {detail:{view}}));
  }

  function statusClass(status) {
    return `status-${String(status || "saved").toLowerCase().replace(/[^a-z]+/g, "-")}`;
  }

  function renderRow(job, compact = false) {
    const title = escapeHTML(job.role);
    const company = escapeHTML(job.company);
    const location = escapeHTML(job.location || "Location not specified");
    const status = escapeHTML(job.status || "Saved");
    const date = prettyDate(job.updatedAt || job.createdAt);
    const cvLabel = ({fnb:"Hospitality",admin:"Customer service / administration",general:"General / digital / creative"})[job.cvType] || job.cvType || "CV type not set";
    return `
      <article class="app-row app-row-clickable" data-open-job="${escapeHTML(job.id)}" tabindex="0" role="button" aria-label="View application details for ${title} at ${company}">
        <div class="company-avatar">${escapeHTML(initials(job.company))}</div>
        <div class="app-info">
          <strong>${title}</strong>
          <small>${company} · ${location}</small>
          <small class="field-hint">${escapeHTML(job.publicId || "ID pending")} · CV: ${escapeHTML(cvLabel)}</small>
          ${job.nextAction ? `<small class="app-next-action">Next: ${escapeHTML(job.nextAction)}</small>` : ""}
          ${job.interviewDate ? `<small class="app-schedule-badge">Interview: ${escapeHTML(prettyDate(job.interviewDate))}</small>` : ""}
          ${job.deadline ? `<small class="app-schedule-badge">Deadline: ${escapeHTML(prettyDate(job.deadline))}</small>` : ""}
          ${job.followUpDate ? `<small class="app-schedule-badge">Follow-up: ${escapeHTML(prettyDate(job.followUpDate))}</small>` : ""}
        </div>
        <div class="app-side">
          <span class="status-pill ${statusClass(status)}">${status}</span>
          <span class="row-date">${date}</span>
          ${compact ? "" : `<div class="row-actions">
            <select aria-label="Change status for ${title}" data-status-id="${escapeHTML(job.id)}">
              ${["Saved", "Applied", "No Response", "Interview", "Offer", "Rejected", "Withdrawn"].map(option => `<option ${option === status ? "selected" : ""}>${option}</option>`).join("")}
            </select>
            <button type="button" data-delete-id="${escapeHTML(job.id)}" aria-label="Delete ${title}" title="Delete application">×</button>
          </div>`}
        </div>
      </article>`;
  }

  function renderRequiredDocumentsHTML(job) {
    let library = {documents:[]};
    try { const parsed = JSON.parse(localStorage.getItem("jobpilot.v06.extra") || "{}"); library.documents = Array.isArray(parsed.documents) ? parsed.documents : []; } catch {}
    const docs = Array.isArray(job.requiredDocuments) ? job.requiredDocuments : [];
    if (!docs.length) return '<p>No requirements extracted yet. Add requirements manually in the application instructions.</p>';
    return docs.map((raw, i) => {
      const doc = typeof raw === "string" ? {name:raw,status:"Needs review",confirmed:false} : (raw || {});
      const name = doc.name || `Required document ${i+1}`;
      const options = ['<option value="">Not linked to a library file</option>', ...library.documents.map(item => `<option value="${escapeHTML(item.id)}" ${doc.linkedDocumentId===item.id?'selected':''}>${escapeHTML(item.name)}${item.expiryDate?` · expires ${escapeHTML(item.expiryDate)}`:''}</option>`)].join("");
      const linked = library.documents.find(item => item.id === doc.linkedDocumentId);
      const expired = linked?.expiryDate && linked.expiryDate < new Date().toISOString().slice(0,10);
      const status = expired ? "Expired" : (linked ? "Available" : (doc.linkedDocumentId ? "Missing" : (doc.status || "Needs review")));
      return `<div class="required-document-row"><div class="required-document-header"><strong>${escapeHTML(name)}</strong><button type="button" class="icon-button" data-remove-req-doc="${i}" aria-label="Remove ${escapeHTML(name)}">Remove</button></div><label class="detail-edit-field"><span>Match library document</span><select name="requiredDocLink${i}">${options}</select></label><label class="detail-edit-field"><span>Status</span><select name="requiredDocStatus${i}">${["Needs review","Available","Missing","Expired","Not required"].map(x=>`<option ${x===status?'selected':''}>${x}</option>`).join("")}</select></label>${linked?`<small class="field-hint">Linked file: ${escapeHTML(linked.filename||linked.name)}</small>`:'<small class="field-hint">Select a file from Additional Documents Library to mark it as available.</small>'}</div>`;
    }).join("");
  }


  function captureDetailFormDraft(id) {
    const currentJob = applications.find(item => item.id === id);
    const form = $("#detailEditForm");
    if (!currentJob || !form) return currentJob;
    const data = new FormData(form);
    const body = $("#detailBody") || document;
    const updated = { ...currentJob };
    for (const [key, value] of data.entries()) {
      if (!key.startsWith("requiredDocStatus") && !key.startsWith("requiredDocLink")) updated[key] = String(value).trim();
    }
    let library = { documents: [] };
    try {
      const parsed = JSON.parse(localStorage.getItem("jobpilot.v06.extra") || "{}");
      library.documents = Array.isArray(parsed.documents) ? parsed.documents : [];
    } catch {}
    updated.requiredDocuments = (Array.isArray(currentJob.requiredDocuments) ? currentJob.requiredDocuments : []).map((raw, i) => {
      const doc = typeof raw === "string" ? { name: raw, status: "Needs review", confirmed: false } : { ...(raw || {}) };
      const linkControl = body.querySelector(`[name="requiredDocLink${i}"]`);
      const statusControl = body.querySelector(`[name="requiredDocStatus${i}"]`);
      const linkedDocumentId = linkControl ? String(linkControl.value || "") : String(doc.linkedDocumentId || "");
      const linked = library.documents.find(item => item.id === linkedDocumentId);
      let status = String(statusControl?.value || doc.status || "Needs review");
      if (!linkControl) { /* The checklist is temporarily not rendered; preserve its existing link. */ }
      else if (linked) {
        doc.linkedDocumentId = linked.id;
        doc.linkedDocumentName = linked.name;
        doc.linkedDocumentExpiry = linked.expiryDate || "";
        status = linked.expiryDate && linked.expiryDate < new Date().toISOString().slice(0, 10) ? "Expired" : (status === "Needs review" || status === "Missing" ? "Available" : status);
      } else if (linkControl) {
        delete doc.linkedDocumentId;
        delete doc.linkedDocumentName;
        delete doc.linkedDocumentExpiry;
      }
      return { ...doc, status };
    });
    applications = applications.map(item => item.id === id ? updated : item);
    return updated;
  }

  function showApplicationDetails(id) {
    const job = applications.find(item => item.id === id);
    if (!job) return;
    const modal = $("#applicationDetail");
    const input = (name, label, value, type="text", full=false) => `<label class="detail-edit-field ${full?'full':''}"><span>${label}</span>${type==='textarea'?`<textarea name="${name}" rows="3">${escapeHTML(value||"")}</textarea>`:`<input name="${name}" type="${type}" value="${escapeHTML(value||"")}" ${type==='date'?'':''}>`}</label>`;
    $("#detailTitle").textContent = job.role || "Job application";
    $("#detailCompany").textContent = [job.publicId || "ID pending", job.company, job.location].filter(Boolean).join(" · ");
    const body = $("#detailBody");
    body.innerHTML = `<form id="detailEditForm" class="detail-edit-form">
      ${input('company','Company',job.company)}${input('role','Job title',job.role)}${input('location','Location',job.location)}
      <label class="detail-edit-field"><span>Status</span><select name="status">${["Saved","Applied","No Response","Interview","Offer","Rejected","Withdrawn"].map(x=>`<option ${x===(job.status||'Saved')?'selected':''}>${x}</option>`).join('')}</select></label>
      ${input('source','Source',job.source)}${input('deadline','Application deadline',job.deadline,'date')}${input('email','Recruiter email',job.email,'email')}${input('whatsapp','WhatsApp contact',job.whatsapp)}
      ${input('recruiterName','Recruiter name',job.recruiterName)}${input('interviewDate','Interview date & time',job.interviewDate,'datetime-local')}${input('followUpDate','Follow-up date',job.followUpDate,'date')}${input('nextAction','Next action',job.nextAction)}
      <label class="detail-edit-field full"><span>CV type</span><select name="cvType"><option value="general" ${job.cvType==='general'?'selected':''}>General / Digital / Creative</option><option value="fnb" ${job.cvType==='fnb'?'selected':''}>Food &amp; Beverage / Hospitality</option><option value="admin" ${job.cvType==='admin'?'selected':''}>Customer Service / Administration</option></select></label>${input('conversationNotes','Recruiter conversation notes',job.conversationNotes,'textarea',true)}${input('requirements','Requirements',job.requirements,'textarea',true)}${input('applicationInstructions','Application instructions',job.applicationInstructions,'textarea',true)}${input('description','Job description',job.description,'textarea',true)}
    </form><section class="activity-history"><h3>Saved job poster</h3>${job.posterDataUrl?`<img src="${job.posterDataUrl}" alt="Saved job poster" style="max-width:100%;max-height:420px;object-fit:contain"><p><a href="${job.posterDataUrl}" download="${escapeHTML((job.publicId||'job')+'-poster.png')}">Open / download poster</a></p>`:'<p>No poster attached.</p>'}<label class="detail-edit-field"><span>Replace poster image (max 1.3 MB)</span><input type="file" id="replaceJobPoster" accept="image/*"></label></section><section class="activity-history"><h3>Required documents · review checklist</h3>${renderRequiredDocumentsHTML(job)}<div class="inline-add-required"><label class="detail-edit-field"><span>Custom required document</span><input id="customRequiredDocumentName" type="text" placeholder="e.g. Surat Keterangan Sehat, NPWP, Paklaring" maxlength="120"></label><button type="button" class="secondary-button" id="addRequiredDocument">+ Add required document</button></div></section><section class="activity-history"><h3>Activity history</h3>${(Array.isArray(job.timeline)?job.timeline:[]).slice().reverse().map(item=>`<p><strong>${escapeHTML(item.type||'Update')}</strong> · ${escapeHTML(new Date(item.at||Date.now()).toLocaleString())}${item.from?` · ${escapeHTML(item.from)} → ${escapeHTML(item.to||'')}`:''}</p>`).join('')||'<p>No activity recorded yet.</p>'}</section>`;
    // datetime-local inputs require a local YYYY-MM-DDTHH:mm value.
    const dt = body.querySelector('[name="interviewDate"]');
    if (dt && job.interviewDate) { const d = new Date(job.interviewDate); if (!Number.isNaN(d.getTime())) dt.value = new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); }
    modal.dataset.jobId = id;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    const replacePosterInput = $("#replaceJobPoster");
    if (replacePosterInput) replacePosterInput.addEventListener("change", async () => {
      const file = replacePosterInput.files && replacePosterInput.files[0];
      if (!file) return;
      if (!file.type.startsWith("image/")) { showToast("Choose a supported image file for the job poster."); replacePosterInput.value = ""; return; }
      try {
        captureDetailFormDraft(id);
        const compressed = await compressImageFile(file, { maxDimension: 1600, targetBytes: 1050000 });
        const dataUrl = compressed.dataUrl;
        captureDetailFormDraft(id);
        const currentJob = applications.find(item => item.id === id) || job;
        const updated = {...currentJob, posterDataUrl:dataUrl, posterImageMeta:{originalBytes:compressed.originalBytes,compressedBytes:compressed.compressedBytes,width:compressed.width,height:compressed.height}, updatedAt:new Date().toISOString()};
        applications = applications.map(item=>item.id===id?updated:item);
        if (!persist()) return;
        renderAll(); showToast("Job poster replaced and saved."); showApplicationDetails(id);
      } catch (error) { console.error(error); showToast("Could not read the poster image. The previous attachment remains unchanged."); }
    });
    $("#addRequiredDocument")?.addEventListener("click", () => {
      const field = $("#customRequiredDocumentName");
      const name = String(field?.value || "").trim();
      if (!name) { showToast("Enter the name of the required document first."); field?.focus(); return; }
      const current = captureDetailFormDraft(id) || applications.find(item => item.id === id);
      if (!current) { showToast("This application could not be found. Close and reopen its details."); return; }
      const docs = Array.isArray(current.requiredDocuments) ? current.requiredDocuments : [];
      if (docs.some(raw => String(typeof raw === "string" ? raw : raw?.name || "").trim().toLowerCase() === name.toLowerCase())) { showToast("That required document is already listed."); return; }
      const updated = {...current, requiredDocuments:[...docs,{name,status:"Needs review",source:"Manually added",confirmed:true,createdAt:new Date().toISOString()}],updatedAt:new Date().toISOString()};
      applications = applications.map(item=>item.id===id?updated:item);
      if (!persist()) return;
      showApplicationDetails(id);
      showToast("Required document added to this application.");
    });
    body.querySelectorAll("[data-remove-req-doc]").forEach(button => button.addEventListener("click", () => {
      const current = captureDetailFormDraft(id) || applications.find(item => item.id === id);
      if (!current) { showToast("This application could not be found. Close and reopen its details."); return; }
      const index = Number(button.dataset.removeReqDoc);
      const docs = Array.isArray(current.requiredDocuments) ? current.requiredDocuments : [];
      if (!Number.isInteger(index) || index < 0 || index >= docs.length) return;
      const updated = { ...current, requiredDocuments: docs.filter((_, i) => i !== index), updatedAt: new Date().toISOString() };
      applications = applications.map(item => item.id === id ? updated : item);
      if (!persist()) return;
      showApplicationDetails(id);
      showToast("Required document removed.");
    }));
    $("#detailSave").onclick = () => {
      const form = $("#detailEditForm"); if (!form.reportValidity()) return;
      const data = new FormData(form);
      const currentJob = applications.find(item => item.id === id) || job;
      const updated = {...currentJob};
      const previousStatus = currentJob.status || "Saved";
      for (const [key,value] of data.entries()) { if (!key.startsWith("requiredDocStatus") && !key.startsWith("requiredDocLink")) updated[key] = String(value).trim(); }
      updated.requiredDocuments = (Array.isArray(currentJob.requiredDocuments)?currentJob.requiredDocuments:[]).map((raw,i)=>{ const doc = typeof raw === "string" ? {name:raw,status:"Needs review",confirmed:false} : {...raw}; const linkedDocumentId=String(body.querySelector(`[name="requiredDocLink${i}"]`)?.value || data.get(`requiredDocLink${i}`) || ""); let library={documents:[]}; try{const parsed=JSON.parse(localStorage.getItem("jobpilot.v06.extra")||"{}");library.documents=Array.isArray(parsed.documents)?parsed.documents:[]}catch{} const linked=library.documents.find(item=>item.id===linkedDocumentId); let status=String(body.querySelector(`[name="requiredDocStatus${i}"]`)?.value || data.get(`requiredDocStatus${i}`) || doc.status || "Needs review"); if(linked){doc.linkedDocumentId=linked.id;doc.linkedDocumentName=linked.name;doc.linkedDocumentExpiry=linked.expiryDate||"";if(linked.expiryDate&&linked.expiryDate<new Date().toISOString().slice(0,10))status="Expired";else if(status==="Needs review"||status==="Missing")status="Available";}else{delete doc.linkedDocumentId;delete doc.linkedDocumentName;delete doc.linkedDocumentExpiry;} return {...doc,status}; });
      const detected = extractRequiredDocuments([updated.applicationInstructions || "", updated.requirements || ""].join("\n"));
      const existingDocs = Array.isArray(updated.requiredDocuments) ? updated.requiredDocuments : [];
      const knownDocNames = new Set(existingDocs.map(raw => String(typeof raw === "string" ? raw : raw?.name || "").trim().toLowerCase()));
      updated.requiredDocuments = [...existingDocs, ...detected.filter(doc => !knownDocNames.has(doc.name.trim().toLowerCase()))];
      const now = new Date().toISOString();
      updated.timeline = Array.isArray(updated.timeline) ? updated.timeline : [];
      if (updated.status !== previousStatus) updated.timeline.push({at:now,type:"status",from:previousStatus,to:updated.status});
      else updated.timeline.push({at:now,type:"details-edited"});
      if (updated.status === "Applied" && previousStatus !== "Applied") updated.appliedAt = now;
      else if (updated.status === "Applied" && !updated.appliedAt) updated.appliedAt = updated.createdAt || now;
      updated.updatedAt = now;
      applications = applications.map(item => item.id === id ? updated : item);
      if (!persist()) return;
      renderAll();
      $("#detailTitle").textContent = updated.role || "Job application";
      $("#detailCompany").textContent = [updated.publicId || "ID pending", updated.company, updated.location].filter(Boolean).join(" · ");
      showToast("Application details saved.");
      showApplicationDetails(id);
    };
    $("#detailMakeDocuments").onclick = () => {
      modal.hidden = true; document.body.classList.remove("modal-open");
      navigate("doc-generator");
      setTimeout(() => { const sel=$("#docJobSelect"); if(sel){sel.value=id; sel.dispatchEvent(new Event("change",{bubbles:true}));} }, 50);
    };
  }
  function closeApplicationDetails() { $("#applicationDetail").hidden = true; document.body.classList.remove("modal-open"); }

  function renderEmpty(title, detail, action = false) {
    return `<div class="empty-state"><strong>${escapeHTML(title)}</strong>${escapeHTML(detail)}${action ? '<br><br><button class="text-button" data-goto="capture">＋ Add your first job</button>' : ""}</div>`;
  }

  function renderDashboard() {
    const total = applications.length;
    const progress = applications.filter(job => ["Saved", "Applied"].includes(job.status)).length;
    const interviews = applications.filter(job => job.status === "Interview").length;
    const offers = applications.filter(job => job.status === "Offer").length;
    $("#statTotal").textContent = total;
    $("#statProgress").textContent = progress;
    $("#statInterviews").textContent = interviews;
    $("#statOffers").textContent = offers;

    const recent = [...applications].sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "")).slice(0, 5);
    $("#recentList").innerHTML = recent.length
      ? recent.map(job => renderRow(job, true)).join("")
      : renderEmpty("Your job search starts here", "Add a vacancy to create your first application record.", true);
  }

  function renderApplications() {
    const query = ($("#searchInput").value || "").trim().toLowerCase();
    const status = $("#statusFilter").value;
    const method = $("#methodFilter")?.value || "all";
    const followup = $("#followupFilter")?.value || "all";
    const sort = $("#sortApplications")?.value || "newest";
    const now = new Date(); now.setHours(0,0,0,0);
    const filtered = [...applications]
      .filter(job => status === "all" || (status === "followups" ? (Math.floor((Date.now()-new Date(job.followUpDate || job.appliedAt || job.createdAt || Date.now()).getTime())/86400000)>=7 && ["Applied","Interview"].includes(job.status)) : job.status === status))
      .filter(job => method === "all" || (job.source || "Other") === method)
      .filter(job => followup === "all" || (followup === "due" ? !!job.followUpDate && new Date(job.followUpDate+"T23:59:59") <= new Date() : followup === "scheduled" ? !!job.followUpDate && new Date(job.followUpDate+"T23:59:59") > new Date() : !job.followUpDate))
      .filter(job => [job.company, job.role, job.location, job.description].some(value => String(value || "").toLowerCase().includes(query)));
    const dateValue = value => { const d = Date.parse(value || ""); return Number.isFinite(d) ? d : null; };
    filtered.sort((a,b)=>{
      if(sort==='company') return String(a.company||'').localeCompare(String(b.company||''));
      if(sort==='title') return String(a.role||'').localeCompare(String(b.role||''));
      const keys = sort==='oldest' ? ['createdAt','appliedAt'] : sort==='interview' ? ['interviewDate'] : sort==='followup' ? ['followUpDate'] : sort==='deadline' ? ['deadline'] : sort==='updated' ? ['updatedAt','createdAt'] : ['createdAt','appliedAt'];
      const av=dateValue(a[keys[0]]) ?? dateValue(a[keys[1]]); const bv=dateValue(b[keys[0]]) ?? dateValue(b[keys[1]]);
      if(av===null && bv===null) return 0; if(av===null) return 1; if(bv===null) return -1;
      if(sort==='oldest') return av-bv; if(sort==='interview'||sort==='followup'||sort==='deadline') return av-bv; return bv-av;
    });
    const size = Math.max(1, Number($("#pageSize")?.value || 20));
    const pages = Math.max(1, Math.ceil(filtered.length/size)); currentPage = Math.min(currentPage,pages);
    const startIndex = (currentPage-1)*size, pageItems = filtered.slice(startIndex,startIndex+size);
    $("#resultCount").textContent = filtered.length ? `Showing ${startIndex+1}–${startIndex+pageItems.length} of ${filtered.length} ${filtered.length===1?'application':'applications'}` : `Showing 0 of 0 applications`;
    if($("#pageSummary")) $("#pageSummary").textContent = `Page ${currentPage} of ${pages}`;
    if($("#prevPage")) $("#prevPage").disabled = currentPage<=1;
    if($("#nextPage")) $("#nextPage").disabled = currentPage>=pages;
    $("#allApplications").innerHTML = pageItems.length
      ? pageItems.map(job => renderRow(job, false)).join("")
      : renderEmpty(applications.length ? "No matching applications" : "No applications yet", applications.length ? "Try another search or status filter." : "Capture your first job to start tracking it.", !applications.length);
  }

  function renderAll() {
    renderDashboard();
    renderApplications();
  }

  function resetForm() {
    $("#jobForm").reset();
    $("#jobForm").elements.status.value = "Saved";
    clearPoster(false);
    $("#extractionReview").hidden = true;
    setAIStatus("Add a Gemini API key in Settings before using extraction.", "info");
  }

  function openCapture() {
    resetForm();
    navigate("capture");
    setTimeout(() => $("#jobForm").elements.company.focus(), 100);
  }

  function suggestCvType(role, description) {
    const text = (role + " " + description).toLowerCase();
    if (/restaurant|waiter|waitress|barista|kitchen|food|beverage|hospitality|hotel|server/.test(text)) return "fnb";
    if (/admin|administr|customer service|customer support|reception|front office|data entry|clerk|call center/.test(text)) return "admin";
    return "general";
  }
  function extractRequiredDocuments(text) {
    const lower = String(text || "").toLowerCase();
    const found = [];
    const add = name => { if (!found.some(x => x.name.toLowerCase() === name.toLowerCase())) found.push({name, status:"Needs review", source:"Job instructions", confirmed:false}); };
    if (/\b(surat lamaran|lamaran kerja|application letter|cover letter)\b/i.test(lower)) add("Cover letter");
    if (/\b(cv|curriculum vitae|daftar riwayat hidup)\b/i.test(lower)) add("CV");
    const known = [["SKCK",/\bskck\b/i],["Ijazah",/\b(ijazah|diploma)\b/i],["Transkrip nilai",/transkrip nilai/i],["KTP",/\bktp\b/i],["Pas foto",/pas foto|pasfoto/i],["Sertifikat",/sertifikat|certificate/i],["Portofolio",/portofolio|portfolio/i]];
    known.forEach(([name,re])=>{if(re.test(lower))add(name)});
    return found;
  }

  function saveJob(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const company = String(data.get("company") || "").trim();
    const role = String(data.get("role") || "").trim();
    if (!company || !role) {
      showToast("Company name and job title are required.");
      return;
    }

    const duplicate = applications.find(item => String(item.company||'').trim().toLowerCase() === company.toLowerCase() && String(item.role||'').trim().toLowerCase() === role.toLowerCase());
    if (duplicate && !window.confirm(`A similar application already exists: ${duplicate.role} at ${duplicate.company}. Save another record anyway?`)) return;
    if (selectedPosterDataUrl && selectedPosterDataUrl.length > 1800000) {
      showToast("The compressed poster still exceeds the safe local storage limit. Choose a smaller image; your existing records are unchanged.");
      return;
    }
    const now = new Date().toISOString();
    let publicSeq = Number(localStorage.getItem("jobpilot.v12.nextApplicationNumber") || 1);
    const existingPublicIds = new Set(applications.map(x => x.publicId).filter(Boolean));
    while (existingPublicIds.has(`JP-${String(publicSeq).padStart(6,"0")}`)) publicSeq++;
    const publicId = `JP-${String(publicSeq).padStart(6,"0")}`;
    localStorage.setItem("jobpilot.v12.nextApplicationNumber", String(publicSeq + 1));
    const job = {
      id: makeId(),
      publicId,
      cvType: String(data.get("cvType") || suggestCvType(String(data.get("role")||""), String(data.get("description")||""))),
      posterDataUrl: selectedPosterDataUrl || "",
      requiredDocuments: extractRequiredDocuments(String(data.get("applicationInstructions")||"") + "\n" + String(data.get("requirements")||"")),
      company,
      role,
      location: String(data.get("location") || "").trim(),
      source: String(data.get("source") || "Job poster"),
      email: String(data.get("email") || "").trim(),
      whatsapp: String(data.get("whatsapp") || "").trim(),
      recruiterName: String(data.get("recruiterName") || "").trim(),
      deadline: String(data.get("deadline") || ""),
      interviewDate: String(data.get("interviewDate") || ""),
      followUpDate: String(data.get("followUpDate") || ""),
      conversationNotes: String(data.get("conversationNotes") || "").trim(),
      status: String(data.get("status") || "Saved"),
      appliedAt: String(data.get("status") || "Saved") === "Applied" ? now : "",
      description: String(data.get("description") || "").trim(),
      requirements: String(data.get("requirements") || "").trim(),
      applicationInstructions: String(data.get("applicationInstructions") || "").trim(),
      nextAction: String(data.get("nextAction") || "").trim(),
      createdAt: now,
      timeline: [{at:now,type:"created",status:String(data.get("status")||"Saved")}],
      updatedAt: now
    };

    applications.unshift(job);
    if (persist()) {
      renderAll();
      resetForm();
      navigate("applications");
      showToast("Job saved to JobPilot.");
    } else {
      applications = applications.filter(item => item.id !== job.id);
      renderAll();
    }
  }

  function updateStatus(id, status) {
    const job = applications.find(item => item.id === id);
    if (!job) return;
    const now = new Date().toISOString();
    if (status !== job.status) { job.timeline = Array.isArray(job.timeline) ? job.timeline : []; job.timeline.push({at:now,type:"status",from:job.status||"Saved",to:status}); }
    if (status === "Applied" && job.status !== "Applied") job.appliedAt = now;
    if (status !== "Applied" && job.status === "Applied") job.appliedAt = job.appliedAt || job.updatedAt || now;
    job.status = status;
    job.updatedAt = now;
    if (persist()) {
      renderAll();
      showToast(`Status updated to ${status}.`);
    }
  }

  function updateDeletedId(id, deletedAt = new Date().toISOString()) {
    try {
      const extra = JSON.parse(localStorage.getItem("jobpilot.v06.extra") || '{"uploaded":[],"documents":[]}');
      extra.deletedIds = extra.deletedIds && typeof extra.deletedIds === "object" ? extra.deletedIds : {};
      if (deletedAt) extra.deletedIds[id] = deletedAt; else delete extra.deletedIds[id];
      localStorage.setItem("jobpilot.v06.extra", JSON.stringify(extra));
      window.dispatchEvent(new CustomEvent("jobpilot:local-data-changed", {detail:{source:"extra"}}));
    } catch (error) { console.warn("Could not persist deletion tombstone", error); showToast("The item was removed locally, but its deletion marker could not be saved. Sync may restore it."); }
  }

  function deleteJob(id) {
    const job = applications.find(item => item.id === id);
    if (!job) return;
    if (!window.confirm(`Delete the application for "${job.role}" at "${job.company}"? This cannot be undone.`)) return;
    const deletedIndex = applications.findIndex(item => item.id === id);
    const deletedJob = applications[deletedIndex];
    applications = applications.filter(item => item.id !== id);
    if (persist()) {
      updateDeletedId(id);
      renderAll();
      const toast = $("#toast"); toast.innerHTML = 'Application deleted. <button type="button" id="undoDelete" class="undo-delete">Undo</button>'; toast.classList.add("show");
      $("#undoDelete")?.addEventListener("click",()=>{updateDeletedId(id, null);deletedJob.updatedAt=new Date().toISOString();applications.splice(Math.min(deletedIndex,applications.length),0,deletedJob);persist();renderAll();toast.classList.remove("show");showToast("Application restored.");});
    }
  }

  function exportData() {
    const backup = {
      app: "JobPilot",
      version: "0.15",
      exportedAt: new Date().toISOString(),
      applications,
      indexedDBRecords: null,
      extra: (()=>{try{return JSON.parse(localStorage.getItem("jobpilot.v06.extra")||"{\"uploaded\":[]}")}catch{return {uploaded:[]}}})()
    };
    Promise.resolve(window.JobPilotLocalDB?.exportAll?.()).then(rows => {
      backup.indexedDBRecords = rows || [];
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url;
      link.download = `jobpilot-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000);
      showToast("JSON backup exported, including local database records where available.");
    }).catch(()=>showToast("Could not export the local database records."));
  }

  function clearData() {
    if (!applications.length) {
      showToast("There is no local data to clear.");
      return;
    }
    const confirmed = window.confirm("Permanently delete all JobPilot applications saved in this browser? Export a backup first if you need one.");
    if (!confirmed) return;
    applications = [];
    if (persist()) {
      renderAll();
      showToast("Local JobPilot data cleared.");
    }
  }


  function getAISettings() {
    try {
      const value = JSON.parse(localStorage.getItem(AI_SETTINGS_KEY) || "{}");
      let profiles = Array.isArray(value.profiles) ? value.profiles : null;
      if (!profiles) {
        const keys = Array.isArray(value.keys) ? value.keys : [];
        profiles = keys.map((item, i) => ({id:item.id||`legacy-${i}`,name:item.label||`Imported profile ${i+1}`,provider:value.provider==="openai"?"openai":"gemini",baseUrl:value.baseUrl||"https://openrouter.ai/api/v1",model:value.model||"gemini-3.1-flash-lite",apiKey:item.key||"",active:Boolean(item.active)||item.id===value.activeKeyId}));
        if (profiles.length && !profiles.some(x=>x.active)) profiles[0].active=true;
        const active=profiles.find(x=>x.active);
        const migrated={...value,profiles,activeProfileId:active?.id||""};
        localStorage.setItem(AI_SETTINGS_KEY,JSON.stringify(migrated));
      }
      const active = profiles.find(x=>x.id===value.activeProfileId)||profiles.find(x=>x.active)||profiles[0]||{};
      return {provider:active.provider||value.provider||"gemini",baseUrl:active.baseUrl||value.baseUrl||"https://openrouter.ai/api/v1",model:active.model||value.model||"gemini-3.1-flash-lite",activeKeyId:active.id||value.activeKeyId||"",keys:profiles.map(x=>({id:x.id,label:x.name,key:x.apiKey||"",active:x.id===active.id})),profiles,activeProfileId:active.id||""};
    } catch { return {provider:"gemini",baseUrl:"https://openrouter.ai/api/v1",model:"gemini-3.1-flash-lite",activeKeyId:"",keys:[],profiles:[],activeProfileId:""}; }
  }

  function saveAISettings(silent = false) {
    const provider = $("#aiProvider") ? $("#aiProvider").value : "gemini";
    const baseUrl = (($("#aiBaseUrl") && $("#aiBaseUrl").value) || "https://openrouter.ai/api/v1").trim().replace(/\/+$/, "");
    const model = ($("#aiModel").value || "").trim();
    if (!model) {
      $("#aiSettingsStatus").textContent = "Enter a model ID.";
      return false;
    }
    if (provider === "openai" && !/^https?:\/\//i.test(baseUrl)) {
      $("#aiSettingsStatus").textContent = "Enter a valid API base URL.";
      return false;
    }

    const cards = $$(".api-key-card");
    const keys = cards.map(card => ({
      id: card.dataset.keyId,
      label: ($('[data-key-label]', card).value || "").trim() || "Gemini key",
      key: ($('[data-key-value]', card).value || "").trim(),
      active: $('[data-key-active]', card).checked
    })).filter(item => item.key);

    if (keys.length && !keys.some(item => item.active)) keys[0].active = true;
    const active = keys.find(item => item.active);
    const settings = { provider, baseUrl, model, keys, activeKeyId: active ? active.id : "" };

    try {
      const previous = getAISettings();
      const profiles = previous.profiles || [];
      localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify({...settings,profiles,activeProfileId:previous.activeProfileId||settings.activeKeyId}));
      $("#aiSettingsStatus").textContent = keys.length
        ? `${keys.length} API key${keys.length === 1 ? "" : "s"} saved in this browser.`
        : "No API keys saved. Add a key to enable extraction.";
      if (!silent) showToast("Gemini settings saved.");
      setAIStatus(keys.length
        ? `Gemini configured with ${keys.length} saved key${keys.length === 1 ? "" : "s"}.`
        : "Add a Gemini API key in Settings before using extraction.", "info");
      return true;
    } catch (error) {
      $("#aiSettingsStatus").textContent = "Could not save settings. Browser storage may be full.";
      return false;
    }
  }

  function renderKeyCards(keys = []) {
    const container = $("#apiKeyList");
    container.innerHTML = "";
    if (!keys.length) {
      container.innerHTML = '<div class="key-empty">No keys added yet. Tap “Add key” to start.</div>';
      return;
    }
    keys.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "api-key-card";
      card.dataset.keyId = item.id || `key-${Date.now()}-${index}`;
      card.innerHTML = `
        <label>Key label
          <input type="text" data-key-label maxlength="60" placeholder="e.g. Main key" autocomplete="off">
        </label>
        <label>Google AI Studio API key
          <input type="password" data-key-value autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste API key here">
        </label>
        <div class="key-card-actions">
          <label><input type="radio" name="activeGeminiKey" data-key-active> Use first</label>
          <button type="button" class="key-remove">Remove key</button>
        </div>`;
      $('[data-key-label]', card).value = item.label || `Key ${index + 1}`;
      $('[data-key-value]', card).value = item.key || "";
      $('[data-key-active]', card).checked = Boolean(item.active) || (!keys.some(key => key.active) && index === 0);
      $('[data-key-active]', card).setAttribute("aria-label", "Select active API key");
      $('[data-key-active]', card).addEventListener("change", () => {
        $$(".api-key-card [data-key-active]").forEach(radio => { radio.checked = radio === $('[data-key-active]', card); });
      });
      $(".key-remove", card).addEventListener("click", () => {
        card.remove();
        if (!$("#apiKeyList").querySelector(".api-key-card")) {
          $("#apiKeyList").innerHTML = '<div class="key-empty">No keys added yet. Tap “Add key” to start.</div>';
        }
        saveAISettings(true);
      });
      container.appendChild(card);
    });
  }

  function addKeyCard(item = {}) {
    const existing = $$(".api-key-card").map(card => ({
      id: card.dataset.keyId,
      label: $('[data-key-label]', card).value,
      key: $('[data-key-value]', card).value,
      active: $('[data-key-active]', card).checked
    }));
    existing.push({
      id: item.id || `key-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      label: item.label || `Key ${existing.length + 1}`,
      key: item.key || "",
      active: item.active || existing.length === 0
    });
    renderKeyCards(existing);
    const last = $("#apiKeyList").lastElementChild;
    if (last) $('[data-key-value]', last)?.focus();
  }

  async function testGemini() {
    if (!saveAISettings(true)) return;
    const settings = getAISettings();
    const activeProfile=(settings.profiles||[]).find(item=>item.id===settings.activeProfileId);
    const key = activeProfile ? {id:activeProfile.id,key:activeProfile.apiKey} : (settings.keys.find(item => item.id === settings.activeKeyId) || settings.keys[0]);
    const model = activeProfile?.model || settings.model;
    const provider = activeProfile?.provider || settings.provider;
    const baseUrl = activeProfile?.baseUrl || settings.baseUrl;
    if (!key) {
      $("#aiSettingsStatus").textContent = "Add and save at least one API key first.";
      return;
    }
    $("#aiSettingsStatus").textContent = "Testing connection…";
    try {
      let response;
      if (provider === "openai") {
        const root = baseUrl.replace(/\/+$/, "");
        response = await fetch(`${root}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key.key}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: 'Reply only "OK".' }], max_tokens: 8 })
        });
      } else {
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key.key },
          body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply only "OK".' }] }], generationConfig: { maxOutputTokens: 8 } })
        });
      }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message || `HTTP ${response.status}`);
      $("#aiSettingsStatus").textContent = `Connection successful with ${settings.model}.`;
      showToast("AI connection successful.");
    } catch (error) {
      $("#aiSettingsStatus").textContent = `Connection failed: ${error.message}. If the error mentions CORS, this provider needs a proxy/backend.`;
    }
  }

  let editingProfileId = "";
  function renderAIProfiles(){const box=$("#aiProfileList");if(!box)return;const settings=getAISettings();box.innerHTML=(settings.profiles||[]).map(profile=>`<div class="ai-profile-card ${profile.active?'active':''}"><label><input type="radio" name="activeAIProfile" data-activate-profile="${escapeHTML(profile.id)}" ${profile.active?'checked':''}> <strong>${escapeHTML(profile.name||'Unnamed profile')}</strong></label><small>${escapeHTML(profile.provider||'gemini')} · ${escapeHTML(profile.model||'No model')} · ${profile.apiKey?'Key configured':'No key'}</small><div><button type="button" class="text-button" data-edit-profile="${escapeHTML(profile.id)}">Edit</button><button type="button" class="text-button" data-delete-profile="${escapeHTML(profile.id)}">Delete</button></div></div>`).join('')||'<p class="field-hint">No profiles saved yet. Add a profile or use the migrated legacy settings.</p>';box.querySelectorAll('[data-activate-profile]').forEach(el=>el.addEventListener('change',()=>{const all=getAISettings();all.profiles=all.profiles.map(x=>({...x,active:x.id===el.dataset.activateProfile}));all.activeProfileId=el.dataset.activateProfile;const a=all.profiles.find(x=>x.active);localStorage.setItem(AI_SETTINGS_KEY,JSON.stringify({...all,provider:a.provider,baseUrl:a.baseUrl,model:a.model,activeKeyId:a.id,keys:all.profiles.map(x=>({id:x.id,label:x.name,key:x.apiKey,active:x.active}))}));renderAIProfiles();loadAISettingsUI();}));box.querySelectorAll('[data-edit-profile]').forEach(el=>el.addEventListener('click',()=>{const x=getAISettings().profiles.find(y=>y.id===el.dataset.editProfile);if(!x)return;editingProfileId=x.id;$('#aiProfileName').value=x.name||'';$('#aiProfileProvider').value=x.provider||'gemini';$('#aiProfileBaseUrl').value=x.baseUrl||'';$('#aiProfileModel').value=x.model||'';$('#aiProfileKey').value=x.apiKey||'';$('#saveAIProfile').textContent='Update profile';}));box.querySelectorAll('[data-delete-profile]').forEach(el=>el.addEventListener('click',()=>{if(!confirm('Delete this AI profile?'))return;const all=getAISettings();all.profiles=all.profiles.filter(x=>x.id!==el.dataset.deleteProfile);if(all.profiles.length&&!all.profiles.some(x=>x.active))all.profiles[0].active=true;const a=all.profiles.find(x=>x.active)||{};localStorage.setItem(AI_SETTINGS_KEY,JSON.stringify({...all,activeProfileId:a.id||'',provider:a.provider||'gemini',baseUrl:a.baseUrl||'',model:a.model||'',keys:all.profiles.map(x=>({id:x.id,label:x.name,key:x.apiKey,active:x.active}))}));renderAIProfiles();loadAISettingsUI();}));}
  function saveAIProfile(){const name=$('#aiProfileName').value.trim(),provider=$('#aiProfileProvider').value,baseUrl=$('#aiProfileBaseUrl').value.trim().replace(/\/+$/,''),model=$('#aiProfileModel').value.trim(),apiKey=$('#aiProfileKey').value.trim();if(!name||!model||!apiKey){$('#aiSettingsStatus').textContent='Profile name, model ID, and API key are required.';return}if(provider==='openai'&&!/^https?:\/\//i.test(baseUrl)){$('#aiSettingsStatus').textContent='Enter a valid API base URL for OpenAI-compatible providers.';return}const all=getAISettings(),id=editingProfileId||`profile-${Date.now()}-${Math.random().toString(16).slice(2)}`,prior=all.profiles.find(x=>x.id===id);const profile={id,name,provider,baseUrl:provider==='openai'?baseUrl:'',model,apiKey,active:prior?prior.active:!all.profiles.some(x=>x.active)};let profiles=prior?all.profiles.map(x=>x.id===id?profile:x):[...all.profiles,profile];if(!profiles.some(x=>x.active))profiles[0].active=true;const a=profiles.find(x=>x.active);localStorage.setItem(AI_SETTINGS_KEY,JSON.stringify({...all,profiles,activeProfileId:a.id,provider:a.provider,baseUrl:a.baseUrl,model:a.model,activeKeyId:a.id,keys:profiles.map(x=>({id:x.id,label:x.name,key:x.apiKey,active:x.active}))}));editingProfileId='';$('#aiProfileName').value='';$('#aiProfileBaseUrl').value='';$('#aiProfileModel').value='';$('#aiProfileKey').value='';$('#saveAIProfile').textContent='Save profile';renderAIProfiles();loadAISettingsUI();$('#aiSettingsStatus').textContent='AI profile saved.';}

  function loadAISettingsUI() {
    const settings = getAISettings();
    if ($("#aiProvider")) $("#aiProvider").value = settings.provider || "gemini";
    if ($("#aiBaseUrl")) $("#aiBaseUrl").value = settings.baseUrl || "https://openrouter.ai/api/v1";
    $("#aiModel").value = settings.model;
    renderKeyCards(settings.keys);
    renderAIProfiles();
    $("#aiSettingsStatus").textContent = settings.keys.length
      ? `${settings.keys.length} API key${settings.keys.length === 1 ? "" : "s"} loaded from this browser.`
      : "No API keys saved.";
    setAIStatus(settings.keys.length
      ? `Gemini configured with ${settings.keys.length} saved key${settings.keys.length === 1 ? "" : "s"}.`
      : "Add a Gemini API key in Settings before using extraction.", "info");
  }


  function setAIStatus(message, kind = "info") {
    const status = $("#aiStatus");
    if (!status) return;
    status.textContent = message;
    status.className = `ai-status ${kind}`;
  }

  function updatePosterUI() {
    const hasImage = Boolean(selectedPosterDataUrl);
    const pastedText = String($("#jobForm")?.elements?.namedItem("description")?.value || "").trim();
    const canExtract = hasImage || pastedText.length >= 20;
    $("#posterEmpty").hidden = hasImage;
    $("#posterPreview").hidden = !hasImage;
    $("#posterPreview").src = hasImage ? selectedPosterDataUrl : "";
    $("#removePoster").hidden = !hasImage;
    $("#extractPoster").disabled = !canExtract;
    $("#posterDropzone").classList.toggle("has-image", hasImage);
    $("#extractPoster").title = canExtract ? (hasImage ? "Extract vacancy details from the poster image" : "Extract vacancy details from pasted job text") : "Add a poster image or paste at least 20 characters of vacancy text";
  }

  function clearPoster(showMessage = true) {
    selectedPosterDataUrl = "";
    $("#posterFile").value = "";
    updatePosterUI();
    if (showMessage) setAIStatus("Poster image removed.", "info");
  }

  async function compressImageFile(file, options = {}) {
    const maxDimension = options.maxDimension || 1600;
    const targetBytes = options.targetBytes || 1300000;
    if (!file || !file.type || !file.type.startsWith("image/")) throw new Error("Choose a supported image file.");
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("This browser cannot process the image.");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      let quality = 0.82;
      let blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      while (blob && blob.size > targetBytes && quality > 0.48) {
        quality = Math.max(0.48, quality - 0.1);
        blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      }
      if (!blob) throw new Error("The browser could not encode the image.");
      const dataUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || "")); reader.onerror = () => reject(new Error("Compressed image could not be read.")); reader.readAsDataURL(blob); });
      return { dataUrl, originalBytes: file.size, compressedBytes: blob.size, width: canvas.width, height: canvas.height, mimeType: "image/jpeg" };
    } finally { bitmap.close?.(); }
  }
  window.JobPilotImageTools = window.JobPilotImageTools || { compressFile: compressImageFile };

  async function loadPosterFile(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith("image/")) { setAIStatus("That file is not recognized as an image. Choose JPG, PNG, or WEBP.", "error"); return; }
    if (file.size > MAX_IMAGE_BYTES) { setAIStatus("This image exceeds the 8 MB processing limit. Choose a smaller image or resize it first.", "error"); return; }
    try {
      const result = await compressImageFile(file, { maxDimension: 1600, targetBytes: 1050000 });
      selectedPosterDataUrl = result.dataUrl;
      updatePosterUI();
      const reduction = Math.max(0, Math.round((1 - result.compressedBytes / Math.max(1, result.originalBytes)) * 100));
      setAIStatus(`Image ready (${(result.originalBytes/1024).toFixed(0)} KB → ${(result.compressedBytes/1024).toFixed(0)} KB, ${reduction}% smaller). Review the preview, then extract details.`, "success");
    } catch (error) { console.error(error); setAIStatus("Image compression failed. The previously saved poster, if any, has not been changed. Try another image or a smaller file.", "error"); }
  }

  async function extractPoster() {
    const vacancyText = String($("#jobForm")?.elements?.namedItem("description")?.value || "").trim();
    const hasImage = Boolean(selectedPosterDataUrl);
    if (!hasImage && vacancyText.length < 20) {
      setAIStatus("Add a poster image or paste at least 20 characters of vacancy text first.", "error");
      return;
    }
    const settings = getAISettings();
    if (!settings.keys.some(item => item && item.key && item.key.trim())) {
      setAIStatus("Add and save an API key in Settings first.", "error");
      return;
    }
    const button = $("#extractPoster");
    button.disabled = true;
    button.textContent = "Extracting…";
    setAIStatus(hasImage ? "Sending poster to the selected AI provider…" : "Extracting vacancy details from pasted text…", "info");
    $("#extractionReview").hidden = true;
    try {
      const extractionPrompt = `Extract job vacancy details from the following pasted vacancy text. Return only valid JSON with fields company, role, location, email, whatsapp, deadline, source, description, requirements, applicationInstructions, nextAction, notes, missingFields. Use arrays for requirements, applicationInstructions, and missingFields. Preserve the source language where possible. Do not invent details; use empty strings or arrays for unknown values.\n\nVACANCY TEXT:\n${vacancyText}`;
      const data = hasImage
        ? await callAIWithKeys(settings, selectedPosterDataUrl)
        : parseAIJSON(await window.JobPilotAI.generateText(extractionPrompt, 0.1));
      const form = $("#jobForm");
      const map = {
        company: "company", role: "role", location: "location", email: "email",
        whatsapp: "whatsapp", deadline: "deadline", source: "source",
        description: "description", nextAction: "nextAction"
      };
      Object.entries(map).forEach(([key, name]) => {
        const field = form.elements.namedItem(name);
        if (field && data[key] !== undefined && data[key] !== null) {
          field.value = Array.isArray(data[key]) ? data[key].join("\n") : String(data[key]);
        }
      });
      if (form.elements.requirements && data.requirements !== undefined) {
        form.elements.requirements.value = Array.isArray(data.requirements) ? data.requirements.join("\n") : String(data.requirements || "");
      }
      if (form.elements.applicationInstructions && data.applicationInstructions !== undefined) {
        form.elements.applicationInstructions.value = Array.isArray(data.applicationInstructions) ? data.applicationInstructions.join("\n") : String(data.applicationInstructions || "");
      }
      $("#extractionNotes").textContent = data.notes || "Review the extracted fields before saving.";
      $("#extractionMissing").textContent = Array.isArray(data.missingFields) && data.missingFields.length
        ? `Missing or unclear: ${data.missingFields.join(", ")}`
        : "";
      $("#extractionReview").hidden = false;
      setAIStatus("Extraction complete. Review the fields before saving.", "success");
    } catch (error) {
      setAIStatus(`Extraction failed: ${error.message}`, "error");
    } finally {
      const currentText = String($("#jobForm")?.elements?.namedItem("description")?.value || "").trim();
      button.disabled = !selectedPosterDataUrl && currentText.length < 20;
      button.textContent = "✦ Extract with AI";
    }
  }

  async function importInstagramPost() {
    const input=$("#instagramUrlInput"), urlText=String(input?.value||"").trim();
    if(!urlText){setAIStatus("Paste an Instagram post or reel URL first.","error");return}
    let url;try{url=new URL(urlText);if(!/instagram\.com$/i.test(url.hostname.replace(/^www\./,""))||!/^\/(p|reel|tv)\//.test(url.pathname))throw new Error("Use a public Instagram post or reel URL.");url.hostname="www.instagram.com";url.search="";url.hash="";url=url.toString()}catch(e){setAIStatus(e.message||"Enter a valid Instagram post or reel URL.","error");return}
    const btn=$("#importInstagramBtn");if(btn)btn.disabled=true;setAIStatus("Trying to retrieve the public post caption…","info");
    try{
      let caption="",imageUrl="";
      const attempts=[async()=>{const r=await fetch(`https://noembed.com/embed?url=${encodeURIComponent(url)}`);if(!r.ok)throw Error("noembed unavailable");const d=await r.json();return {caption:d.title||d.author_name||"",image:d.thumbnail_url||""}},async()=>{const r=await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`);if(!r.ok)throw Error("proxy unavailable");const d=await r.json(),html=d.contents||"";return {caption:(html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)/i)||html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description/i)||[])[1]||"",image:(html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)||[])[1]||""}},async()=>{const r=await fetch(`https://r.jina.ai/http://www.instagram.com/${url.split("instagram.com/")[1]}`);if(!r.ok)throw Error("reader unavailable");const html=await r.text();return {caption:html.slice(0,12000),image:""}}];
      for(const attempt of attempts){try{const result=await attempt();if(result.caption&&result.caption.length>15){caption=result.caption;imageUrl=result.image||"";break}}catch(e){console.warn("Instagram import endpoint failed",e)}}
      if(!caption)throw new Error("blocked");const desc=$("#jobForm [name=description]");if(desc)desc.value=caption;const source=$("#jobForm [name=source]");if(source)source.value="Job poster";if(imageUrl){try{const r=await fetch(imageUrl);if(r.ok){const blob=await r.blob();if(blob.type.startsWith("image/")&&blob.size<=MAX_IMAGE_BYTES){const data=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(reader.result);reader.onerror=rej;reader.readAsDataURL(blob)});selectedPosterDataUrl=String(data);$("#posterPreview").src=selectedPosterDataUrl;$("#posterPreview").hidden=false;$("#posterEmpty").hidden=true;updatePosterUI()}}}catch(e){console.warn("Could not fetch Instagram preview image",e)}}
      updatePosterUI();setAIStatus("Caption imported. Extracting vacancy details with AI…","info");await extractPoster();
    }catch(e){setAIStatus("Instagram blocked direct browser access for this link. Copy the caption or screenshot the post from Instagram and paste it directly below — AI extraction will grab all the details.","error")}finally{if(btn)btn.disabled=false}
  }

  function parseAIJSON(text) {
    const cleaned = String(text || "").trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end < start) throw new Error("AI response was not valid JSON. Try another model.");
    try { return JSON.parse(cleaned.slice(start, end + 1)); }
    catch { throw new Error("AI returned malformed JSON. Try another model."); }
  }

  async function callAIWithKeys(settings, dataUrl) {
    const profiles = Array.isArray(settings.profiles) ? settings.profiles : [];
    const configured = profiles.length ? profiles.filter(item => item && item.apiKey && item.apiKey.trim()).map(item=>({...item,key:item.apiKey})) : settings.keys.filter(item => item && item.key && item.key.trim());
    const activeIndex = Math.max(0, configured.findIndex(item => item.id === settings.activeProfileId || item.id === settings.activeKeyId || item.active));
    const ordered = configured.slice(activeIndex).concat(configured.slice(0, activeIndex));
    const imageMatch = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([\s\S]+)$/i);
    if (!imageMatch) throw new Error("Unsupported image format. Try JPG, PNG, or WEBP.");
    const mimeType = imageMatch[1].toLowerCase() === "image/jpg" ? "image/jpeg" : imageMatch[1].toLowerCase();
    const base64 = imageMatch[2];
    let lastError = "AI request failed.";

    for (let i = 0; i < ordered.length; i++) {
      const item = ordered[i];
      try {
        let response, payload, text;
        const provider = item.provider || settings.provider;
        const model = item.model || settings.model;
        if (provider === "openai") {
          const root = (item.baseUrl || settings.baseUrl || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
          response = await fetch(`${root}/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${item.key}` },
            body: JSON.stringify({
              model,
              temperature: 0.1,
              max_tokens: 1800,
              messages: [
                { role: "system", content: 'Extract job details from the image. Return only JSON with fields company, role, location, email, whatsapp, deadline, source, description, requirements, applicationInstructions, nextAction, notes, missingFields. Use arrays for requirements, applicationInstructions, missingFields. Never invent details. Normalize Indonesian phone numbers to +62 format when country is clear. Capture email subject/codes such as “Subjek: Posisi_Nama” in applicationInstructions. Normalize surat lamaran/lamaran kerja/application letter/cover letter to “Cover letter”, and curriculum vitae/daftar riwayat hidup to “CV”. Separate a concise job description summary from a bulleted requirements array. Detect vacancy language and preserve it in description and requirements; return vacancyLanguage as "en" or "id".' },
                { role: "user", content: [
                  { type: "text", text: "Extract the job details from this poster." },
                  { type: "image_url", image_url: { url: dataUrl } }
                ]}
              ]
            })
          });
          payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            lastError = payload?.error?.message || `API returned HTTP ${response.status}`;
            if ([400, 401, 403, 429].includes(response.status) && i < ordered.length - 1) continue;
            throw new Error(lastError);
          }
          text = payload?.choices?.[0]?.message?.content;
          if (Array.isArray(text)) text = text.map(part => part.text || "").join("\n");
        } else {
          response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": item.key },
            body: JSON.stringify({
              contents: [{ parts: [
                { text: 'Extract job details from this poster. Return only JSON with fields company, role, location, email, whatsapp, deadline, source, description, requirements, applicationInstructions, nextAction, notes, missingFields. Use arrays for requirements, applicationInstructions, missingFields. Never invent details. Normalize Indonesian phone numbers to +62 format when country is clear. Capture email subject/codes such as “Subjek: Posisi_Nama” in applicationInstructions. Normalize surat lamaran/lamaran kerja/application letter/cover letter to “Cover letter”, and curriculum vitae/daftar riwayat hidup to “CV”. Separate a concise job description summary from a bulleted requirements array. Detect vacancy language and preserve it in description and requirements; return vacancyLanguage as "en" or "id".' },
                { inlineData: { mimeType, data: base64 } }
              ]}],
              generationConfig: { temperature: 0.1, maxOutputTokens: 1800, responseMimeType: "application/json" }
            })
          });
          payload = await response.json().catch(() => ({}));
          if (!response.ok) {
            lastError = payload?.error?.message || `Gemini returned HTTP ${response.status}`;
            if ([400, 401, 403, 429].includes(response.status) && i < ordered.length - 1) continue;
            throw new Error(lastError);
          }
          text = (payload?.candidates?.[0]?.content?.parts || []).map(part => part.text || "").join("\n");
        }
        const data = parseAIJSON(text);
        const updated = getAISettings();
        updated.activeProfileId = item.id;
        updated.profiles = (updated.profiles||[]).map(profile=>({...profile,active:profile.id===item.id}));
        updated.activeKeyId = item.id;
        updated.keys = updated.keys.map(key => ({ ...key, active: key.id === item.id }));
        localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(updated));
        return data;
      } catch (error) {
        lastError = error.message || lastError;
        if (i === ordered.length - 1) throw new Error(lastError);
      }
    }
    throw new Error(lastError);
  }

  async function generateTextWithKeyRotation(prompt, temperature = 0.35) {
    const settings = getAISettings();
    const profiles = Array.isArray(settings.profiles) ? settings.profiles : [];
    const configured = profiles.length ? profiles.filter(item=>item && item.apiKey && item.apiKey.trim()).map(item=>({...item,key:item.apiKey})) : settings.keys.filter(item => item && typeof item.key === "string" && item.key.trim());
    if (!configured.length) throw new Error("No AI API key is saved. Open Settings, add a key, and save AI settings.");
    const activeIndex = Math.max(0, configured.findIndex(item => item.id === settings.activeProfileId || item.id === settings.activeKeyId || item.active));
    const ordered = configured.slice(activeIndex).concat(configured.slice(0, activeIndex));
    let lastError = "AI text generation failed.";
    for (let i = 0; i < ordered.length; i++) {
      const item = ordered[i];
      try {
        let response, payload;
        const provider = item.provider || settings.provider;
        const model = item.model || settings.model;
        if (provider === "openai") {
          const root = (item.baseUrl || settings.baseUrl || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
          response = await fetch(`${root}/chat/completions`, {method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${item.key}`},body:JSON.stringify({model,temperature,messages:[{role:"user",content:String(prompt)}]})});
          payload = await response.json().catch(()=>({}));
          if (!response.ok) throw Object.assign(new Error(payload?.error?.message || `AI provider returned HTTP ${response.status}.`), {status:response.status});
          const result = payload?.choices?.[0]?.message?.content;
          const text = Array.isArray(result) ? result.map(part=>part.text||"").join("\n") : String(result||"");
          if (!text.trim()) throw new Error("The AI provider returned an empty response.");
          persistActiveAIKey(item.id);
          return text;
        }
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":item.key},body:JSON.stringify({contents:[{parts:[{text:String(prompt)}]}],generationConfig:{temperature}})});
        payload = await response.json().catch(()=>({}));
        if (!response.ok) throw Object.assign(new Error(payload?.error?.message || `Gemini returned HTTP ${response.status}.`), {status:response.status});
        const text = (payload?.candidates?.[0]?.content?.parts||[]).map(part=>part.text||"").join("\n").trim();
        if (!text) throw new Error("Gemini returned an empty response.");
        persistActiveAIKey(item.id);
        return text;
      } catch (error) {
        lastError = error.message || lastError;
        const retryable = [400,401,403,429].includes(error.status);
        if (!retryable || i === ordered.length-1) throw new Error(lastError);
      }
    }
    throw new Error(lastError);
  }
  function persistActiveAIKey(id) {
    const updated = getAISettings();
    updated.activeKeyId = id;
    updated.activeProfileId = id;
    updated.profiles = (updated.profiles||[]).map(item=>({...item,active:item.id===id}));
    updated.keys = updated.keys.map(item=>({...item,active:item.id===id}));
    localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(updated));
  }
  window.JobPilotAI = { generateText: generateTextWithKeyRotation };

  function bindPosterEvents() {
    const dropzone = $("#posterDropzone");
    $("#choosePoster").addEventListener("click", () => $("#posterFile").click());
    $("#posterFile").addEventListener("change", event => loadPosterFile(event.target.files && event.target.files[0]));
    $("#removePoster").addEventListener("click", () => clearPoster());
    $("#extractPoster").addEventListener("click", extractPoster);
    $("#importInstagramBtn")?.addEventListener("click", importInstagramPost);
    $("#addApiKey").addEventListener("click", () => addKeyCard());
    $("#saveAISettings").addEventListener("click", () => saveAISettings(false));
    $("#testGemini").addEventListener("click", testGemini);
    $("#testActiveAIProfile")?.addEventListener("click", testGemini);
    $("#addAIProfile")?.addEventListener("click",()=>{editingProfileId="";$('#aiProfileName').value='';$('#aiProfileProvider').value='gemini';$('#aiProfileBaseUrl').value='';$('#aiProfileModel').value='gemini-3.1-flash-lite';$('#aiProfileKey').value='';$('#saveAIProfile').textContent='Save profile';$('#aiProfileName').focus()});
    $("#saveAIProfile")?.addEventListener("click",saveAIProfile);
    $("#cancelAIProfile")?.addEventListener("click",()=>{editingProfileId="";$('#aiProfileName').value='';$('#aiProfileBaseUrl').value='';$('#aiProfileModel').value='';$('#aiProfileKey').value='';$('#saveAIProfile').textContent='Save profile'});

    dropzone.addEventListener("click", event => {
      if (event.target === dropzone || event.target.closest(".poster-empty")) $("#posterFile").click();
    });
    dropzone.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        $("#posterFile").click();
      }
    });
    dropzone.addEventListener("dragenter", event => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
    dropzone.addEventListener("dragover", event => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragging"));
    dropzone.addEventListener("drop", event => {
      event.preventDefault();
      dropzone.classList.remove("dragging");
      const file = [...(event.dataTransfer?.files || [])].find(f => f.type && f.type.startsWith("image/"));
      if (file) loadPosterFile(file);
      else setAIStatus("Drop an image file such as JPG, PNG, or WEBP.", "error");
    });
    function handleImagePaste(event) {
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return false;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            event.stopPropagation();
            loadPosterFile(file);
            return true;
          }
        }
      }
      return false;
    }
    // Listen globally as some Android keyboards deliver pasted images to the document
    // instead of the focused dropzone. Also keep the focused-zone listener.
    dropzone.addEventListener("paste", event => {
      if (!handleImagePaste(event)) {
        setAIStatus("If Gboard has an image in its clipboard, tap this area and paste. If no image is detected, use Choose image.", "info");
      }
    });
    document.addEventListener("paste", event => {
      if (!dropzone.contains(event.target)) handleImagePaste(event);
    });

    if ($("#aiProvider")) $("#aiProvider").addEventListener("change", () => {
      if ($("#aiProvider").value === "gemini" && $("#aiModel").value.includes("/")) $("#aiModel").value = "gemini-3.1-flash-lite";
      if ($("#aiProvider").value === "openai" && !$("#aiModel").value.includes("/")) $("#aiModel").value = "google/gemini-2.0-flash-001";
    });
    loadAISettingsUI();
    updatePosterUI();
  }

  function bindEvents() {
    $$(".nav-item[data-view]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.view)));
    $$(".nav-subitem[data-view]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.view)));
    $$(".nav-subitem[data-tool-view]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.toolView)));
    $$("[data-open-tool]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.openTool)));
    $$("[data-open-view]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.openView)));
    $("#storageIndicator")?.addEventListener("click",()=>showToast($("#localDbStatus")?.textContent||"Storage status unavailable."));
    $$(".nav-submenu").forEach(menu => { menu.hidden = false; menu.setAttribute("aria-hidden", "false"); });
    $$("[data-goto]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.goto)));
    $("#topAdd").addEventListener("click", openCapture);
    $("#welcomeAdd").addEventListener("click", openCapture);

    $("#cancelForm").addEventListener("click", () => navigate("dashboard"));
    $("#jobForm").addEventListener("submit", saveJob);
    $("#jobForm").elements.namedItem("description")?.addEventListener("input", updatePosterUI);
    $("#searchInput").addEventListener("input", () => { currentPage=1; renderApplications(); });
    ["#statusFilter","#methodFilter","#followupFilter","#sortApplications"].forEach(sel=>$(sel)?.addEventListener("change",()=>{currentPage=1;renderApplications()}));
    $("#pageSize")?.addEventListener("change",()=>{currentPage=1;renderApplications()});
    $("#prevPage")?.addEventListener("click",()=>{currentPage=Math.max(1,currentPage-1);renderApplications()});
    $("#nextPage")?.addEventListener("click",()=>{currentPage+=1;renderApplications()});
    $("#exportData").addEventListener("click", exportData);
    $("#restoreData")?.addEventListener("click",()=>$("#restoreDataFile").click());
    $("#restoreDataFile")?.addEventListener("change", async e => {
      const file = e.target.files?.[0]; if (!file) return;
      try {
        const backup = JSON.parse(await file.text());
        if (backup.app !== "JobPilot" || !Array.isArray(backup.applications)) throw new Error("This is not a valid JobPilot backup.");
        if (!backup.applications.every(j => j && typeof j === "object" && typeof j.id === "string" && j.id.trim())) throw new Error("The backup contains an invalid application record. Nothing was merged.");
        if (backup.indexedDBRecords != null && !Array.isArray(backup.indexedDBRecords)) throw new Error("The local database backup section is invalid.");
        if (!confirm(`Merge ${backup.applications.length} application records from this backup? Existing records with the same ID may be updated.`)) return;
        const merged = new Map(applications.map(j => [j.id, j]));
        for (const item of backup.applications) merged.set(item.id, { ...(merged.get(item.id) || {}), ...item });
        const candidate = [...merged.values()].sort((a,b)=>new Date(b.updatedAt||b.createdAt||0)-new Date(a.updatedAt||a.createdAt||0));
        if (Array.isArray(backup.indexedDBRecords) && window.JobPilotLocalDB?.restore) await window.JobPilotLocalDB.restore(backup.indexedDBRecords);
        if (backup.extra && typeof backup.extra === "object") localStorage.setItem("jobpilot.v06.extra", JSON.stringify(backup.extra));
        applications = candidate;
        if (!persist()) throw new Error("The browser could not save the merged records. Check available storage space.");
        renderAll(); showToast("Backup merged. Review your records and sync status.");
      } catch (err) { showToast("Backup restore failed: " + err.message); }
      finally { e.target.value = ""; }
    });
    $("#clearData").addEventListener("click", clearData);
    $("#menuToggle").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
    $("#mobileBackdrop")?.addEventListener("click", () => $("#sidebar").classList.remove("open"));
    bindPosterEvents();

    $("#allApplications").addEventListener("change", event => {
      const select = event.target.closest("[data-status-id]");
      if (select) updateStatus(select.dataset.statusId, select.value);
    });
    $("#allApplications").addEventListener("click", event => {
      const button = event.target.closest("[data-delete-id]");
      if (button) deleteJob(button.dataset.deleteId);
    });
    const openRowFromEvent = event => {
      if (event.target.closest("button,select,a,input,textarea,label")) return;
      const row = event.target.closest("[data-open-job]");
      if (row) showApplicationDetails(row.dataset.openJob);
    };
    [$("#allApplications"), $("#recentList")].forEach(list => {
      list.addEventListener("click", openRowFromEvent);
      list.addEventListener("keydown", event => {
        if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-open-job]")) {
          event.preventDefault(); showApplicationDetails(event.target.dataset.openJob);
        }
      });
    });
    $("#closeDetail").addEventListener("click", closeApplicationDetails);
    $("#detailCloseBottom").addEventListener("click", closeApplicationDetails);
    $("#applicationDetail").addEventListener("click", event => { if (event.target.id === "applicationDetail") closeApplicationDetails(); });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") { $("#sidebar").classList.remove("open"); closeApplicationDetails(); }
    });
  }

  window.JobPilotData = {
    getApplications: () => applications.map(item => ({ ...item })),
    setApplications: items => { applications = Array.isArray(items) ? items : []; persist(); renderAll(); },
    render: renderAll
  };
  window.addEventListener("jobpilot:local-data-changed", event => {
    if (event.detail?.source === "generated-content") {
      applications = loadApplications();
      renderAll();
    }
  });

  function updateNoResponseStatuses() {
    const now = Date.now();
    const fourteenDays = 14 * 24 * 60 * 60 * 1000;
    let changed = false;
    applications.forEach(job => {
      if (job.status !== "Applied") return;
      const appliedTime = Date.parse(job.appliedAt || job.createdAt || "");
      if (!Number.isFinite(appliedTime)) return;
      if (now - appliedTime >= fourteenDays) {
        job.status = "No Response";
        job.noResponseAt = new Date().toISOString();
        job.updatedAt = job.noResponseAt;
        changed = true;
      }
    });
    if (changed) {
      persist();
      renderAll();
      showToast("Applications with no response after 14 days were updated.");
    }
  }

  async function initialize() {
    try { await window.JobPilotLocalDB?.ready; applications = loadApplications(); } catch (error) { console.warn("Continuing with browser storage", error); }
    const now = new Date();
    $("#todayLabel").textContent = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
    bindEvents();
    updateNoResponseStatuses();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") updateNoResponseStatuses();
    });
    const savedTheme = localStorage.getItem("jobpilot.theme") || "light";
    document.documentElement.dataset.theme = savedTheme;
    const themeButton = $("#themeToggle");
    const updateThemeButton = () => { const dark = document.documentElement.dataset.theme === "dark"; themeButton.textContent = dark ? "☀" : "☾"; themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode"); themeButton.title = dark ? "Switch to light mode" : "Switch to dark mode"; };
    themeButton.addEventListener("click", () => { const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = next; localStorage.setItem("jobpilot.theme", next); updateThemeButton(); });
    updateThemeButton();
    renderAll();
  }

  initialize();
})();
