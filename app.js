(() => {
  "use strict";

  const STORAGE_KEY = "jobpilot.v02.applications";
  const ENDPOINT_KEY = "jobpilot.v02.aiEndpoint";
  const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
  let selectedPosterDataUrl = "";
  const views = ["dashboard", "applications", "capture", "settings"];
  let applications = loadApplications();
  let toastTimer;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function loadApplications() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch (error) {
      console.warn("Could not read JobPilot data:", error);
      return [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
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
    const date = new Date(`${dateString}T12:00:00`);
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
    $$(".view").forEach(section => section.classList.toggle("active", section.id === `view-${view}`));
    $$(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    const titles = { dashboard: "Dashboard", applications: "Applications", capture: "Add a job", settings: "Settings" };
    $("#pageTitle").textContent = titles[view];
    $("#sidebar").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (view === "applications") renderApplications();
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
    return `
      <article class="app-row">
        <div class="company-avatar">${escapeHTML(initials(job.company))}</div>
        <div class="app-info">
          <strong>${title}</strong>
          <small>${company} · ${location}</small>
        </div>
        <div class="app-side">
          <span class="status-pill ${statusClass(status)}">${status}</span>
          <span class="row-date">${date}</span>
          ${compact ? "" : `<div class="row-actions">
            <select aria-label="Change status for ${title}" data-status-id="${escapeHTML(job.id)}">
              ${["Saved", "Applied", "Interview", "Offer", "Rejected", "Withdrawn"].map(option => `<option ${option === status ? "selected" : ""}>${option}</option>`).join("")}
            </select>
            <button type="button" data-delete-id="${escapeHTML(job.id)}" aria-label="Delete ${title}" title="Delete application">×</button>
          </div>`}
        </div>
      </article>`;
  }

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
    const filtered = [...applications]
      .filter(job => status === "all" || job.status === status)
      .filter(job => [job.company, job.role, job.location, job.description].some(value => String(value || "").toLowerCase().includes(query)))
      .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""));
    $("#resultCount").textContent = `${filtered.length} ${filtered.length === 1 ? "opportunity" : "opportunities"}`;
    $("#allApplications").innerHTML = filtered.length
      ? filtered.map(job => renderRow(job, false)).join("")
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
    setAIStatus("Configure your AI endpoint in Settings before using extraction.", "info");
  }

  function openCapture() {
    resetForm();
    navigate("capture");
    setTimeout(() => $("#jobForm").elements.company.focus(), 100);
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

    const now = new Date().toISOString();
    const job = {
      id: makeId(),
      company,
      role,
      location: String(data.get("location") || "").trim(),
      source: String(data.get("source") || "Job poster"),
      email: String(data.get("email") || "").trim(),
      whatsapp: String(data.get("whatsapp") || "").trim(),
      deadline: String(data.get("deadline") || ""),
      status: String(data.get("status") || "Saved"),
      description: String(data.get("description") || "").trim(),
      requirements: String(data.get("requirements") || "").trim(),
      applicationInstructions: String(data.get("applicationInstructions") || "").trim(),
      nextAction: String(data.get("nextAction") || "").trim(),
      createdAt: now,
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
    job.status = status;
    job.updatedAt = new Date().toISOString();
    if (persist()) {
      renderAll();
      showToast(`Status updated to ${status}.`);
    }
  }

  function deleteJob(id) {
    const job = applications.find(item => item.id === id);
    if (!job) return;
    if (!window.confirm(`Delete the application for "${job.role}" at "${job.company}"? This cannot be undone.`)) return;
    applications = applications.filter(item => item.id !== id);
    if (persist()) {
      renderAll();
      showToast("Application deleted.");
    }
  }

  function exportData() {
    const backup = {
      app: "JobPilot",
      version: "0.1",
      exportedAt: new Date().toISOString(),
      applications
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `jobpilot-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Your JSON backup is ready.");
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


  function getEndpoint() {
    return (localStorage.getItem(ENDPOINT_KEY) || "").trim().replace(/\/+$/, "");
  }

  function setAIStatus(message, kind = "info") {
    const el = $("#aiStatus");
    if (!el) return;
    el.textContent = message;
    el.className = `ai-status ${kind}`;
  }

  function updatePosterUI() {
    const hasImage = Boolean(selectedPosterDataUrl);
    $("#posterPreview").hidden = !hasImage;
    $("#posterPreview").src = hasImage ? selectedPosterDataUrl : "";
    $("#posterEmpty").hidden = hasImage;
    $("#removePoster").hidden = !hasImage;
    $("#extractPoster").disabled = !hasImage;
  }

  function clearPoster(showMessage = true) {
    selectedPosterDataUrl = "";
    const input = $("#posterFile");
    if (input) input.value = "";
    if ($("#posterPreview")) $("#posterPreview").removeAttribute("src");
    if ($("#posterEmpty")) $("#posterEmpty").hidden = false;
    if ($("#posterPreview")) $("#posterPreview").hidden = true;
    if ($("#removePoster")) $("#removePoster").hidden = true;
    if ($("#extractPoster")) $("#extractPoster").disabled = true;
    if (showMessage) setAIStatus("Poster removed. Choose or paste another image.", "info");
  }

  function loadPosterFile(file) {
    if (!file) return;
    if (!file.type || !file.type.startsWith("image/")) {
      setAIStatus("Please choose an image file.", "error");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setAIStatus("This image is larger than 8 MB. Choose a smaller image or screenshot.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      selectedPosterDataUrl = String(reader.result || "");
      updatePosterUI();
      setAIStatus("Poster ready. Tap “Extract with AI” to read its details.", "success");
    };
    reader.onerror = () => setAIStatus("Could not read this image. Please try another file.", "error");
    reader.readAsDataURL(file);
  }

  function extractJSON(text) {
    const cleaned = String(text || "").trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("The AI response did not contain valid JSON.");
    return JSON.parse(cleaned.slice(start, end + 1));
  }

  function fillIfPresent(form, name, value) {
    if (value === undefined || value === null || value === "") return;
    const field = form.elements.namedItem(name);
    if (field) field.value = String(value);
  }

  async function extractPoster() {
    if (!selectedPosterDataUrl) {
      setAIStatus("Choose a poster image first.", "error");
      return;
    }
    const endpoint = getEndpoint();
    if (!endpoint) {
      setAIStatus("No AI endpoint configured. Open Settings and save your deployed extraction endpoint.", "error");
      return;
    }

    const button = $("#extractPoster");
    button.disabled = true;
    button.textContent = "Reading poster…";
    setAIStatus("Sending the poster to your configured AI endpoint. This may take a few seconds.", "info");
    $("#extractionReview").hidden = true;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: selectedPosterDataUrl,
          task: "extract_job_poster",
          language: "id"
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || `AI endpoint returned HTTP ${response.status}.`);
      }
      const data = payload.data || payload;
      const form = $("#jobForm");

      fillIfPresent(form, "company", data.company);
      fillIfPresent(form, "role", data.role);
      fillIfPresent(form, "location", data.location);
      fillIfPresent(form, "email", data.email);
      fillIfPresent(form, "whatsapp", data.whatsapp);
      fillIfPresent(form, "deadline", data.deadline);
      fillIfPresent(form, "source", data.source || "Job poster");
      fillIfPresent(form, "description", data.description || data.originalText);
      fillIfPresent(form, "requirements", Array.isArray(data.requirements) ? data.requirements.join("\n• ") : data.requirements);
      fillIfPresent(form, "applicationInstructions", Array.isArray(data.applicationInstructions) ? data.applicationInstructions.join("\n• ") : data.applicationInstructions);
      fillIfPresent(form, "nextAction", data.nextAction || "Review application requirements and prepare documents");

      const notes = Array.isArray(data.notes) ? data.notes.join(" ") : (data.notes || "");
      const missing = Array.isArray(data.missingFields) ? data.missingFields : [];
      $("#extractionNotes").textContent = notes || "Please verify all extracted fields against the original poster.";
      $("#extractionMissing").textContent = missing.length ? `Check these fields: ${missing.join(", ")}` : "No missing fields were reported, but verify the details before saving.";
      $("#extractionReview").hidden = false;
      setAIStatus("Extraction complete. Review the form fields, correct any mistakes, then save the job.", "success");
      showToast("Poster details extracted. Please review before saving.");
    } catch (error) {
      setAIStatus(`${error.message || "Could not extract this poster."} Check the endpoint URL, connection, and whether the configured model supports images.`, "error");
    } finally {
      button.disabled = !selectedPosterDataUrl;
      button.textContent = "✦ Extract with AI";
    }
  }

  async function testEndpoint() {
    const endpoint = ($("#aiEndpoint").value || "").trim().replace(/\/+$/, "");
    if (!endpoint) {
      $("#endpointStatus").textContent = "Enter your deployed endpoint URL first.";
      return;
    }
    $("#endpointStatus").textContent = "Testing endpoint…";
    try {
      const response = await fetch(endpoint, {
        method: "OPTIONS",
        headers: { "Content-Type": "application/json" }
      });
      // OPTIONS can be handled by CORS middleware; 2xx-4xx means the host responded.
      if (response.status < 500) {
        $("#endpointStatus").textContent = "Endpoint host responded. Save it and test extraction with a poster image.";
      } else {
        $("#endpointStatus").textContent = `Endpoint responded with HTTP ${response.status}. Check deployment settings.`;
      }
    } catch (error) {
      $("#endpointStatus").textContent = "Connection test failed. Check the URL, internet connection and CORS configuration.";
    }
  }

  function saveEndpoint() {
    const endpoint = ($("#aiEndpoint").value || "").trim().replace(/\/+$/, "");
    if (endpoint && !/^https:\/\/.+/i.test(endpoint)) {
      $("#endpointStatus").textContent = "Use a full HTTPS URL for your deployed endpoint.";
      return;
    }
    if (endpoint) localStorage.setItem(ENDPOINT_KEY, endpoint);
    else localStorage.removeItem(ENDPOINT_KEY);
    $("#endpointStatus").textContent = endpoint ? "Endpoint saved on this browser. No API key is stored here." : "Endpoint removed.";
    setAIStatus(endpoint ? "AI endpoint configured. Choose a poster and try extraction." : "Configure your AI endpoint in Settings before using extraction.", "info");
    showToast(endpoint ? "AI endpoint saved." : "AI endpoint cleared.");
  }

  function bindPosterEvents() {
    const dropzone = $("#posterDropzone");
    $("#choosePoster").addEventListener("click", () => $("#posterFile").click());
    $("#posterFile").addEventListener("change", event => loadPosterFile(event.target.files && event.target.files[0]));
    $("#removePoster").addEventListener("click", () => clearPoster());
    $("#extractPoster").addEventListener("click", extractPoster);
    $("#saveEndpoint").addEventListener("click", saveEndpoint);
    $("#testEndpoint").addEventListener("click", testEndpoint);

    dropzone.addEventListener("click", event => {
      if (event.target === dropzone || event.target.closest(".poster-empty")) $("#posterFile").click();
    });
    dropzone.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        $("#posterFile").click();
      }
    });
    dropzone.addEventListener("dragover", event => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragging"));
    dropzone.addEventListener("drop", event => {
      event.preventDefault();
      dropzone.classList.remove("dragging");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      loadPosterFile(file);
    });
    dropzone.addEventListener("paste", event => {
      const items = event.clipboardData && event.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith("image/")) {
          event.preventDefault();
          loadPosterFile(item.getAsFile());
          return;
        }
      }
      setAIStatus("Clipboard has no image. Copy the image itself, tap this area, then paste again.", "info");
    });

    const endpoint = getEndpoint();
    $("#aiEndpoint").value = endpoint;
    $("#endpointStatus").textContent = endpoint ? "Saved endpoint loaded from this browser." : "No endpoint configured.";
    setAIStatus(endpoint ? "AI endpoint configured. Choose a poster and try extraction." : "Configure your AI endpoint in Settings before using extraction.", "info");
    updatePosterUI();
  }

  function bindEvents() {
    $$(".nav-item").forEach(button => button.addEventListener("click", () => navigate(button.dataset.view)));
    $$("[data-goto]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.goto)));
    $("#topAdd").addEventListener("click", openCapture);
    $("#welcomeAdd").addEventListener("click", openCapture);
    $("#listAdd").addEventListener("click", openCapture);
    $("#cancelForm").addEventListener("click", () => navigate("dashboard"));
    $("#jobForm").addEventListener("submit", saveJob);
    $("#searchInput").addEventListener("input", renderApplications);
    $("#statusFilter").addEventListener("change", renderApplications);
    $("#exportData").addEventListener("click", exportData);
    $("#clearData").addEventListener("click", clearData);
    $("#menuToggle").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
    bindPosterEvents();

    $("#allApplications").addEventListener("change", event => {
      const select = event.target.closest("[data-status-id]");
      if (select) updateStatus(select.dataset.statusId, select.value);
    });
    $("#allApplications").addEventListener("click", event => {
      const button = event.target.closest("[data-delete-id]");
      if (button) deleteJob(button.dataset.deleteId);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") $("#sidebar").classList.remove("open");
    });
  }

  function initialize() {
    const now = new Date();
    $("#todayLabel").textContent = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
    bindEvents();
    renderAll();
  }

  initialize();
})();