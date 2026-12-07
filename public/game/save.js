'use strict';
/* =====================================================================
   SAVE SYSTEM — IndexedDB (worlds + modified chunks), memory fallback
   ===================================================================== */
const DB = {
  db: null, mem: { worlds: new Map(), chunks: new Map() }, ok: false,
  open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open('voxelands_v1', 1);
        r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('worlds')) d.createObjectStore('worlds', { keyPath: 'id' }); if (!d.objectStoreNames.contains('chunks')) d.createObjectStore('chunks'); };
        r.onsuccess = () => { this.db = r.result; this.ok = true; res(true); };
        r.onerror = () => { console.warn('IndexedDB unavailable, using memory'); res(false); }; r.onblocked = () => res(false);
      } catch (e) { console.warn('IndexedDB error', e); res(false); }
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => { try { const tx = this.db.transaction(store, mode), st = tx.objectStore(store), r = fn(st); tx.oncomplete = () => res(r && r.result !== undefined ? r.result : undefined); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); } catch (e) { rej(e); } });
  },
  async listWorlds() { if (!this.ok) return [...this.mem.worlds.values()]; return this.req('worlds', 'readonly', s => s.getAll()); },
  async saveWorld(meta) { if (!this.ok) { this.mem.worlds.set(meta.id, JSON.parse(JSON.stringify(meta))); return; } return this.req('worlds', 'readwrite', s => s.put(meta)); },
  async getWorld(id) { if (!this.ok) return this.mem.worlds.get(id); return this.req('worlds', 'readonly', s => s.get(id)); },
  async deleteWorld(id) {
    if (!this.ok) { this.mem.worlds.delete(id); for (const k of [...this.mem.chunks.keys()]) if (k.startsWith(id + '|')) this.mem.chunks.delete(k); return; }
    await this.req('worlds', 'readwrite', s => s.delete(id)); await this.req('chunks', 'readwrite', s => s.delete(IDBKeyRange.bound(id + '|', id + '|\uffff')));
  },
  ck(wid, dim, cx, cz) { return wid + '|' + dim + '|' + cx + ',' + cz; },
  async putChunk(wid, dim, cx, cz, data) { const k = this.ck(wid, dim, cx, cz); if (!this.ok) { this.mem.chunks.set(k, data); return; } return this.req('chunks', 'readwrite', s => s.put(data, k)); },
  async getChunk(wid, dim, cx, cz) { const k = this.ck(wid, dim, cx, cz); if (!this.ok) return this.mem.chunks.get(k) || null; try { const r = await this.req('chunks', 'readonly', s => s.get(k)); return r || null; } catch (e) { return null; } },
};
