// Obras salvas no próprio aparelho (IndexedDB). Nada vai para nuvem.
const open = () => new Promise((ok, no) => { const r = indexedDB.open("drma", 1); r.onupgradeneeded = () => r.result.createObjectStore("works", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction("works", mode); const q = fn(t.objectStore("works")); t.oncomplete = () => ok(q && q.result); t.onerror = () => no(t.error); }); };
export const saveWork = (w) => tx("readwrite", (s) => s.put(w));
export const getWork = (id) => tx("readonly", (s) => s.get(id));
export const listWorks = async () => ((await tx("readonly", (s) => s.getAll())) || []).sort((a, b) => b.created - a.created);
export const deleteWork = (id) => tx("readwrite", (s) => s.delete(id));
