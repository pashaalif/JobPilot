/* JobPilot local database mirror: IndexedDB backup of browser data, separate from localStorage. */
(() => {
  "use strict";
  const DB_NAME = "jobpilot-local-db";
  const STORE = "records";
  let dbPromise;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("IndexedDB is unavailable in this browser."));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "key" }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local database."));
    });
    return dbPromise;
  }
  async function put(key, value) { const db = await openDB(); return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).put({key, value, savedAt:new Date().toISOString()});tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);}); }
  async function all() { const db=await openDB(); return new Promise((resolve,reject)=>{const r=db.transaction(STORE,"readonly").objectStore(STORE).getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error);}); }
  async function remove(key) { const db=await openDB(); return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);}); }
  function rawSet(key,value) { try { Storage.prototype.setItem.call(localStorage,key,value); } catch(e) { console.warn("JobPilot compatibility cache write failed",e); } }
  async function migrateAndRestore() {
    try {
      const records=await all(); const map=new Map(records.map(r=>[r.key,r]));
      // Existing browser records win on migration; missing cache values can be restored from IndexedDB.
      for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(!key)continue;const value=localStorage.getItem(key);if(value!==null)await put(key,value);}
      // Keep legacy recovery snapshots in IndexedDB, then free localStorage quota.
      for (const key of ["jobpilot.v12.preCloudApplyBackup", "jobpilot.v12.preMigrationBackup"]) {
        const value = localStorage.getItem(key);
        if (value !== null) {
          await put(key, value);
          Storage.prototype.removeItem.call(localStorage, key);
        }
      }
      for(const [key,record] of map){if(["jobpilot.v12.preCloudApplyBackup","jobpilot.v12.preMigrationBackup"].includes(key))continue;if(localStorage.getItem(key)===null && typeof record.value==="string")rawSet(key,record.value);}
      window.dispatchEvent(new CustomEvent("jobpilot:local-db-ready",{detail:{records:map.size}}));
      const status=document.getElementById("localDbStatus"); if(status)status.textContent="Local storage ready · IndexedDB mirror";
    } catch(e) { console.warn("JobPilot IndexedDB initialization failed",e); const status=document.getElementById("localDbStatus");if(status)status.textContent="IndexedDB unavailable · browser storage in use"; }
  }
  const originalSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){originalSet.call(this,key,value);if(this===localStorage)put(String(key),String(value)).catch(e=>{console.warn("IndexedDB mirror write failed",e);const s=document.getElementById("localDbStatus");if(s)s.textContent="Local database backup needs attention";});};
  const originalRemove=Storage.prototype.removeItem;
  Storage.prototype.removeItem=function(key){originalRemove.call(this,key);if(this===localStorage)remove(String(key)).catch(()=>{});};
  const originalClear=Storage.prototype.clear;
  Storage.prototype.clear=function(){originalClear.call(this);if(this===localStorage)all().then(rows=>Promise.all(rows.map(r=>remove(r.key)))).catch(()=>{});};
  window.JobPilotLocalDB={ready:migrateAndRestore(), async putRecord(key,value){if(typeof key!=="string"||!key)throw new Error("A record key is required.");return await put(key,typeof value==="string"?value:JSON.stringify(value));}, async getRecord(key){const db=await openDB();return await new Promise((resolve,reject)=>{const r=db.transaction(STORE,"readonly").objectStore(STORE).get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);});}, async removeRecord(key){return await remove(key);}, async exportAll(){return await all();}, async restore(records){for(const r of records||[])if(r&&typeof r.key==="string")await put(r.key,String(r.value??""));await migrateAndRestore();}};
})();
