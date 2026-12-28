"use strict";
const $ = s => document.querySelector(s), app = $("#app");
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
const ua = navigator.userAgent, q = new URLSearchParams(location.search);
const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
const installiert = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const kannPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const uhr = t => new Date(t).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
const tagT = t => { const d = new Date(t); return `${WT[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`; };
const terminT = s => { const [j, m, t] = s.split("-").map(Number); return `${WT[new Date(j, m - 1, t).getDay()]}, ${t}.${m}.${j}`; };
let schluessel = null, pushKey = null, reg = null, takt = 0, letzte = "", form = { code: "", kz: "", ok: false };
const NETZ = "Keine Verbindung zum Server. Bitte prüfe dein Internet und versuche es nochmals.";

function zeige(h, breit) {
  if (h === letzte) return; letzte = h;
  app.className = breit ? "breit" : ""; app.innerHTML = h;
}
const btn = (t, a, x = "", c = "") => `<button class="btn ${c}" data-a="${a}" data-x="${esc(x)}">${t}</button>`;
const fehler = t => { const e = $(".err"); if (e) { e.textContent = t; e.scrollIntoView({ block: "nearest" }); } };
const frei = (b, an) => { if (b && b.isConnected) b.disabled = !an; };

async function handy() {
  let plattform = iOS ? "iPhone" : android ? "Android" : "PC", version = "", modell = "", browser = "";
  if (iOS) {
    if (/iPad/.test(ua) || navigator.platform === "MacIntel") plattform = "iPad";
    // Ab iOS 26 steht im Kennzeichen "OS 18_6", richtig ist die Safari-Version
    const s = ua.match(/Version\/(\d+(?:\.\d+)*)/), o = ua.match(/OS (\d+)[_.](\d+)/);
    const os = o ? o[1] + "." + o[2] : "";
    version = s && parseInt(s[1]) > parseInt(os || 0) ? s[1] : os || (s ? s[1] : ""); browser = "Home-Bildschirm";
  } else {
    const m = ua.match(/SamsungBrowser\/(\d+)/), f = ua.match(/Firefox\/(\d+)/), c = ua.match(/Chrome\/(\d+)/), e = ua.match(/EdgA?\/(\d+)/);
    browser = m ? "Samsung Internet " + m[1] : f ? "Firefox " + f[1] : e ? "Edge " + e[1] : c ? "Chrome " + c[1] : "";
    version = (ua.match(/Android (\d+(?:\.\d+)?)/) || [])[1] || "";
    try {
      const h = await navigator.userAgentData.getHighEntropyValues(["platformVersion", "model"]);
      if (h.platformVersion) version = h.platformVersion.replace(/(\.0)+$/, ""); modell = h.model || "";
    } catch (x) { /* nicht jeder Browser verrät das */ }
  }
  return { plattform, version, modell, browser };
}

// ---------- Anleitung und Anmeldung ----------
const DS = `<ul><li><b>Gespeichert werden:</b> dein Kürzel, Handytyp mit Version, die Push-Kennung deines Handys, die Zeiten der Testnachrichten, deine Antworten darauf und ob dein Handy aus war.</li>
<li><b>Kein Name, keine Telefonnummer, keine echten Termine.</b> Bernd und Lukas sehen die Auswertung und wissen, zu wem ein Kürzel gehört.</li>
<li><b>Wo:</b> Datenbank bei Supabase in Frankfurt. Zugestellt wird über den Push-Dienst deines Browsers, zum Beispiel von Apple oder Google, der Inhalt ist verschlüsselt. Die Seite liegt bei GitHub. GitHub und Supabase verarbeiten beim Aufruf auch deine IP-Adresse.</li>
<li><b>Löschung:</b> spätestens 14 Tage nach deinem Testende, mit „Test beenden“ sofort.</li>
<li><b>Freiwillig:</b> Du kannst jederzeit aufhören. Fragen an lp.terminboerse@gmail.com.</li></ul>`;

function installieren() {
  zeige(`<div class="bub"><h1 tabindex="-1">Zuerst auf den Home-Bildschirm</h1><p>Am iPhone kommen Mitteilungen nur an, wenn du die Seite wie eine App öffnest. Das geht so:</p>
<ol><li>Öffne diese Seite in <b>Safari</b>.</li><li>Tippe auf <b>Teilen</b>, das Quadrat mit dem Pfeil nach oben. Siehst du es nicht, tippe zuerst auf die drei Punkte <b>···</b></li>
<li>Wähle <b>Zum Home-Bildschirm</b>. Dafür musst du eventuell nach unten wischen oder auf „Mehr“ tippen.</li><li>Steht dort <b>Als Web-App öffnen</b>, lass es eingeschaltet. Tippe auf <b>Hinzufügen</b>.</li>
<li>Schließe Safari und öffne <b>LP Push-Test</b> am Home-Bildschirm.</li></ol><p class="note">Deinen Einladungscode gibst du erst dort ein, nicht hier.</p></div>
<div class="bub"><p class="sm mut">Nötig ist mindestens iOS 16.4. Deine Version steht unter Einstellungen, Allgemein, Info.</p></div>`);
}
function gehtNicht() {
  zeige(`<div class="bub"><h1 tabindex="-1">Hier gehen keine Mitteilungen</h1>${iOS ? "<p>Dein iPhone braucht mindestens iOS 16.4. Ein Update findest du unter Einstellungen, Allgemein, Softwareupdate.</p>"
    : "<p>Wahrscheinlich ist die Seite direkt in WhatsApp oder in einem privaten Fenster offen. Kopiere die Adresse und öffne sie in <b>Chrome</b>.</p>" + btn("Adresse kopieren", "kopieren", location.origin + location.pathname, "p")}<div role="alert" class="err"></div></div>`);
}
function start() {
  zeige(`<div class="bub"><h1 tabindex="-1">Kommen Mitteilungen bei dir an?</h1><p>Eine Woche lang bekommst du 4 Testnachrichten pro Tag, zwischen 6 und 22 Uhr. Antippen, antworten, fertig.</p><p class="note">Lass dein Handy so eingestellt wie immer. Es ist völlig in Ordnung, wenn du einmal nicht reagierst.</p></div>
<div class="bub"><h2>Datenschutz, kurz gefasst</h2>${DS}</div>
<form class="bub" id="f"><div><label for="code">Dein Einladungscode</label><input type="text" id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" placeholder="ABCD-EFGH" value="${esc(form.code)}"></div>
<div><label for="kz">Dein Kürzel</label><input type="text" id="kz" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="z. B. BT1" value="${esc(form.kz)}"><p class="sm mut">2 bis 6 Zeichen, bitte nicht deinen ganzen Namen.</p></div>
<label class="chk"><input type="checkbox" id="ok" ${form.ok ? "checked" : ""}><span>Ich habe den Datenschutz-Hinweis gelesen und stimme zu.</span></label>
<div role="alert" class="err"></div><button class="btn p">Weiter</button></form>
<button class="lnk" data-a="auswertung">Auswertung (Bernd und Lukas)</button>`);
}
document.addEventListener("submit", async e => {
  e.preventDefault();
  const b = e.target.querySelector("button");
  if (e.target.id === "adm") { adminCode = $("#ac").value.trim(); frei(b, false); await auswertung(); return frei(b, true); }
  form = { code: $("#code").value.trim(), kz: $("#kz").value.trim(), ok: $("#ok").checked };
  if (!form.code) return fehler("Bitte gib deinen Einladungscode ein.");
  if (!/^[\p{L}\d]{2,6}$/u.test(form.kz)) return fehler("Das Kürzel braucht 2 bis 6 Buchstaben oder Ziffern.");
  if (!form.ok) return fehler("Bitte stimme dem Datenschutz-Hinweis zu.");
  frei(b, false); fehler("");
  try {
    const r = await rpc("pt_code_pruefen", { p_code: form.code });
    if (!r.ok) return fehler(r.fehler);
    erlauben();
  } catch (x) { fehler(NETZ); } finally { frei(b, true); }
});
function erlauben() {
  if (Notification.permission === "denied") return gesperrt();
  zeige(`<div class="bub"><h1 tabindex="-1">Mitteilungen erlauben</h1><p>Tippe auf den Knopf. Dein Handy fragt dich gleich, ob es Mitteilungen anzeigen darf.</p><p class="note">Wähle bitte <b>Erlauben</b>.</p><div role="alert" class="err"></div>${btn("Mitteilungen erlauben", "erlauben", "", "p")}${btn("Zurück", "zurueck")}</div>`);
  window.scrollTo(0, 0);
}
function gesperrt() {
  zeige(`<div class="bub"><h1 tabindex="-1">Mitteilungen sind gesperrt</h1><p>So schaltest du sie wieder ein:</p>${iOS
    ? "<ol><li>Öffne am iPhone <b>Einstellungen</b>, dann <b>Mitteilungen</b>.</li><li>Tippe auf <b>LP Push-Test</b>.</li><li>Schalte <b>Mitteilungen erlauben</b> ein.</li></ol>"
    : "<ol><li>Tippe oben links neben der Adresse auf das kleine Symbol.</li><li>Wähle <b>Berechtigungen</b> und dann <b>Benachrichtigungen</b>.</li><li>Schalte sie ein.</li></ol>"}${btn("Nochmals versuchen", "neuladen", "", "p")}</div>`);
}
async function abonnieren() {
  if (!pushKey) pushKey = await holeKey();
  const k = zuBytes(pushKey);
  let a = await reg.pushManager.getSubscription();
  if (a && a.options.applicationServerKey && String(new Uint8Array(a.options.applicationServerKey)) !== String(k)) { await a.unsubscribe(); a = null; }
  a = a || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  await lager.setz("push", pushKey);
  return a;
}
async function holeKey() {
  const r = await fetch(LP.url + "/functions/v1/versand"), j = await r.json();
  if (!j.schluessel) throw new Error("Push-Schlüssel fehlt");
  return j.schluessel;
}

// ---------- Laufender Test ----------
async function laden() {
  clearTimeout(takt);
  if (!schluessel || location.hash === "#auswertung") return;
  let s;
  try { await nachreichen(); s = await rpc("pt_stand", { p_schluessel: schluessel }); }
  catch (x) { if (!letzte.includes("data-stand")) zeige(`<div class="bub"><p>${NETZ}</p>${btn("Nochmals versuchen", "neuladen", "", "p")}</div>`); takt = setTimeout(laden, 10000); return; }
  if (!s.ok) { await vergessen(); return zeige(`<div class="bub"><h1 tabindex="-1">Deine Daten sind gelöscht</h1><p>Der Test ist für dieses Handy vorbei. Danke fürs Mitmachen!</p><p class="sm mut">Du kannst die App jetzt löschen.</p></div>`); }
  $("#unter").textContent = "Push-Test · " + s.kuerzel;
  let abo = null;
  try { abo = await reg.pushManager.getSubscription(); } catch (x) { /* unten behandelt */ }
  if (Notification.permission === "denied" && !s.vorbei) { gesperrt(); }
  else if (!s.vorbei && (!abo || s.abgemeldet || Notification.permission !== "granted")) {
    zeige(`<div class="bub" data-stand><h1 tabindex="-1">Mitteilungen neu einschalten</h1><p>Dein Handy ist gerade nicht mehr für Mitteilungen angemeldet. Ein Tipp genügt, der Test läuft dann weiter.</p><div role="alert" class="err"></div>${btn("Neu einschalten", "erneuern", "", "p")}</div>${ENDE()}`);
  } else if (!s.bereit) warten(s); else laufend(s);
  if (!document.hidden) takt = setTimeout(laden, s.bereit ? 15000 : 2500);
}
const ENDE = () => `<div class="bub"><p class="sm mut">Du möchtest nicht mehr mitmachen? Damit werden alle deine Testdaten sofort gelöscht.</p>${btn("Test beenden", "ende", "", "r")}</div>`;
function warten(s) {
  zeige(`<div class="bub" data-stand><h1 tabindex="-1">Tippe jetzt die Testnachricht an</h1><p>Sie heißt „TEST: Bitte antippen“ und kommt in wenigen Sekunden. Du siehst sie oben am Bildschirm oder in der Mitteilungszentrale.</p>
${s.test_fehler ? `<p class="note s">Der Versand hat nicht geklappt: ${esc(s.test_fehler)}. Bitte melde dich bei Bernd.</p>` : s.test_angekommen ? '<p class="note v">✅ Die Nachricht ist am Handy angekommen. Jetzt nur noch antippen.</p>' : '<p class="note w">⏳ Die Nachricht ist unterwegs.</p>'}
<p class="sm mut">Kommt nichts? Schau nach, ob „Nicht stören“ oder ein Fokus eingeschaltet ist.</p><div role="alert" class="err"></div>${btn("Testnachricht nochmals schicken", "nochmal")}</div>${ENDE()}`);
}
function laufend(s) {
  const offen = s.offen.map(o => `<section class="bub"><h2>TEST: Kannst du übernehmen?</h2><p class="big">${terminT(o.termin)}</p><p class="sm mut">Geschickt am ${tagT(o.gesendet)} um ${uhr(o.gesendet)}. Kein echter Termin.</p><div class="two">${btn("Ich kann", "antwort", o.id + ",kann", "p")}${btn("Ich kann nicht", "antwort", o.id + ",kann_nicht")}</div></section>`).join("");
  const nach = s.nachfragen.map(o => `<section class="bub"><h2>Kurze Frage</h2><p>Eine Nachricht vom <b>${tagT(o.gesendet)} um ${uhr(o.gesendet)}</b> kam verspätet oder gar nicht an. War dein Handy da ausgeschaltet oder ohne Netz?</p><div class="three">${btn("Ja", "offline", o.id + ",ja")}${btn("Nein", "offline", o.id + ",nein")}${btn("Weiß nicht", "offline", o.id + ",unbekannt")}</div></section>`).join("");
  zeige(`<div class="bub" data-stand>${s.vorbei ? '<h1 tabindex="-1">Der Test ist fertig, danke!</h1><p>Du bekommst keine Nachrichten mehr. Deine Daten werden spätestens 14 Tage nach dem Testende gelöscht.</p>'
    : `<h1 tabindex="-1">Dein Handy ist bereit</h1><p class="note v">✅ Der Test läuft bis ${tagT(new Date(s.ende).getTime() - 1000)} Du musst nichts weiter tun, außer Nachrichten anzutippen.</p>`}</div>
<div class="bub err" role="alert"></div>${offen}${nach}${!offen && !nach && !s.vorbei ? '<div class="bub"><p>Gerade ist nichts offen.</p></div>' : ""}
<div class="bub"><div><div class="zahl"><span>Nachrichten geschickt</span><b>${s.gesendet} von 28</b></div><div class="zahl"><span>Am Handy angekommen</span><b>${s.angekommen}</b></div><div class="zahl"><span>Beantwortet</span><b>${s.beantwortet}</b></div></div></div>${ENDE()}`);
}
async function vergessen() {
  try { const a = reg && await reg.pushManager.getSubscription(); if (a) await a.unsubscribe(); } catch (x) { /* egal */ }
  await lager.leeren(); schluessel = null; $("#unter").textContent = "Push-Test";
}

// ---------- Auswertung ----------
let adminCode = "", codes = [];
const proz = (a, b) => b ? (Math.floor(a / b * 1000) / 10).toLocaleString("de-AT") + " %" : "noch keine";
const dauer = s => s == null ? "" : s < 60 ? (Math.round(s * 10) / 10).toLocaleString("de-AT") + " s" : s < 3600 ? Math.round(s / 60) + " min" : (Math.round(s / 360) / 10).toLocaleString("de-AT") + " h";
function login(t = "") { clearTimeout(takt); zeige(`<form class="bub" id="adm"><h1 tabindex="-1">Auswertung</h1><label for="ac">Dein Admin-Code</label><input type="text" id="ac" autocomplete="off" spellcheck="false" maxlength="24"><div role="alert" class="err">${esc(t)}</div><button class="btn p">Anzeigen</button></form><button class="lnk" data-a="schliessen">Zurück</button>`); }
async function auswertung() {
  clearTimeout(takt);
  let r; try { r = await rpc("pt_auswertung", { p_admin: adminCode }); } catch (x) { return fehler(NETZ); }
  if (!r.ok) { adminCode = ""; letzte = ""; return login(r.fehler); }
  const g = r.geraete, ohne = r.gewertet - r.offline;
  const aus = g.filter(x => x.zustand === "ausgefallen" || x.zustand === "abgemeldet"), KL = { "läuft": "v", fertig: "v", ausgefallen: "s", abgemeldet: "s" };
  const urteil = (ok, offen) => offen ? '<span class="tag">noch offen</span>' : ok ? '<span class="tag v">passt</span>' : '<span class="tag s">passt nicht</span>';
  const kach = (t, w, u, z) => `<div class="bub"><h2>${t}</h2><span class="big">${w}</span><span>${u}</span><span class="sm mut">${z}</span></div>`;
  const L = r.luecken, steht = r.letzter_takt && Date.parse(r.jetzt) - Date.parse(r.letzter_takt) > 180000;
  zeige(`<div class="bub"><h1 tabindex="-1">Auswertung</h1><p class="sm mut">Stand ${tagT(r.jetzt)} ${uhr(r.jetzt)}, Handys: ${g.length}, gewertete Nachrichten: ${r.gewertet}. Test seit ${tagT(r.gestartet)}</p></div>
<div class="kach">${kach("In 2 Minuten angekommen", proz(r.puenktlich, ohne), urteil(r.puenktlich / ohne >= .95, !ohne), `Ziel 95 %. Nicht mitgezählt, weil das Handy aus oder offline war: ${r.offline}. Mit diesen: ${proz(r.puenktlich, r.gewertet)}.`)}
${kach("Ausgefallene Handys", aus.length, urteil(!aus.length, !r.gewertet), "Vom Push-Dienst abgemeldet oder 3 Nachrichten in Folge nicht angekommen, obwohl nicht offline.")}
${kach("Speichern", r.speicher_median == null ? "noch keine" : Math.round(r.speicher_median) + " ms", urteil(r.unter_1s / r.antworten > .5, !r.antworten), `Mittlerer Wert. ${r.unter_1s} von ${r.antworten} Antworten unter 1 Sekunde.`)}
${kach("Server", steht ? "steht" : L.length ? L.length + (L.length === 1 ? " Lücke" : " Lücken") : r.letzter_takt ? "läuft durch" : "noch nicht gestartet", urteil(!L.length && !steht, !r.letzter_takt), L.length ? "Zuletzt " + tagT(L[L.length - 1].von) + " " + uhr(L[L.length - 1].von) + " bis " + tagT(L[L.length - 1].bis) + " " + uhr(L[L.length - 1].bis) : "Keine Lücke über 3 Minuten.")}</div>
<div class="bub"><h2>Je Handy</h2>${g.length ? `<div class="tab"><table><thead><tr><th>Kürzel</th><th>Handy</th><th>Zustand</th><th>Quote ohne offline</th><th>mit offline</th><th>Dauer Mitte / längste</th><th>Später</th><th>Fehlt</th><th>Offline</th><th>Fehler</th><th>Geöffnet / Antwort</th></tr></thead><tbody>${g.map(x => `<tr><td><b>${esc(x.kuerzel)}</b></td><td data-l="Handy:">${esc([x.plattform, x.version].join(" "))}<br><span class="sm mut">${esc([x.modell, x.browser].filter(Boolean).join(", "))}</span></td><td><span class="tag ${KL[x.zustand] || "w"}">${esc(x.zustand)}</span></td><td data-l="Quote ohne offline:"><b>${proz(x.puenktlich, x.gewertet - x.offline)}</b> (${x.puenktlich} von ${x.gewertet - x.offline})</td><td data-l="Quote mit offline:">${proz(x.puenktlich, x.gewertet)}</td><td data-l="Dauer Mitte / längste:">${dauer(x.dauer_median)} / ${dauer(x.dauer_max)}</td><td data-l="Später:">${x.spaeter}</td><td data-l="Fehlt:">${x.fehlt}</td><td data-l="Offline:">${x.offline}${x.ungeklaert ? `<br><span class="sm mut">${x.ungeklaert} nicht beantwortet</span>` : ""}</td><td data-l="Fehler:">${x.fehler}${x.fehlertexte.length ? "<br><span class='sm mut'>" + x.fehlertexte.map(esc).join("<br>") + "</span>" : ""}</td><td data-l="Geöffnet / Antwort:">${x.geoeffnet} / ${x.antworten}</td></tr>`).join("")}</tbody></table></div>` : "<p>Noch kein Handy angemeldet.</p>"}
<p class="sm mut">Vorzeitig beendet und gelöscht: ${r.abgebrochen}. Diese Handys fehlen in den Zahlen.</p></div>
<div class="bub"><h2>Einladungscodes</h2><p>Jeder Code gilt für ein Handy und nur einmal. Noch ${r.codes_offen} unbenutzt.</p>${codes.length ? `<p class="note w">Bitte jetzt kopieren, die Codes werden nur einmal angezeigt.</p><div class="code">${codes.map(esc).join("<br>")}</div>` : ""}<div role="alert" class="err"></div><div class="two">${btn("1 Code erzeugen", "codes", 1)}${btn("5 Codes erzeugen", "codes", 5)}</div></div>
<div class="two">${btn("Aktualisieren", "aktual", "", "p")}${btn("Schließen", "schliessen")}</div>`, true);
}

// ---------- Knöpfe ----------
const A = {
  zurueck: () => start(), neuladen: () => location.reload(),
  async kopieren(x, b) { try { await navigator.clipboard.writeText(x); b.textContent = "Kopiert"; } catch (e) { fehler(x); } },
  async erlauben() {
    // Safari verlangt, dass direkt beim Antippen gefragt wird
    const e = await Notification.requestPermission();
    if (e === "denied") return gesperrt();
    if (e !== "granted") return fehler("Bitte wähle „Erlauben“, sonst kann der Test nicht starten.");
    try {
      const a = await abonnieren();
      const r = await rpc("pt_anmelden", { p_code: form.code, p_kuerzel: form.kz, p_fassung: LP.fassung, p_abo: alsAbo(a), p_handy: await handy() });
      if (!r.ok) return fehler(r.fehler);
      schluessel = r.schluessel; await lager.setz("schluessel", schluessel);
      window.scrollTo(0, 0); await laden();
    } catch (x) { fehler("Die Anmeldung hat nicht geklappt. Bitte versuche es nochmals. (" + x.message + ")"); }
  },
  async erneuern() {
    if (await Notification.requestPermission() !== "granted") return gesperrt();
    try {
      const alt = await reg.pushManager.getSubscription(); if (alt) await alt.unsubscribe();
      const r = await rpc("pt_erneuern", { p_schluessel: schluessel, p_abo: alsAbo(await abonnieren()) });
      if (!r.ok) return fehler(r.fehler);
      await laden();
    } catch (x) { fehler("Das hat nicht geklappt. Bitte versuche es nochmals. (" + x.message + ")"); }
  },
  async nochmal() { const r = await rpc("pt_testnachricht", { p_schluessel: schluessel }); if (!r.ok) fehler(r.fehler); else await laden(); },
  async antwort(x) {
    const [id, w] = x.split(","), t = performance.now();
    await rpc("pt_antwort", { p_schluessel: schluessel, p_id: id, p_antwort: w });
    const ms = Math.round(performance.now() - t);
    rpc("pt_dauer", { p_schluessel: schluessel, p_id: id, p_ms: ms }).catch(() => {});
    await laden();
  },
  async offline(x) { const [id, w] = x.split(","); await rpc("pt_offline", { p_schluessel: schluessel, p_id: id, p_wert: w }); await laden(); },
  ende() { clearTimeout(takt); zeige(`<div class="bub"><h1 tabindex="-1">Test wirklich beenden?</h1><p>Alle deine Testdaten werden sofort gelöscht. Das lässt sich nicht rückgängig machen, und dein Code gilt danach nicht mehr.</p><div role="alert" class="err"></div>${btn("Ja, beenden und löschen", "endeja", "", "r")}${btn("Nein, weitermachen", "weiter", "", "p")}</div>`); window.scrollTo(0, 0); },
  weiter: () => laden(),
  async endeja() { await rpc("pt_beenden", { p_schluessel: schluessel }); await vergessen(); zeige(`<div class="bub"><h1 tabindex="-1">Der Test ist beendet</h1><p>Deine Daten sind gelöscht. Danke fürs Mitmachen!</p><p class="sm mut">Du kannst die App jetzt vom Handy löschen.</p></div>`); },
  auswertung() { location.hash = "auswertung"; }, schliessen() { adminCode = ""; codes = []; history.replaceState(null, "", location.pathname + location.search); los(); },
  aktual: () => auswertung(),
  async codes(x) { const r = await rpc("pt_admin_neuer_code", { p_admin: adminCode, p_anzahl: +x }); if (!r.ok) return fehler(r.fehler); codes = r.codes; await auswertung(); }
};
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  frei(b, false);
  try { await A[b.dataset.a](b.dataset.x, b); } catch (x) { fehler(NETZ); } finally { frei(b, true); }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && !/id="(adm|f)"|endeja/.test(letzte)) laden(); });
addEventListener("hashchange", () => { if (location.hash === "#auswertung") login(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", () => { if (!/endeja/.test(letzte)) laden(); });

async function los() {
  letzte = "";
  if (location.hash === "#auswertung") return login();
  if (iOS && !installiert) return installieren();
  if (!iOS && !android && !q.has("pc")) return zeige(`<div class="bub"><h1 tabindex="-1">Bitte am Handy öffnen</h1><p>Der Test prüft Mitteilungen am Handy. Öffne dort diese Adresse:</p><p class="big" style="overflow-wrap:anywhere">${esc(location.host + location.pathname)}</p></div><button class="lnk" data-a="auswertung">Auswertung (Bernd und Lukas)</button>`);
  if (!kannPush) return gehtNicht();
  try {
    await navigator.serviceWorker.register("sw.js"); reg = await navigator.serviceWorker.ready;
    schluessel = await lager.lies("schluessel") || null;
  } catch (x) { return gehtNicht(); }
  if (schluessel) return laden();
  start();
  holeKey().then(k => pushKey = k).catch(() => {});
}
los();
