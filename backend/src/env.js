// Configuration de Testatus (orchestrateur d'épreuves techniques).
import { assertAdminPassword, assertJwtSecret } from "./check-secrets.js";
const bool = (v, d = false) => (v == null ? d : /^(1|true|yes|on)$/i.test(String(v)));
export const env = {
  PORT: parseInt(process.env.PORT || "5000", 10),
  ORG_NAME: process.env.ORG_NAME || "Testatus",
  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === "development" ? "dev-secret" : ""),
  TRUST_PROXY: bool(process.env.TRUST_PROXY, false),
  ADMIN_EMAIL: (process.env.SEED_ADMIN_EMAIL || "admin@testatus.local").toLowerCase(),
  ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || (process.env.NODE_ENV === "development" ? "admin123" : ""),
  // URL publique (pour fabriquer les liens de session partagés aux candidats).
  PUBLIC_URL: (process.env.PUBLIC_URL || "").replace(/\/$/, ""),
  // Réseau Docker isolé où tournent les conteneurs candidats (sans Internet).
  LAB_NETWORK: process.env.LAB_NETWORK || "testatus_lab",
  DOCKER_SOCKET: process.env.DOCKER_SOCKET || "/var/run/docker.sock",
  // Garde-fous par conteneur candidat.
  SESSION_TTL_MIN: Math.min(60, parseInt(process.env.SESSION_TTL_MIN || "60", 10)),
  LAB_MEMORY_MB: parseInt(process.env.LAB_MEMORY_MB || "512", 10),
  LAB_CPUS: parseFloat(process.env.LAB_CPUS || "1"),
  LAB_PIDS: parseInt(process.env.LAB_PIDS || "200", 10),
  // Quota disque : détruit le conteneur si sa couche d'écriture dépasse (Mo).
  LAB_DISK_MB: parseInt(process.env.LAB_DISK_MB || "2048", 10),
  // Taille du /tmp en tmpfs (Mo).
  LAB_TMP_MB: parseInt(process.env.LAB_TMP_MB || "256", 10),
  // Les scénarios systemd exigent CAP_SYS_ADMIN : un candidat peut alors tenter de sortir du conteneur.
  LAB_ALLOW_SYSTEMD: bool(process.env.LAB_ALLOW_SYSTEMD, false),
  // Enregistrements de session (asciinema), côté orchestrateur seulement.
  REC_DIR: process.env.REC_DIR || "/rec",
  DATA_DIR: process.env.DATA_DIR || "/data",
  USER_MAX_LINKS: parseInt(process.env.USER_MAX_LINKS || "3", 10),
};

assertJwtSecret(env.JWT_SECRET);
assertAdminPassword(env.ADMIN_PASSWORD);
