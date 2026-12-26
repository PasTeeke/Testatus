// Réglages persistés (SMTP) dans le volume data.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { env } from "./env.js";
const FILE = join(env.DATA_DIR, "settings.json");
const DEFAULTS = { smtp: { host: "", port: 465, user: "", pass: "", from: "" } };
let cfg = { ...DEFAULTS };
try { if (existsSync(FILE)) cfg = { ...DEFAULTS, ...JSON.parse(readFileSync(FILE, "utf8")) }; } catch {}
export function getSettings() { return cfg; }
export function getSmtp() { return cfg.smtp; }
export function saveSmtp(patch) {
  const p = { ...patch };
  if (p.pass === "" || p.pass == null) delete p.pass; // vide -> conserver l'ancien
  cfg.smtp = { ...cfg.smtp, ...p };
  try { mkdirSync(env.DATA_DIR, { recursive: true }); writeFileSync(FILE, JSON.stringify(cfg, null, 2)); } catch (e) { console.error("[testatus] save settings", e.message); }
  return cfg.smtp;
}
export function smtpConfigured() { return !!(cfg.smtp.host && cfg.smtp.user); }
export function publicSmtp() { return { ...cfg.smtp, pass: undefined, passSet: !!cfg.smtp.pass }; }
