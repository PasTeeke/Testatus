// Cycle de vie des conteneurs candidats via l'API Docker (socket monté).
// Chaque session = 1 conteneur jetable, réseau isolé, ressources plafonnées,
// auto-destruction. AUCUN socket Docker n'est exposé au conteneur candidat.
// Le candidat est root dans son conteneur : tout ce qui en sort est traité comme hostile.
import Docker from "dockerode";
import crypto from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { env } from "./env.js";
import { getScenario } from "./scenarios.js";
import { appendRecording, readSingleFile, recPath } from "./recmerge.js";

// DOCKER_HOST (posé par Compose) mène au filtre. Sans lui, le socket est utilisé directement.
const docker = process.env.DOCKER_HOST ? new Docker() : new Docker({ socketPath: env.DOCKER_SOCKET });
const LABEL = "testatus.session";

export function newToken() { return crypto.randomBytes(16).toString("hex"); }
// Un conteneur voisin peut lire ce nom par DNS inverse : il ne doit pas révéler le jeton.
const cname = (token) => `testatus_${crypto.createHash("sha256").update(token).digest("hex").slice(0, 32)}`;
const SEGMENT = "/var/lib/testatus-session.cast"; // dans le conteneur, jamais sur un volume partagé

// S'assure que le réseau isolé existe (interne = pas d'accès Internet).
export async function ensureNetwork() {
  const nets = await docker.listNetworks({ filters: { name: [env.LAB_NETWORK] } });
  if (!nets.find((n) => n.Name === env.LAB_NETWORK)) {
    await docker.createNetwork({ Name: env.LAB_NETWORK, Driver: "bridge", Internal: true, CheckDuplicate: true });
    console.log(`[testatus] réseau isolé créé : ${env.LAB_NETWORK}`);
  }
}

// Construit la HostConfig d'un conteneur candidat (commune + spécifique systemd).
function buildHostConfig(sc, token) {
  const base = {
    NetworkMode: env.LAB_NETWORK,
    Memory: env.LAB_MEMORY_MB * 1024 * 1024,
    NanoCpus: Math.round(env.LAB_CPUS * 1e9),
    PidsLimit: env.LAB_PIDS,
    AutoRemove: false, // l'enregistrement est lu après l'arrêt ; le nettoyage supprime ensuite le conteneur
    Tmpfs: { "/tmp": `rw,size=${env.LAB_TMP_MB}m,mode=1777`, ...sc.tmpfs },
    ...(sc.capAdd ? { CapAdd: sc.capAdd } : {}),
  };
  if (sc.systemd) {
    // systemd doit être PID 1 : besoin de SYS_ADMIN et des tmpfs /run.
    // Isolation un peu réduite pour cette famille (documenté).
    base.CapAdd = ["SYS_ADMIN", ...(sc.capAdd || [])];
    base.Tmpfs = { ...base.Tmpfs, "/run": "rw,mode=755", "/run/lock": "rw,mode=755" };
    base.CgroupnsMode = "private"; // systemd ne voit que ses propres cgroups
  } else {
    base.CapDrop = ["NET_RAW"];
    base.Init = true; // tini comme PID 1 : récolte les processus orphelins (pas de zombies)
    // NB : pas de "no-new-privileges" — le candidat DOIT pouvoir utiliser sudo.
  }
  return base;
}

// Démarre un conteneur pour un token donné (partagé par create et reset).
async function spawn(token, scenarioId, expires, label, owner = "") {
  const sc = getScenario(scenarioId);
  if (!sc) throw new Error("Scénario inconnu");
  await ensureNetwork();
  const spec = {
    name: cname(token),
    Image: sc.image,
    Env: [`TTYD_BASE=/s/${token}/`, `AS_ROOT=${sc.asRoot ? "1" : "0"}`, `REC_FILE=${SEGMENT}`, `REC_TITLE=${scenarioId} · ${label || "candidat"} · ${new Date().toISOString().slice(0, 16)}`],
    Labels: { [LABEL]: "1", "testatus.token": token, "testatus.scenario": scenarioId, "testatus.label": String(label || ""), "testatus.expires": String(expires), "testatus.owner": String(owner || "") },
    HostConfig: buildHostConfig(sc, token),
  };
  const container = await docker.createContainer(spec);
  await container.start();
  return container;
}

// Sessions en attente (démarrage différé) persistées sur disque + en mémoire.
const PENDING_FILE = () => { try { return `${env.DATA_DIR}/pending.json`; } catch { return null; } };
const pending = new Map(); // token -> { scenarioId, ttlMin, label, owner, createdAt }
function loadPending() { try { const f = PENDING_FILE(); if (f && existsSync(f)) { const d = JSON.parse(readFileSync(f, "utf8")); for (const [t, v] of Object.entries(d)) pending.set(t, v); } } catch {} }
function savePending() { try { const f = PENDING_FILE(); if (!f) return; mkdirSync(env.DATA_DIR, { recursive: true }); writeFileSync(f, JSON.stringify(Object.fromEntries(pending))); } catch {} }
loadPending();

// Crée une nouvelle session (nouveau token) pour un scénario.
// deferred=true : ne démarre rien maintenant, le chrono partira au 1er accès.
export async function createSession(scenarioId, { ttlMin = env.SESSION_TTL_MIN, label = "", deferred = false, owner = "" } = {}) {
  const sc = getScenario(scenarioId);
  if (!sc) throw new Error("Scénario inconnu");
  const token = newToken();
  const minutes = Math.max(5, Math.min(60, parseInt(ttlMin, 10) || env.SESSION_TTL_MIN));
  if (deferred) {
    pending.set(token, { scenarioId, ttlMin: minutes, label, owner, createdAt: Date.now() });
    savePending();
    return { token, scenarioId, deferred: true, url: `${env.PUBLIC_URL}/lab/${token}` };
  }
  const expires = Date.now() + minutes * 60000;
  await spawn(token, scenarioId, expires, label, owner);
  return { token, scenarioId, expires, url: `${env.PUBLIC_URL}/lab/${token}` };
}

// Démarre la session si nécessaire (1er accès d'une session différée).
// Attend que le conteneur existe : la page du candidat demande son sujet juste après.
const starting = new Map(); // deux onglets ouverts en même temps partagent le même démarrage
export function ensureStarted(token) {
  if (!starting.has(token)) starting.set(token, startPending(token).finally(() => starting.delete(token)));
  return starting.get(token);
}
async function startPending(token) {
  if (await sessionExists(token)) return true;
  const p = pending.get(token);
  if (!p) return false;
  await spawn(token, p.scenarioId, Date.now() + p.ttlMin * 60000, p.label, p.owner); // en cas d'échec, le lien reste valable
  pending.delete(token); savePending();
  return true;
}

export function isPending(token) { return pending.has(token); }
function purgeStalePending() { const now = Date.now(); let changed = false; for (const [t, p] of pending) if (now - p.createdAt > 30 * 24 * 3600 * 1000) { pending.delete(t); changed = true; } if (changed) savePending(); }

// Réinitialise une session : recrée un environnement neuf en gardant le MÊME lien
// et la MÊME échéance (ne prolonge pas la durée). Accessible au candidat via le jeton.
export async function resetSession(token) {
  let scenarioId, expires, label;
  try {
    const info = await docker.getContainer(cname(token)).inspect();
    scenarioId = info.Config.Labels["testatus.scenario"];
    expires = parseInt(info.Config.Labels["testatus.expires"] || "0", 10);
    label = info.Config.Labels["testatus.label"] || "";
    var owner = info.Config.Labels["testatus.owner"] || "";
  } catch { throw new Error("Session introuvable"); }
  if (!expires || Date.now() > expires) throw new Error("Session expirée");
  await killSession(token); // fusionne le segment en cours dans le cumul <token>.cast
  // Attendre que le nom se libère.
  for (let i = 0; i < 20; i++) { try { await docker.getContainer(cname(token)).inspect(); await new Promise((r) => setTimeout(r, 300)); } catch { break; } }
  await spawn(token, scenarioId, expires, label, owner); // repart sur un segment neuf
  return { ok: true, expires };
}

// Liste les sessions actives (conteneurs) + les sessions en attente (différées).
export async function listSessions() {
  const list = await docker.listContainers({ all: true, size: true, filters: { label: [`${LABEL}=1`] } });
  const active = list.map((c) => ({
    token: c.Labels["testatus.token"],
    scenarioId: c.Labels["testatus.scenario"],
    label: c.Labels["testatus.label"] || "",
    owner: c.Labels["testatus.owner"] || "",
    expires: parseInt(c.Labels["testatus.expires"] || "0", 10),
    state: c.State,
    status: c.Status,
    sizeRw: c.SizeRw || 0,
    createdAt: c.Created * 1000,
  }));
  const waiting = [...pending.entries()].map(([token, p]) => ({
    token, scenarioId: p.scenarioId, label: p.label, owner: p.owner || "", expires: 0,
    state: "en attente", status: "démarre au 1er accès", sizeRw: 0, createdAt: p.createdAt, pending: true,
  }));
  return [...active, ...waiting];
}

// Copie l'enregistrement hors du conteneur arrêté et l'ajoute à <token>.cast.
async function finalizeRecording(token, container) {
  try {
    const text = await readSingleFile(await container.getArchive({ path: SEGMENT }));
    await appendRecording(recPath(`${token}.cast`), text);
  } catch (e) { console.error(`[testatus] enregistrement non récupéré : ${e.message}`); }
}

const closing = new Map(); // le nettoyage périodique et un clic peuvent viser la même session
export function killSession(token) {
  if (!closing.has(token)) closing.set(token, closeSession(token).finally(() => closing.delete(token)));
  return closing.get(token);
}
async function closeSession(token) {
  pending.delete(token); // annule aussi une session différée non démarrée
  const c = docker.getContainer(cname(token));
  try { await c.inspect(); } catch { return false; }
  try { await c.stop({ t: 5 }); } catch {} // SIGTERM : asciinema écrit la fin du segment
  await finalizeRecording(token, c);
  try { await c.remove({ force: true }); return true; }
  catch { return false; }
}

// Renvoie l'hôte réseau interne à joindre pour proxifier le terminal.
export function sessionHost(token) { return cname(token); }

export async function sessionExists(token) {
  try { const info = await docker.getContainer(cname(token)).inspect(); return info?.State?.Running; }
  catch { return false; }
}

// Détruit toutes les sessions (bouton panique examinateur).
export async function purgeAll() {
  const s = await listSessions();
  for (const x of s) await killSession(x.token);
  return { removed: s.length };
}

// Usage disque Docker (images/conteneurs/volumes) — pour le tableau de bord.
export async function systemUsage() {
  try {
    const df = await docker.df();
    const sum = (arr, k) => (arr || []).reduce((a, x) => a + (x[k] || 0), 0);
    const sessions = await listSessions();
    return {
      sessions: sessions.filter((x) => x.state === "running").length,
      sessionsDiskBytes: sessions.reduce((a, x) => a + (x.sizeRw || 0), 0),
      imagesBytes: sum(df.Images, "Size"),
      containersBytes: sum(df.Containers, "SizeRw"),
      volumesBytes: sum(df.Volumes?.map?.((v) => ({ Size: v.UsageData?.Size || 0 })) || [], "Size"),
    };
  } catch (e) { return { error: String(e.message) }; }
}

// Boucle de nettoyage : détruit les conteneurs expirés, hors-quota disque, ou morts.
export function startReaper() {
  const tick = async () => {
    try {
      purgeStalePending();
      const sessions = await listSessions();
      const now = Date.now();
      const quota = env.LAB_DISK_MB * 1024 * 1024;
      for (const s of sessions) {
        if (s.expires && now > s.expires) { await killSession(s.token); console.log(`[testatus] session expirée détruite : ${s.token}`); continue; }
        if (s.sizeRw > quota) { await killSession(s.token); console.log(`[testatus] session hors quota disque (${(s.sizeRw / 1e6).toFixed(0)} Mo) détruite : ${s.token}`); continue; }
        if (s.state === "exited" || s.state === "dead") { await killSession(s.token); console.log(`[testatus] conteneur mort nettoyé : ${s.token}`); }
      }
    } catch (e) { console.error("[testatus] reaper", e.message); }
  };
  setInterval(tick, 60000);
  setTimeout(tick, 15000);
}

// Au démarrage : purge des conteneurs de session orphelins (déjà expirés).
export async function cleanupOnBoot() {
  try {
    const sessions = await listSessions();
    const now = Date.now();
    for (const s of sessions) if (!s.expires || now > s.expires || s.state !== "running") { await killSession(s.token); }
    console.log("[testatus] nettoyage au démarrage effectué");
  } catch (e) { console.error("[testatus] cleanup boot", e.message); }
}

// Exécute la condition de réussite du scénario dans le conteneur (exit 0 = réussi).
export async function runCheck(token) {
  let scenarioId;
  try { scenarioId = (await docker.getContainer(cname(token)).inspect()).Config.Labels["testatus.scenario"]; }
  catch { return { supported: false, reason: "session absente" }; }
  const sc = getScenario(scenarioId);
  if (!sc || !sc.check) return { supported: false };
  try {
    const exec = await docker.getContainer(cname(token)).exec({ Cmd: ["timeout", "8", "bash", "-lc", sc.check], AttachStdout: true, AttachStderr: true });
    const stream = await exec.start({});
    await new Promise((res) => { stream.on("end", res); stream.on("close", res); stream.on("error", res); stream.resume(); });
    const info = await exec.inspect();
    return { supported: true, success: info.ExitCode === 0 };
  } catch (e) { return { supported: true, success: false, error: String(e.message) }; }
}
