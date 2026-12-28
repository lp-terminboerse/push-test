// Wird von der Seite und vom Service Worker verwendet
self.rpc = async (name, daten) => {
  const r = await fetch(`${LP.url}/rest/v1/rpc/${name}`, {
    method: "POST", keepalive: true,
    headers: { apikey: LP.key, "Content-Type": "application/json" }, body: JSON.stringify(daten)
  });
  if (!r.ok) throw new Error("Server " + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
};
// Kleiner Speicher, den Seite und Service Worker teilen
const db = () => new Promise((ok, no) => {
  const q = indexedDB.open("lp-push-test", 1);
  q.onupgradeneeded = () => { q.result.createObjectStore("werte"); q.result.createObjectStore("quittungen", { autoIncrement: true }); };
  q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error);
});
const tun = async (lager, art, f) => {
  const d = await db();
  try {
    return await new Promise((ok, no) => {
      const t = d.transaction(lager, art), q = f(t.objectStore(lager));
      t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error);
    });
  } finally { d.close(); }
};
self.lager = {
  lies: k => tun("werte", "readonly", s => s.get(k)),
  setz: (k, v) => tun("werte", "readwrite", s => s.put(v, k)),
  leeren: async () => { await tun("werte", "readwrite", s => s.clear()); await tun("quittungen", "readwrite", s => s.clear()); }
};
// Quittungen: gleich melden, sonst merken und später mit der richtigen Zeit nachreichen
self.quittung = async (id, art) => {
  const e = { id, art, um: Date.now() };
  for (const pause of [0, 1500, 4000]) {
    if (pause) await new Promise(f => setTimeout(f, pause));
    try { await rpc("pt_quittung", { p_id: e.id, p_art: e.art, p_vor_ms: Date.now() - e.um }); return true; } catch (x) { /* nächster Versuch */ }
  }
  await tun("quittungen", "readwrite", s => s.add(e));
  return false;
};
self.nachreichen = async () => {
  const [schl, werte] = [await tun("quittungen", "readonly", s => s.getAllKeys()), await tun("quittungen", "readonly", s => s.getAll())];
  for (let i = 0; i < schl.length; i++) {
    const e = werte[i];
    try { await rpc("pt_quittung", { p_id: e.id, p_art: e.art, p_vor_ms: Date.now() - e.um }); } catch (x) { return; }
    await tun("quittungen", "readwrite", s => s.delete(schl[i]));
  }
};
self.zuBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
self.alsAbo = a => { const j = a.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };
