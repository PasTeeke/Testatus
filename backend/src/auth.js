import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { env } from "./env.js";
import { getUser, verifyUser, lockedUntil, recordFail, recordSuccess } from "./users.js";

// Admin « maître » via variables d'environnement.
const ADMIN_HASH = bcrypt.hashSync(env.ADMIN_PASSWORD, 10);

// Renvoie { token, role } sur succès, { locked, until } si verrouillé, ou null.
export async function login(email, password) {
  const e = String(email || "").toLowerCase();
  const until = lockedUntil(e);
  if (until) return { locked: true, until };

  if (e === env.ADMIN_EMAIL) {
    if (!(await bcrypt.compare(String(password || ""), ADMIN_HASH))) { recordFail(e); return null; }
    recordSuccess(e); return { token: sign(e, "admin"), role: "admin" };
  }
  const u = await verifyUser(e, password);
  if (!u) { recordFail(e); return null; }
  recordSuccess(e);
  return { token: sign(u.email, u.role), role: u.role };
}

function sign(sub, role) { return jwt.sign({ sub, role }, env.JWT_SECRET, { expiresIn: "12h" }); }
function decode(req) { const h = req.headers.authorization || ""; const t = h.startsWith("Bearer ") ? h.slice(7) : null; if (!t) return null; try { const p = jwt.verify(t, env.JWT_SECRET); return stillValid(p) ? p : null; } catch { return null; } }
// Un compte supprimé ou réinitialisé perd l'accès sans attendre la fin du jeton.
const stillValid = (p) => p.role === "admin" ? p.sub === env.ADMIN_EMAIL : getUser(p.sub)?.status === "active";

export function requireAuth(req, res, next) {
  const p = decode(req); if (!p) return res.status(401).json({ error: "Non authentifié" });
  req.user = { email: p.sub, role: p.role }; next();
}
export function requireAdmin(req, res, next) {
  const p = decode(req); if (!p) return res.status(401).json({ error: "Non authentifié" });
  if (p.role !== "admin") return res.status(403).json({ error: "Réservé à l'administrateur" });
  req.user = { email: p.sub, role: p.role }; next();
}
