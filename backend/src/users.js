// Comptes examinateurs : activation par lien (aucun mot de passe transmis),
// politique de mot de passe stricte, verrouillage après échecs répétés.
import bcrypt from "bcryptjs";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { env } from "./env.js";

const FILE = join(env.DATA_DIR, "users.json");
let users = [];
try { if (existsSync(FILE)) users = JSON.parse(readFileSync(FILE, "utf8")); } catch { users = []; }
function persist() { try { mkdirSync(env.DATA_DIR, { recursive: true }); writeFileSync(FILE, JSON.stringify(users, null, 2)); } catch (e) { console.error("[testatus] save users", e.message); } }
const norm = (e) => String(e || "").trim().toLowerCase();

// ── Politique de mot de passe ────────────────────────────────────────────────
export function validatePassword(pw) {
  const s = String(pw || "");
  if (s.length < 12) throw new Error("Mot de passe : 12 caractères minimum");
  if (!/[A-Z]/.test(s)) throw new Error("Il faut au moins une majuscule");
  if (!/[a-z]/.test(s)) throw new Error("Il faut au moins une minuscule");
  if (!/[0-9]/.test(s)) throw new Error("Il faut au moins un chiffre");
  if (!/[^A-Za-z0-9]/.test(s)) throw new Error("Il faut au moins un caractère spécial");
  return true;
}

// ── Verrouillage anti-force brute (en mémoire) ───────────────────────────────
const MAX_FAILS = 5, LOCK_MS = 15 * 60000;
const attempts = new Map(); // email -> { fails, until }
export function lockedUntil(email) { const a = attempts.get(norm(email)); return a && a.until > Date.now() ? a.until : 0; }
export function recordFail(email) { const e = norm(email); const a = attempts.get(e) || { fails: 0, until: 0 }; a.fails++; if (a.fails >= MAX_FAILS) { a.until = Date.now() + LOCK_MS; a.fails = 0; } attempts.set(e, a); }
export function recordSuccess(email) { attempts.delete(norm(email)); }

// ── Comptes ──────────────────────────────────────────────────────────────────
export function listUsers() { return users.map((u) => ({ email: u.email, role: u.role, status: u.status, maxLinks: u.maxLinks, createdAt: u.createdAt })); }
export function getUser(email) { return users.find((u) => u.email === norm(email)) || null; }

function newActivation() {
  const token = randomBytes(24).toString("base64url");
  return { token, tokenHash: bcrypt.hashSync(token, 10), expires: Date.now() + 48 * 3600 * 1000 };
}

// Crée un examinateur en attente d'activation. Renvoie le lien d'activation.
export function createUser(email) {
  const e = norm(email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error("E-mail invalide");
  if (e === env.ADMIN_EMAIL) throw new Error("Cet e-mail est déjà l'admin");
  if (getUser(e)) throw new Error("Compte déjà existant");
  const a = newActivation();
  users.push({ email: e, hash: null, role: "examinateur", status: "pending", maxLinks: env.USER_MAX_LINKS, createdAt: Date.now(), activation: { tokenHash: a.tokenHash, expires: a.expires } });
  persist();
  return { email: e, token: a.token, link: `${env.PUBLIC_URL}/activer/${a.token}` };
}

// (Ré)émet un lien d'activation (reset sécurisé : le compte redevient à activer).
export function reissueActivation(email) {
  const u = getUser(email); if (!u) throw new Error("Compte introuvable");
  const a = newActivation();
  u.hash = null; u.status = "pending"; u.activation = { tokenHash: a.tokenHash, expires: a.expires };
  persist();
  return { email: u.email, token: a.token, link: `${env.PUBLIC_URL}/activer/${a.token}` };
}

export function deleteUser(email) { const e = norm(email); const n = users.length; users = users.filter((u) => u.email !== e); if (users.length !== n) persist(); return users.length !== n; }

// Active un compte via le lien : définit le mot de passe (politique appliquée).
export async function activate(plainToken, password) {
  validatePassword(password);
  const now = Date.now();
  for (const u of users) {
    if (!u.activation || u.activation.expires < now) continue;
    if (await bcrypt.compare(String(plainToken || ""), u.activation.tokenHash)) {
      u.hash = bcrypt.hashSync(password, 10); u.status = "active"; delete u.activation; persist();
      return u.email;
    }
  }
  throw new Error("Lien d'activation invalide ou expiré");
}

// Vérifie les identifiants (comptes actifs uniquement).
export async function verifyUser(email, password) {
  const u = getUser(email);
  if (!u || u.status !== "active" || !u.hash) return null;
  if (!(await bcrypt.compare(String(password || ""), u.hash))) return null;
  return u;
}

// Changement volontaire du mot de passe par l'utilisateur connecté.
export async function changePassword(email, current, newPassword) {
  const u = getUser(email); if (!u || !u.hash) throw new Error("Compte introuvable");
  if (!(await bcrypt.compare(String(current || ""), u.hash))) throw new Error("Mot de passe actuel incorrect");
  validatePassword(newPassword);
  u.hash = bcrypt.hashSync(newPassword, 10); persist();
  return true;
}
