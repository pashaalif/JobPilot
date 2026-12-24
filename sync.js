(() => {
  "use strict";

  const CONFIG_KEY = "jobpilot.v07.supabaseConfig";
  const APP_KEY = "jobpilot.v02.applications";
  const EXTRA_KEY = "jobpilot.v06.extra";
  const TABLE = "jobpilot_sync";
  const $ = (selector) => document.querySelector(selector);

  let client = null;
  let currentUser = null;
  let debounceTimer = null;
  let syncing = false;
  let suppressLocalPush = false;
  let lastCloudUpdatedAt = null;

  function status(message, state = "") {
    const el = $("#supabaseSyncStatus");
    if (!el) return;
    el.textContent = message;
    if (state) el.dataset.state = state;
    else delete el.dataset.state;
  }

  function readConfig() {
    try {
      const c = JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}");
      return { url: String(c.url || "").trim().replace(/\/+$/, ""), key: String(c.key || "").trim() };
    } catch {
      return { url: "", key: "" };
    }
  }

  function saveConfig() {
    const url = ($("#supabaseUrl").value || "").trim().replace(/\/+$/, "");
    const key = ($("#supabaseAnonKey").value || "").trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && !/^https?:\/\/.+/i.test(url)) {
      status("Enter a valid Supabase project URL.", "error");
      return false;
    }
    if (!key) {
      status("Enter the project's publishable / anon key.", "error");
      return false;
    }
    localStorage.setItem(CONFIG_KEY, JSON.stringify({ url, key }));
    client = null;
    status("Connection details saved in this browser. Sign in to enable sync.", "success");
    return true;
  }

  function getClient() {
    if (client) return client;
    const config = readConfig();
    if (!config.url || !config.key) throw new Error("Save your Supabase project URL and publishable / anon key first.");
    if (!window.supabase || !window.supabase.createClient) throw new Error("Supabase's client library did not load. Check your internet connection and reload.");
    client = window.supabase.createClient(config.url, config.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    return client;
  }

  function localPayload() {
    let extra = { uploaded: [] };
    try { extra = JSON.parse(localStorage.getItem(EXTRA_KEY) || '{"uploaded":[]}'); } catch {}
    return {
      applications: window.JobPilotData?.getApplications?.() || JSON.parse(localStorage.getItem(APP_KEY) || "[]"),
      extra: extra && typeof extra === "object" ? extra : { uploaded: [] },
      schemaVersion: 2,
      appVersion: "0.14"
    };
  }

  function mergeApplications(localItems, cloudItems, deletedIds = {}) {
    const byId = new Map();
    for (const item of [...(Array.isArray(localItems) ? localItems : []), ...(Array.isArray(cloudItems) ? cloudItems : [])]) {
      if (!item || !item.id) continue;
      const prior = byId.get(item.id);
      if (!prior) { byId.set(item.id, item); continue; }
      const winner = String(item.updatedAt || item.createdAt || "") >= String(prior.updatedAt || prior.createdAt || "") ? item : prior;
      const loser = winner === item ? prior : item;
      const merged = { ...loser, ...winner, posterDataUrl: winner.posterDataUrl || loser.posterDataUrl || "", requiredDocuments: [...(Array.isArray(loser.requiredDocuments)?loser.requiredDocuments:[]), ...(Array.isArray(winner.requiredDocuments)?winner.requiredDocuments:[])].filter((d,i,a)=>a.findIndex(x=>String(x.name||x).toLowerCase()===String(d.name||d).toLowerCase())===i), generatedContent: { ...(loser.generatedContent || {}), ...(winner.generatedContent || {}) } };
      const types = new Set([...Object.keys(prior.generatedContent || {}), ...Object.keys(item.generatedContent || {})]);
      for (const type of types) {
        const a = prior.generatedContent?.[type], b = item.generatedContent?.[type];
        if (!a) { merged.generatedContent[type] = b; continue; }
        if (!b) { merged.generatedContent[type] = a; continue; }
        const chosen = String(b.savedAt || "") >= String(a.savedAt || "") ? b : a;
        const other = chosen === b ? a : b;
        const versions = [...(Array.isArray(a.versions) ? a.versions : []), ...(Array.isArray(b.versions) ? b.versions : [])];
        if (other.text && other.text !== chosen.text) versions.push({ text: other.text, savedAt: other.savedAt || new Date().toISOString(), conflictCopy: true });
        const seen = new Set();
        merged.generatedContent[type] = { ...chosen, versions: versions.filter(v => { const key = String(v.savedAt || "") + "|" + String(v.text || ""); if (seen.has(key)) return false; seen.add(key); return true; }) };
      }
      byId.set(item.id, merged);
    }
    return [...byId.values()].filter(item => {
      const deletedAt = deletedIds && deletedIds[item.id];
      if (!deletedAt) return true;
      return String(item.updatedAt || item.createdAt || "") > String(deletedAt);
    }).sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
  }

  function mergeExtra(localExtra, cloudExtra) {
    const local = localExtra && typeof localExtra === "object" ? localExtra : { uploaded: [] };
    const cloud = cloudExtra && typeof cloudExtra === "object" ? cloudExtra : { uploaded: [] };
    const map = new Map();
    for (const item of [...(Array.isArray(local.uploaded) ? local.uploaded : []), ...(Array.isArray(cloud.uploaded) ? cloud.uploaded : [])]) {
      if (item && item.id) {
        const old = map.get(item.id);
        if (!old || String(item.updatedAt || "") >= String(old.updatedAt || "")) map.set(item.id, item);
      }
    }
    const docs = new Map();
    for (const d of [...(Array.isArray(local.documents)?local.documents:[]), ...(Array.isArray(cloud.documents)?cloud.documents:[])]) {
      if (!d || !d.id) continue;
      const prior=docs.get(d.id);
      if (!prior || String(d.updatedAt||"") >= String(prior.updatedAt||"")) docs.set(d.id,d);
    }
    const deletedIds = { ...(local.deletedIds && typeof local.deletedIds === "object" ? local.deletedIds : {}), ...(cloud.deletedIds && typeof cloud.deletedIds === "object" ? cloud.deletedIds : {}) };
    for (const [id, timestamp] of Object.entries(local.deletedIds || {})) if (String(timestamp) > String(deletedIds[id] || "")) deletedIds[id] = timestamp;
    for (const [id, timestamp] of Object.entries(cloud.deletedIds || {})) if (String(timestamp) > String(deletedIds[id] || "")) deletedIds[id] = timestamp;
    const notDeleted = item => !deletedIds[item.id] || String(item.updatedAt || item.createdAt || "") > String(deletedIds[item.id]);
    // Preserve extension fields and merge both the uploaded CVs and additional documents by stable ID.
    return { ...local, ...cloud, deletedIds, uploaded: [...map.values()].filter(notDeleted), documents: [...docs.values()].filter(notDeleted) };
  }

  async function applyPayload(payload) {
    // Store a fresh pre-apply recovery snapshot in IndexedDB before replacing local records.
    const backupKey = "jobpilot.v14.preCloudApplyBackup";
    try {
      const snapshot = { createdAt: new Date().toISOString(), payload: localPayload() };
      if (!window.JobPilotLocalDB?.putRecord) throw new Error("IndexedDB recovery storage is unavailable.");
      await window.JobPilotLocalDB.putRecord(backupKey, snapshot);
      // Migrate any old snapshots into IndexedDB before removing their localStorage copies.
      for (const legacyKey of ["jobpilot.v12.preCloudApplyBackup", "jobpilot.v12.preMigrationBackup"]) {
        const legacy = localStorage.getItem(legacyKey);
        if (legacy !== null) {
          await window.JobPilotLocalDB.putRecord(legacyKey, legacy);
          Storage.prototype.removeItem.call(localStorage, legacyKey);
        }
      }
    } catch (e) {
      throw new Error("Could not create an IndexedDB recovery snapshot; cloud data was not applied. Check browser storage and retry.");
    }
    suppressLocalPush = true;
    try {
      const localExtra = (() => { try { return JSON.parse(localStorage.getItem(EXTRA_KEY) || '{"uploaded":[]}'); } catch { return {uploaded:[]}; } })();
      const incomingExtra = payload?.extra && typeof payload.extra === "object" ? payload.extra : { uploaded: [] };
      const extra = mergeExtra(localExtra, incomingExtra);
      const apps = mergeApplications(payload?.applications, [], extra.deletedIds || {});
      window.JobPilotData?.setApplications?.(apps);
      localStorage.setItem(APP_KEY, JSON.stringify(apps));
      localStorage.setItem(EXTRA_KEY, JSON.stringify(extra));
      window.dispatchEvent(new CustomEvent("jobpilot:cloud-data-applied"));
    } finally {
      suppressLocalPush = false;
    }
  }

  async function pullCloud(merge = true) {
    const sb = getClient();
    if (!currentUser) throw new Error("Sign in first.");
    const { data, error } = await sb.from(TABLE).select("payload,updated_at").eq("user_id", currentUser.id).maybeSingle();
    if (error) throw error;
    if (!data) return { exists: false };
    lastCloudUpdatedAt = data.updated_at || null;
    const cloud = data.payload || {};
    if (merge) {
      const local = localPayload();
      const mergedExtra = mergeExtra(local.extra, cloud.extra);
      const merged = {
        applications: mergeApplications(local.applications, cloud.applications, mergedExtra.deletedIds || {}),
        extra: mergedExtra,
        schemaVersion: Math.max(Number(local.schemaVersion)||1, Number(cloud.schemaVersion)||1, 2),
        appVersion: "0.14"
      };
      await applyPayload(merged);
      return { exists: true, merged: true, payload: merged, updatedAt: data.updated_at };
    }
    await applyPayload(cloud);
    return { exists: true, merged: false, payload: cloud, updatedAt: data.updated_at };
  }

  async function pushCloud() {
    const sb = getClient();
    if (!currentUser) throw new Error("Sign in first.");
    const payload = localPayload();
    const row = {
      user_id: currentUser.id,
      payload,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await sb.from(TABLE).upsert(row, { onConflict: "user_id" }).select("updated_at").single();
    if (error) throw error;
    lastCloudUpdatedAt = data?.updated_at || row.updated_at;
    return payload;
  }

  async function syncNow({ replace = false } = {}) {
    if (syncing) return;
    syncing = true;
    $("#syncNow").disabled = true;
    $("#pullCloud").disabled = true;
    status(replace ? "Restoring cloud data to this device…" : "Syncing local and cloud data…", "working");
    try {
      if (!currentUser) throw new Error("Sign in first.");
      if (replace) {
        const result = await pullCloud(false);
        if (!result.exists) throw new Error("There is no cloud backup for this account yet. Use Sync now first on a device that has your data.");
        status("Cloud data restored to this device.", "success");
      } else {
        const result = await pullCloud(true);
        if (!result.exists) {
          await pushCloud();
          status("First sync complete. Your local data is now in Supabase.", "success");
        } else {
          await pushCloud();
          status("Sync complete. Application records and uploaded CV data are up to date.", "success");
        }
      }
      await updateSessionUI();
    } catch (error) {
      status(error.message || "Sync failed. Check your connection and Supabase setup.", "error");
    } finally {
      syncing = false;
      if (currentUser) {
        $("#syncNow").disabled = false;
        $("#pullCloud").disabled = false;
      }
    }
  }

  async function updateSessionUI() {
    const signedIn = !!currentUser;
    $("#syncSignOut").hidden = !signedIn;
    $("#syncNow").disabled = !signedIn;
    $("#pullCloud").disabled = !signedIn;
    if (signedIn) {
      $("#syncSignIn").textContent = "Signed in";
      $("#syncSignIn").disabled = true;
      $("#syncSignUp").disabled = true;
      $("#syncEmail").value = currentUser.email || $("#syncEmail").value;
      $("#syncPassword").value = "";
    } else {
      $("#syncSignIn").textContent = "Sign in";
      $("#syncSignIn").disabled = false;
      $("#syncSignUp").disabled = false;
    }
  }

  async function testConnection() {
    try {
      const sb = getClient();
      status("Testing Supabase connection…", "working");
      const { error } = await sb.auth.getSession();
      if (error) throw error;
      status("Supabase client initialized. Next, sign in; database access is checked during sync.", "success");
    } catch (error) {
      status(error.message || "Could not connect to Supabase.", "error");
    }
  }

  async function signIn() {
    try {
      const sb = getClient();
      const email = ($("#syncEmail").value || "").trim();
      const password = $("#syncPassword").value || "";
      if (!email || !password) throw new Error("Enter your account email and password.");
      status("Signing in…", "working");
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      await updateSessionUI();
      const result = await pullCloud(true);
      if (!result.exists) {
        await pushCloud();
        status("Signed in. No cloud data existed, so this device's local data was uploaded.", "success");
      } else {
        await pushCloud();
        status("Signed in and synced. Your local and cloud records have been merged.", "success");
      }
    } catch (error) {
      status(error.message || "Sign-in failed.", "error");
    }
  }

  async function signUp() {
    try {
      const sb = getClient();
      const email = ($("#syncEmail").value || "").trim();
      const password = $("#syncPassword").value || "";
      if (!email || !password) throw new Error("Enter an email and a password.");
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      status("Creating your Supabase account…", "working");
      const { data, error } = await sb.auth.signUp({ email, password });
      if (error) throw error;
      if (data.session && data.user) {
        currentUser = data.user;
        await updateSessionUI();
        const result = await pullCloud(true);
        if (!result.exists) await pushCloud();
        status("Account created and sync enabled.", "success");
      } else {
        status("Account created. Check your email to confirm it, then return here and sign in.", "success");
      }
    } catch (error) {
      status(error.message || "Account creation failed.", "error");
    }
  }

  async function signOut() {
    try {
      const sb = getClient();
      const { error } = await sb.auth.signOut();
      if (error) throw error;
      currentUser = null;
      await updateSessionUI();
      status("Signed out. This device's local data remains available.", "success");
    } catch (error) {
      status(error.message || "Could not sign out.", "error");
    }
  }

  function scheduleSync() {
    if (!currentUser || suppressLocalPush || syncing) return;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        // Merge before pushing so changes made on another device are less likely to be overwritten.
        const remote = await pullCloud(true);
        await pushCloud();
        status(remote.exists ? "Changes merged and synced to Supabase." : "Changes synced to Supabase.", "success");
      } catch (error) {
        status("Local changes saved, but cloud sync failed: " + (error.message || "unknown error"), "error");
      }
    }, 1400);
  }

  function bind() {
    const config = readConfig();
    $("#supabaseUrl").value = config.url;
    $("#supabaseAnonKey").value = config.key;
    $("#saveSupabaseConfig").addEventListener("click", () => { if (saveConfig()) { client = null; } });
    $("#testSupabaseConnection").addEventListener("click", testConnection);
    $("#syncSignIn").addEventListener("click", signIn);
    $("#syncSignUp").addEventListener("click", signUp);
    $("#syncSignOut").addEventListener("click", signOut);
    $("#syncNow").addEventListener("click", () => syncNow());
    $("#pullCloud").addEventListener("click", async () => {
      const confirmed = window.confirm("Replace this device's local application and uploaded CV data with the cloud copy? Export a JSON backup first. This cannot be undone.");
      if (confirmed) await syncNow({ replace: true });
    });
    window.addEventListener("jobpilot:local-data-changed", scheduleSync);
    window.addEventListener("online", () => { if (currentUser && !syncing) syncNow(); else status("Online. Local edits are ready to sync when signed in.", ""); });
    window.addEventListener("offline", () => status("Offline. Edits remain saved locally and can sync when connection returns.", "working"));
    window.addEventListener("storage", (event) => {
      if ([APP_KEY, EXTRA_KEY].includes(event.key)) scheduleSync();
    });
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState === "visible" && currentUser && !syncing) await syncNow();
    });
    try {
      const sb = getClient();
      sb.auth.getSession().then(async ({ data, error }) => {
        if (error) throw error;
        if (data.session?.user) {
          currentUser = data.session.user;
          await updateSessionUI();
          await syncNow();
        } else {
          await updateSessionUI();
        }
      }).catch(error => status(error.message || "Could not restore Supabase session.", "error"));
      sb.auth.onAuthStateChange((_event, session) => {
        currentUser = session?.user || null;
        updateSessionUI();
      });
    } catch {
      updateSessionUI();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
