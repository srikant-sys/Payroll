// Uploaded documents (proofs, supporting documents). The file itself is kept in the browser's IndexedDB, because
// documents are too large for the saved data; records keep the file name and a document id that points here.
const DB_NAME = 'fci-payroll-docs';
const STORE = 'files';

const openDb = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

const run = async (mode, fn) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const out = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(out?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
};

// A new document id. Give it to the record straight away; the file is stored in the background.
export const newDocId = () => `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function saveDoc(id, file) {
  return run('readwrite', (s) => s.put({ name: file.name, type: file.type, blob: file, at: Date.now() }, id)).catch(() => {});
}

export function getDoc(id) {
  return id ? run('readonly', (s) => s.get(id)).catch(() => null) : Promise.resolve(null);
}

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Opens a document in a new tab. Documents without a stored file (sample data, or attached before files were kept)
// open a short page that says so, instead of nothing happening.
export async function viewDoc(name, id) {
  const win = window.open('', '_blank'); // opened during the click, so the browser does not block it
  const doc = await getDoc(id);
  if (doc?.blob) {
    const url = URL.createObjectURL(doc.blob);
    if (win) win.location.href = url;
    else { const a = document.createElement('a'); a.href = url; a.download = doc.name || name; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  if (!win) return;
  win.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(name)}</title>
<body style="font:15px/1.5 Arial,sans-serif;color:#1d2b38;background:#eef2f5;margin:0;display:grid;place-items:center;min-height:100vh">
<div style="background:#fff;border-radius:14px;padding:28px 32px;max-width:520px;box-shadow:0 8px 24px rgba(0,0,0,.08)">
<div style="font-size:34px">📎</div><h2 style="margin:6px 0 4px">${esc(name)}</h2>
<p style="color:#55636f;margin:0">No file is stored for this document. It is DEMO / SAMPLE data, or it was attached before uploaded files were kept. Upload the document again on its screen to view it here.</p>
</div></body>`);
  win.document.close();
}
