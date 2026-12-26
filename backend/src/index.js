import express from "express";
import "./async-routes.js";
import http from "node:http";
import rateLimit from "express-rate-limit";
import httpProxy from "http-proxy";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { env } from "./env.js";
import { login, requireAdmin, requireAuth } from "./auth.js";
import { listUsers, getUser, createUser, deleteUser, reissueActivation, changePassword, activate } from "./users.js";
import { publicSmtp, saveSmtp, smtpConfigured } from "./settings.js";
import { sendMail } from "./mailer.js";
import { setOwner, ownerOf, metaOf, pruneOld, setReport } from "./recstore.js";
import { listScenarios, getScenario } from "./scenarios.js";
import { createSession, listSessions, killSession, sessionHost, sessionExists, startReaper, ensureNetwork, cleanupOnBoot, systemUsage, purgeAll, resetSession, ensureStarted, isPending, runCheck } from "./docker.js";

const app = express();
if (env.TRUST_PROXY) app.set("trust proxy", 1);
app.use(express.json());
// wasm : le lecteur des enregistrements en a besoin.
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
app.use((_req, res, next) => { res.set({ "Content-Security-Policy": CSP, "Strict-Transport-Security": "max-age=31536000", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN", "Referrer-Policy": "same-origin" }); next(); });
const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

// ── API admin ───────────────────────────────────────────────────────────────
app.use("/api/login", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  message: { error: "Trop de tentatives de connexion, réessayez plus tard." } }));
app.post("/api/login", async (req, res) => {
  const r = await login(req.body?.email, req.body?.password);
  if (r?.locked) { const min = Math.ceil((r.until - Date.now()) / 60000); return res.status(429).json({ error: `Trop d'échecs. Compte verrouillé ${min} min.` }); }
  r ? res.json({ token: r.token, role: r.role }) : res.status(401).json({ error: "Identifiants invalides" });
});
app.get("/api/me", requireAuth, (req, res) => {
  const u = req.user.role === "admin" ? null : getUser(req.user.email);
  res.json({ email: req.user.email, role: req.user.role, maxLinks: u ? u.maxLinks : null });
});
app.post("/api/change-password", requireAuth, async (req, res) => {
  if (req.user.role === "admin") return res.status(400).json({ error: "Le mot de passe admin se change via le fichier .env" });
  try { await changePassword(req.user.email, req.body?.current, req.body?.newPassword); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// Activation d'un compte via le lien reçu par e-mail.
app.post("/api/activate", async (req, res) => {
  try { const email = await activate(req.body?.token, req.body?.password); res.json({ ok: true, email }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

// ── Réglages e-mail (SMTP) — admin ───────────────────────────────────────────
app.get("/api/settings/smtp", requireAdmin, (_req, res) => res.json(publicSmtp()));
app.put("/api/settings/smtp", requireAdmin, (req, res) => { saveSmtp(req.body || {}); res.json(publicSmtp()); });
app.post("/api/settings/smtp/test", requireAdmin, async (req, res) => {
  try { await sendMail("[Testatus] Test SMTP", "Configuration e-mail opérationnelle.", req.body?.to || req.user.email); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: String(e.message) }); }
});

// ── Comptes examinateurs (admin) ─────────────────────────────────────────────
app.get("/api/users", requireAdmin, (_req, res) => res.json({ users: listUsers() }));
app.post("/api/users", requireAdmin, async (req, res) => {
  try {
    const r = createUser(req.body?.email);
    let emailed = false, mailError = null;
    if (smtpConfigured()) {
      try { await sendMail("Activation de votre compte Testatus", `Bonjour,\n\nUn compte examinateur a été créé pour vous sur Testatus.\nDéfinissez votre mot de passe via ce lien (valable 48 h) :\n\n${r.link}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`, r.email); emailed = true; }
      catch (e) { mailError = String(e.message); }
    }
    res.json({ email: r.email, emailed, mailError, link: emailed ? undefined : r.link });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post("/api/users/:email/reset", requireAdmin, async (req, res) => {
  try {
    const r = reissueActivation(req.params.email);
    let emailed = false, mailError = null;
    if (smtpConfigured()) {
      try { await sendMail("Réinitialisation de votre compte Testatus", `Bonjour,\n\nVoici un nouveau lien pour redéfinir votre mot de passe (valable 48 h) :\n\n${r.link}\n\nSi vous n'êtes pas à l'origine de cette demande, prévenez l'administrateur.`, r.email); emailed = true; }
      catch (e) { mailError = String(e.message); }
    }
    res.json({ email: r.email, emailed, mailError, link: emailed ? undefined : r.link });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete("/api/users/:email", requireAdmin, (req, res) => { deleteUser(req.params.email); res.json({ ok: true }); });

app.get("/api/scenarios", requireAuth, (_req, res) => res.json({ scenarios: listScenarios() }));

// Sessions : l'admin voit tout ; un examinateur ne voit QUE les siennes.
app.get("/api/sessions", requireAuth, async (req, res) => {
  try {
    let sessions = await listSessions();
    if (req.user.role !== "admin") sessions = sessions.filter((s) => s.owner === req.user.email);
    res.json({ sessions });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.post("/api/sessions", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      const u = getUser(req.user.email); const max = u ? u.maxLinks : env.USER_MAX_LINKS;
      const mine = (await listSessions()).filter((s) => s.owner === req.user.email).length;
      if (mine >= max) return res.status(403).json({ error: `Limite atteinte : ${max} liens maximum.` });
    }
    const s = await createSession(req.body?.scenarioId, { ttlMin: req.body?.ttlMin, label: req.body?.label, deferred: !!req.body?.deferred, owner: req.user.email });
    setOwner(s.token, { owner: req.user.email, scenario: req.body?.scenarioId, label: req.body?.label, createdAt: Date.now() });
    res.json(s);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Envoyer le lien candidat par e-mail.
app.post("/api/sessions/:token/send-mail", requireAuth, async (req, res) => {
  const token = req.params.token;
  if (!(await ownsOrAdmin(req, token))) return res.status(403).json({ error: "Non autorisé" });
  const to = String(req.body?.to || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: "E-mail destinataire invalide" });
  const sessions = await listSessions();
  const s = sessions.find((x) => x.token === token);
  if (!s) return res.status(404).json({ error: "Session introuvable" });
  const sc = listScenarios().find((x) => x.id === s.scenarioId);
  const url = `${env.PUBLIC_URL}/lab/${token}`;
  const label = s.label ? ` — ${s.label}` : "";
  const deferred = s.pending || s.state === "en attente";
  const text = [
    `Bonjour,`,
    ``,
    `Vous êtes convié(e) à passer une épreuve technique Testatus.`,
    ``,
    `Épreuve : ${sc?.name || s.scenarioId}${label}`,
    deferred ? `Durée : ${s.ttlMin || 60} min (le chrono démarre à votre premier accès)` : `Temps restant : session déjà démarrée`,
    ``,
    `Votre lien personnel :`,
    url,
    ``,
    deferred ? `Ce lien est valable 30 jours. Ne le partagez pas.` : `Ce lien est à usage unique. Ne le partagez pas.`,
    ``,
    `Bonne chance !`,
  ].join("\n");
  try {
    await sendMail(`[Testatus] Votre épreuve technique${label}`, text, to);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: String(e.message) }); }
});

// ── Statistiques par scénario ─────────────────────────────────────────────
app.get("/api/stats", requireAdmin, async (_req, res) => {
  try {
    const { recordings } = await (async () => {
      const { readdir, stat, readFile } = await import("node:fs/promises");
      const files = (await readdir(env.REC_DIR).catch(() => [])).filter((f) => f.endsWith(".cast"));
      const recs = await Promise.all(files.map(async (f) => {
        const id = f.replace(/\.cast$/, "");
        const st = await stat(join(env.REC_DIR, f)).catch(() => null);
        return { id, size: st?.size || 0, mtime: st?.mtimeMs || 0, ...metaOf(id) };
      }));
      return { recordings: recs };
    })();
    // Agréger par scénario.
    const byScenario = {};
    for (const r of recordings) {
      const sid = r.scenario || "inconnu";
      if (!byScenario[sid]) byScenario[sid] = { scenarioId: sid, total: 0, withReport: 0, avgSizeKb: 0, sizes: [] };
      byScenario[sid].total++;
      if (r.report) byScenario[sid].withReport++;
      byScenario[sid].sizes.push(r.size);
    }
    const stats = Object.values(byScenario).map((s) => ({
      scenarioId: s.scenarioId,
      name: listScenarios().find((x) => x.id === s.scenarioId)?.name || s.scenarioId,
      total: s.total,
      withReport: s.withReport,
      completionRate: s.total ? Math.round((s.withReport / s.total) * 100) : 0,
      avgSizeKb: s.sizes.length ? Math.round(s.sizes.reduce((a, b) => a + b, 0) / s.sizes.length / 1024) : 0,
    })).sort((a, b) => b.total - a.total);
    res.json({ stats, totalSessions: recordings.length });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
// Un examinateur ne peut agir que sur ses propres sessions.
async function ownsOrAdmin(req, token) {
  if (req.user.role === "admin") return true;
  const s = (await listSessions()).find((x) => x.token === token);
  return s && s.owner === req.user.email;
}
app.delete("/api/sessions/:token", requireAuth, async (req, res) => {
  if (!(await ownsOrAdmin(req, req.params.token))) return res.status(403).json({ error: "Non autorisé" });
  await killSession(req.params.token); res.json({ ok: true });
});
app.get("/api/system", requireAdmin, async (_req, res) => res.json(await systemUsage()));
app.post("/api/purge", requireAdmin, async (_req, res) => res.json(await purgeAll()));

// ── Page candidat : brief + terminal ─────────────────────────────────────────
app.get("/lab/:token", async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(404).send(page404());
  // Démarre la session si elle était en attente (démarrage différé).
  let ready;
  try { ready = await ensureStarted(token); }
  catch (e) { console.error("[testatus] démarrage :", e.message); return res.status(503).send(errorPage("L'environnement n'a pas pu démarrer", "Réessaie dans une minute. Si cela continue, préviens l'examinateur.")); }
  if (!ready) return res.status(404).send(page404());
  res.sendFile(join(pub, "candidate.html"));
});
// Métadonnées de la session (scénario, brief) pour la page candidat.
app.get("/api/lab/:token", async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(400).json({ error: "jeton invalide" });
  const sessions = await listSessions().catch(() => []);
  const s = sessions.find((x) => x.token === token);
  if (!s) return res.status(404).json({ error: "session introuvable" });
  const sc = getScenario(s.scenarioId);
  res.json({ scenario: sc ? { name: sc.name, category: sc.category, brief: sc.brief } : null, expires: s.expires });
});

// Vérifie si l'objectif du scénario est atteint (le candidat interroge périodiquement).
app.get("/api/lab/:token/check", async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(400).json({ error: "jeton invalide" });
  res.json(await runCheck(token));
});

// Le candidat termine lui-même son épreuve (finalise l'enregistrement).
app.post("/api/lab/:token/finish", async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(400).json({ error: "jeton invalide" });
  const diagnostic = String(req.body?.diagnostic || "").trim();
  const improvements = String(req.body?.improvements || "").trim();
  if (diagnostic.length < 3 || improvements.length < 3) return res.status(400).json({ error: "Compte-rendu requis : renseigne le diagnostic et les pistes d'amélioration." });
  if (!metaOf(token)) return res.status(404).json({ error: "Session introuvable" });
  setReport(token, { diagnostic, improvements, at: Date.now() });
  await killSession(token);
  res.json({ ok: true });
});

// Réinitialisation par le candidat (protégée par le jeton dans l'URL).
app.post("/api/lab/:token/reset", async (req, res) => {
  const token = req.params.token;
  if (!/^[a-f0-9]{32}$/.test(token)) return res.status(400).json({ error: "jeton invalide" });
  try { res.json(await resetSession(token)); }
  catch (e) { res.status(400).json({ error: String(e.message) }); }
});

// ── Proxy terminal (HTTP + WebSocket) vers le ttyd du conteneur ──────────────
const proxy = httpProxy.createProxyServer({ ws: true, changeOrigin: true });
proxy.on("error", (err, _req, res) => { try { res?.writeHead?.(502); res?.end?.("Terminal indisponible"); } catch {} });
// Le candidat contrôle ces pages : sans origine propre, leur JavaScript pourrait lire le jeton de l'examinateur.
const TERM_CSP = "sandbox allow-scripts allow-modals";
proxy.on("proxyRes", (r) => { r.headers["content-security-policy"] = TERM_CSP; });
// ttyd envoie Ctrl+V au shell et coupe la commande sur Ctrl+C, même si du texte est sélectionné.
const CLIPBOARD_KEYS = `<script>(function set(){
  if (!window.term) return setTimeout(set, 100);
  term.attachCustomKeyEventHandler((e) => {
    if (!e.ctrlKey || e.altKey || e.metaKey || e.type !== "keydown") return true;
    const k = e.key.toLowerCase();
    if (k === "v") return false; // le navigateur colle
    if (k === "c" && (e.shiftKey || term.hasSelection())) { e.preventDefault(); if (term.hasSelection()) document.execCommand("copy"); term.clearSelection(); return false; }
    return true;
  });
  // F12 : tmux quitte l'écran remonté, sinon il avale le texte collé.
  addEventListener("paste", () => term.input("\\x1b[24~", true), true);
  let turned = 0;
  term.attachCustomWheelEventHandler((e) => {
    for (turned += e.deltaMode ? e.deltaY * 20 : e.deltaY; Math.abs(turned) >= 50; turned -= Math.sign(turned) * 50)
      term.input(turned < 0 ? "\\x1b[5;2~" : "\\x1b[6;2~", true);
    return false;
  });
})()</script>`;
const tokenFromPath = (url) => { const m = (url || "").match(/^\/s\/([a-f0-9]{32})(\/|$)/); return m ? m[1] : null; };

// Middleware SANS préfixe : on garde l'URL complète /s/<token>/... intacte, car
// ttyd sert sur cette base (un app.use("/s/:token") retirerait le préfixe -> 404).
app.use(async (req, res, next) => {
  const token = tokenFromPath(req.url);
  if (!token) return next();
  if (!(await sessionExists(token))) return res.status(404).send("Session terminée ou introuvable.");
  if (req.method === "GET" && req.path === `/s/${token}/`) {
    // Le candidat contrôle ce serveur : suivre sa redirection lui ouvrirait le réseau interne.
    const page = await fetch(`http://${sessionHost(token)}:7681${req.path}`, { signal: AbortSignal.timeout(5000), redirect: "error" }).then((r) => r.ok && r.text()).catch(() => null);
    if (!page) return res.status(502).send("Terminal indisponible");
    return res.set("content-security-policy", TERM_CSP).type("html").send(page + CLIPBOARD_KEYS);
  }
  proxy.web(req, res, { target: `http://${sessionHost(token)}:7681` });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ── Enregistrements de session (asciinema .cast) ─────────────────────────────
import { readdir, readFile, stat, unlink } from "node:fs/promises";
const REC_ID = /^[a-f0-9]{32}(__\d+)?$/; // token ou archive token__<ts>
function canAccessRec(req, id) { return req.user.role === "admin" || ownerOf(id) === req.user.email; }

app.get("/api/recordings", requireAuth, async (req, res) => {
  try {
    const files = (await readdir(env.REC_DIR)).filter((f) => f.endsWith(".cast"));
    let recs = await Promise.all(files.map(async (f) => {
      const id = f.replace(/\.cast$/, "");
      const st = await stat(join(env.REC_DIR, f)).catch(() => null);
      let title = ""; try { const head = JSON.parse((await readFile(join(env.REC_DIR, f), "utf8")).split("\n")[0] || "{}"); title = head.title || ""; } catch {}
      return { id, title, size: st?.size || 0, mtime: st?.mtimeMs || 0, owner: ownerOf(id) || "", report: metaOf(id)?.report || null };
    }));
    if (req.user.role !== "admin") recs = recs.filter((r) => r.owner === req.user.email);
    res.json({ recordings: recs.sort((a, b) => b.mtime - a.mtime) });
  } catch (e) { res.json({ recordings: [], error: String(e.message) }); }
});
app.get("/api/recordings/:id/cast", requireAuth, async (req, res) => {
  const id = req.params.id;
  if (!REC_ID.test(id)) return res.status(400).end();
  if (!canAccessRec(req, id)) return res.status(403).json({ error: "Non autorisé" });
  try { res.type("text/plain").send(await readFile(join(env.REC_DIR, id + ".cast"), "utf8")); }
  catch { res.status(404).json({ error: "Enregistrement introuvable" }); }
});
// Téléchargement du .cast (pièce jointe).
app.get("/api/recordings/:id/download", requireAuth, async (req, res) => {
  const id = req.params.id;
  if (!REC_ID.test(id)) return res.status(400).end();
  if (!canAccessRec(req, id)) return res.status(403).json({ error: "Non autorisé" });
  const m = metaOf(id); const fname = `${(m?.scenario || "session")}-${id.slice(0, 8)}.cast`;
  res.setHeader("Content-Disposition", `attachment; filename="${fname}"`);
  try { res.type("application/octet-stream").send(await readFile(join(env.REC_DIR, id + ".cast"), "utf8")); }
  catch { res.status(404).json({ error: "Enregistrement introuvable" }); }
});
app.delete("/api/recordings/:id", requireAuth, async (req, res) => {
  const id = req.params.id;
  if (!REC_ID.test(id)) return res.status(400).end();
  if (!canAccessRec(req, id)) return res.status(403).json({ error: "Non autorisé" });
  await unlink(join(env.REC_DIR, id + ".cast")).catch(() => {});
  res.json({ ok: true });
});
// Export HTML autonome : double-clic -> lecture dans le navigateur (rien à installer).
app.get("/api/recordings/:id/html", requireAuth, async (req, res) => {
  const id = req.params.id;
  if (!REC_ID.test(id)) return res.status(400).end();
  if (!canAccessRec(req, id)) return res.status(403).json({ error: "Non autorisé" });
  let cast; try { cast = await readFile(join(env.REC_DIR, id + ".cast"), "utf8"); } catch { return res.status(404).json({ error: "Introuvable" }); }
  const m = metaOf(id); const title = (m ? `${m.scenario || "session"} — ${m.label || ""}` : id).trim();
  const data = JSON.stringify(cast).replace(/</g, "\\u003c"); // sûr dans <script>
  // Lecteur inclus dans le fichier : il doit se lire sans réseau.
  const player = (ext) => readFile(join(pub, "suite/vendor/asciinema-player-3.6.3." + ext), "utf8");
  const [css, js] = await Promise.all([player("css"), player("min.js")]);
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Enregistrement — ${title.replace(/[<>&]/g, "")}</title>
<style>${css}</style>
<style>body{background:#15171b;color:#e4e7ec;font-family:system-ui,sans-serif;margin:0;padding:24px}h1{font-size:16px;font-weight:600}.wrap{max-width:1000px;margin:0 auto}</style></head>
<body><div class="wrap"><h1>${title.replace(/[<>&]/g, "")}</h1><div id="p"></div>
<p style="color:#98a0ac;font-size:12px">Les temps morts (&gt; 2 s) sont raccourcis automatiquement.</p></div>
<script>${js.replace(/<\/script/gi, "<\\/script")}</script>
<script>AsciinemaPlayer.create({data:${data}},document.getElementById("p"),{idleTimeLimit:2,fit:"width",terminalFontSize:"14px"});</script>
</body></html>`;
  res.setHeader("Content-Disposition", `attachment; filename="${(m?.scenario || "session")}-${id.slice(0, 8)}.html"`);
  res.type("text/html").send(html);
});

// Page d'activation de compte (définition du mot de passe).
app.get("/activer/:token", (_req, res) => res.sendFile(join(pub, "activate.html")));
app.get("/", (_req, res) => res.sendFile(join(pub, "admin.html")));
app.use(express.static(pub));

const server = http.createServer(app);
// Une seule connexion terminal active par session : une nouvelle connexion
// (nouvel onglet) ferme la précédente. Empêche deux sessions candidat en
// parallèle et évite le partage tmux qui rétrécit le terminal.
const activeWs = new Map(); // token -> socket courant
server.on("upgrade", async (req, socket, head) => {
  const token = tokenFromPath(req.url);
  if (!token || !(await sessionExists(token))) { socket.destroy(); return; }
  const prev = activeWs.get(token);
  if (prev && prev !== socket) { try { prev.destroy(); } catch {} } // couper l'ancienne connexion
  activeWs.set(token, socket);
  socket.on("close", () => { if (activeWs.get(token) === socket) activeWs.delete(token); });
  proxy.ws(req, socket, head, { target: `http://${sessionHost(token)}:7681` });
});

const page404 = () => errorPage("Session introuvable", "Ce lien a expiré ou n'existe pas. Demande un nouveau lien à l'examinateur.");
function errorPage(title, text) { return `<!doctype html><meta charset=utf-8><body style="font-family:system-ui;background:#15171b;color:#e4e7ec;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>${title}</h1><p style="color:#98a0ac">${text}</p></div></body>`; }

ensureNetwork().catch((e) => console.error("[testatus] réseau :", e.message));
cleanupOnBoot();
startReaper();
// Rétention des enregistrements : purge quotidienne des .cast de plus de 14 jours.
pruneOld(14).catch(() => {});
setInterval(() => pruneOld(14).catch(() => {}), 6 * 3600 * 1000);
server.listen(env.PORT, () => console.log(`Testatus → http://localhost:${env.PORT} (réseau lab : ${env.LAB_NETWORK})`));
