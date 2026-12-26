// Fusion d'enregistrements asciinema (.cast v2) « bout à bout ».
// Un .cast = 1re ligne = en-tête JSON {version,width,height,...}, puis des
// événements [temps, "o"|"i", "données"]. On concatène en décalant les
// timestamps du 2e segment, avec un marqueur et une pause fixe entre les deux.
import { readFile, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { env } from "./env.js";

const MAX_BYTES = 50 * 1024 * 1024;

// Lit l'unique fichier d'une archive tar renvoyée par Docker. Le contenu vient du candidat :
// un lien symbolique, un dossier ou un fichier trop gros est refusé.
export async function readSingleFile(stream) {
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    total += chunk.length;
    if (total > MAX_BYTES) { stream.destroy(); throw new Error("fichier trop volumineux"); }
    chunks.push(chunk);
  }
  const tar = Buffer.concat(chunks);
  const type = String.fromCharCode(tar[156]);
  const size = parseInt(tar.toString("latin1", 124, 136), 8);
  if (type !== "0" || !(size >= 0) || 512 + size > tar.length) throw new Error("ce n'est pas un fichier ordinaire");
  return tar.toString("utf8", 512, 512 + size);
}

const GAP_SECONDS = 2;             // pause fixe entre segments
const MARKER = "\r\n\x1b[33m— environnement réinitialisé —\x1b[0m\r\n";

function parseCast(text) {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  if (!lines.length) return null;
  let header;
  try { header = JSON.parse(lines[0]); } catch { return null; }
  if (header?.version !== 2) return null;
  const events = [];
  for (let i = 1; i < lines.length; i++) {
    try { const e = JSON.parse(lines[i]); if (Array.isArray(e) && typeof e[0] === "number" && typeof e[2] === "string") events.push(e); } catch {}
  }
  return { header, events };
}
function lastTime(events) { return events.length ? events[events.length - 1][0] : 0; }

// Ajoute un segment à la fin du fichier cumulé, ou crée ce fichier avec le premier segment.
export async function appendRecording(baseFile, incomingText) {
  const inc = parseCast(incomingText);
  if (!inc) return;

  let baseExists = true;
  try { await access(baseFile); } catch { baseExists = false; }

  if (!baseExists) { await writeFile(baseFile, incomingText); return; }

  const baseText = await readFile(baseFile, "utf8");
  const base = parseCast(baseText);
  if (!base) { await writeFile(baseFile, incomingText); return; }

  const offset = lastTime(base.events) + GAP_SECONDS;
  const out = [JSON.stringify(base.header)];
  for (const e of base.events) out.push(JSON.stringify(e));
  // Marqueur visuel juste avant la reprise.
  out.push(JSON.stringify([offset - GAP_SECONDS + 0.05, "o", MARKER]));
  // Événements du segment suivant, décalés dans le temps.
  for (const e of inc.events) out.push(JSON.stringify([+(e[0] + offset).toFixed(6), e[1], e[2]]));
  await writeFile(baseFile, out.join("\n") + "\n");
}

export const recPath = (name) => join(env.REC_DIR, name);
