// Web v0.1.1
importScripts("config.js?v=0.1.1", "gemeinsam.js?v=0.1.1");
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(clients.claim()));

self.addEventListener("push", e => {
  const um = Date.now();
  let d = {};
  try { d = e.data.json(); } catch (x) { /* ohne Inhalt trotzdem anzeigen */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.titel || "TEST: LP Terminbörse", {
      body: d.text || "Nur ein Test. Bitte antippen.", tag: d.id || "test", icon: "icon-192.png", badge: "badge.png", lang: "de", data: { id: d.id, typ: d.typ }
    }),
    d.id ? quittung(d.id, "angekommen", um).then(ok => ok && nachreichen()).catch(() => {}) : null
  ]));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const id = (e.notification.data || {}).id;
  const oeffnen = async () => {
    const offen = await clients.matchAll({ type: "window", includeUncontrolled: true });
    const c = offen.find(x => x.url.startsWith(self.registration.scope));
    if (c) { try { await c.focus(); } catch (x) { /* schon vorne */ } return; }
    return clients.openWindow("./#n=" + (id || ""));
  };
  const melden = async () => {
    if (id) await quittung(id, "geoeffnet");
    for (const c of await clients.matchAll({ type: "window", includeUncontrolled: true })) c.postMessage("neu");
  };
  e.waitUntil(Promise.all([oeffnen(), melden()]));
});

// Der Browser hat die Anmeldung erneuert
self.addEventListener("pushsubscriptionchange", e => e.waitUntil((async () => {
  const [s, k] = [await lager.lies("schluessel"), await lager.lies("push")];
  if (!s || !k) return;
  const a = e.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: zuBytes(k) });
  await rpc("pt_erneuern", { p_schluessel: s, p_abo: alsAbo(a) });
})().catch(() => {})));
