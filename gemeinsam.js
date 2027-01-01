// Wird von der Seite und vom Service Worker verwendet
self.rpc = async (name, daten, frist) => {
  const r = await fetch(`${LP.url}/rest/v1/rpc/${name}`, {
    method: "POST", keepalive: true, signal: frist ? AbortSignal.timeout(frist) : undefined,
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
// Quittungen (ab v0.1.1): zuerst mit Uhrzeit am Handy speichern, dann melden. Android hält den Browser im Hintergrund
// oft mitten im Melden an. Dann wird beim nächsten Aufwachen mit der richtigen Zeit nachgemeldet.
const melden = async (nr, e) => {
  const start = Date.now();
  await rpc("pt_quittung", { p_id: e.id, p_art: e.art, p_vor_ms: start - e.um }, 10000);
  // Hat das Melden selbst lange gedauert, war der Browser angehalten und die Zeit am Server ist zu spät: nochmals melden
  if (Date.now() - start > 5000) throw new Error("angehalten");
  await tun("quittungen", "readwrite", s => s.delete(nr));
};
self.quittung = async (id, art, um = Date.now()) => {
  const e = { id, art, um }, nr = await tun("quittungen", "readwrite", s => s.add(e));
  for (const pause of [0, 1500, 4000]) {
    if (pause) await new Promise(f => setTimeout(f, pause));
    try { await melden(nr, e); return true; } catch (x) { /* bleibt gespeichert */ }
  }
  return false;
};
self.nachreichen = async () => {
  const [schl, werte] = await Promise.all([tun("quittungen", "readonly", s => s.getAllKeys()), tun("quittungen", "readonly", s => s.getAll())]);
  for (let i = 0; i < Math.min(schl.length, werte.length); i++) { try { await melden(schl[i], werte[i]); } catch (x) { return; } }
};
self.zuBytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
self.alsAbo = a => { const j = a.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };
