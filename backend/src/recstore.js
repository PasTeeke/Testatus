// Index des enregistrements : associe chaque session (token) à son propriétaire
// et sa date, pour filtrer par examinateur et purger après 2 semaines.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { readdir, stat, unlink } from "node:fs/promises";
import { env } from "./env.js";

const FILE = join(env.DATA_DIR, "recordings.json");
let idx = {};
try { if (existsSync(FILE)) idx = JSON.parse(readFileSync(FILE, "utf8")); } catch { idx = {}; }
function persist() { try { mkdirSync(env.DATA_DIR, { recursive: true }); writeFileSync(FILE, JSON.stringify(idx, null, 2)); } catch (e) { console.error("[testatus] save recstore", e.message); } }

export function setOwner(token, meta) { idx[token] = { owner: meta.owner || "", scenario: meta.scenario || "", label: meta.label || "", createdAt: meta.createdAt || Date.now(), report: idx[token]?.report || null }; persist(); }
// Compte-rendu du candidat (diagnostic + pistes), lié à la session.
export function setReport(token, report) { const base = String(token).split("__")[0]; idx[base] = { ...(idx[base] || {}), report }; persist(); }
// Le fichier peut être <token>.cast ou <token>__<ts>.cast (archives de reset).
export function ownerOf(fileId) { const base = String(fileId).split("__")[0]; return idx[base]?.owner ?? null; }
export function metaOf(fileId) { const base = String(fileId).split("__")[0]; return idx[base] || null; }

// Purge des enregistrements de plus de N jours (fichiers + index).
export async function pruneOld(days = 14) {
  const cutoff = Date.now() - days * 86400000;
  try {
    const files = (await readdir(env.REC_DIR)).filter((f) => f.endsWith(".cast"));
    for (const f of files) {
      try { const st = await stat(join(env.REC_DIR, f)); if (st.mtimeMs < cutoff) await unlink(join(env.REC_DIR, f)); } catch {}
    }
  } catch {}
  for (const [tok, m] of Object.entries(idx)) if ((m.createdAt || 0) < cutoff) delete idx[tok];
  persist();
}
