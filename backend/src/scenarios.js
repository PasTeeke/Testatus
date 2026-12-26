// Registre des scénarios (épreuves). Lu depuis lab/scenarios.json au démarrage.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { env } from "./env.js";

const here = dirname(fileURLToPath(import.meta.url));
const CATALOG_PATH = join(here, "..", "..", "lab", "scenarios.json");

let SCENARIOS = [];
try { SCENARIOS = JSON.parse(readFileSync(CATALOG_PATH, "utf8")); }
catch (e) { console.error("[testatus] scenarios.json illisible :", e.message); SCENARIOS = []; }
if (!env.LAB_ALLOW_SYSTEMD) SCENARIOS = SCENARIOS.filter((s) => !s.systemd);

export function listScenarios() { return SCENARIOS.map(({ id, name, category, difficulty, brief }) => ({ id, name, category, difficulty, brief })); }
export function getScenario(id) { return SCENARIOS.find((s) => s.id === id) || null; }
