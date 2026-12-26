// Ordres Docker permis à Testatus : gérer les conteneurs des épreuves, et eux seuls.
import { pathToFileURL } from "node:url";
import { dockerFilter, only, Refused } from "./docker-filter.js";

const NAME = "testatus_[0-9a-f]{32}";
const CAPS = ["NET_ADMIN", "SYS_ADMIN"];

export function testatusRules({ network = "testatus_lab", systemd = false } = {}) {
  const caps = CAPS.filter((c) => systemd || c !== "SYS_ADMIN");
  const session = `/containers/${NAME}`;
  const checkSpec = (spec, url) => {
    only(spec, ["name", "Image", "Env", "Labels", "HostConfig"], "conteneur");
    if (!new RegExp(`^${NAME}$`).test(url.searchParams.get("name") || "")) throw new Refused("conteneur : nom interdit");
    if (!/^testatus-[a-z0-9-]+:latest$/.test(spec.Image)) throw new Refused(`conteneur : image « ${spec.Image} » interdite`);
    const h = only(spec.HostConfig, ["NetworkMode", "Memory", "NanoCpus", "PidsLimit", "AutoRemove", "Tmpfs", "CapAdd", "CapDrop", "CgroupnsMode", "Init"], "réglages");
    if (h.NetworkMode !== network) throw new Refused("réglages : réseau interdit");
    if (h.CgroupnsMode !== undefined && h.CgroupnsMode !== "private") throw new Refused("réglages : cgroup interdit");
    for (const k of ["Memory", "NanoCpus", "PidsLimit"]) if (!(h[k] > 0)) throw new Refused(`réglages : limite ${k} absente`);
    for (const c of [].concat(h.CapAdd ?? [])) if (!caps.includes(c)) throw new Refused(`réglages : droit « ${c} » interdit`);
    return spec;
  };
  return [
    { method: "GET", path: /^\/networks$/ },
    { method: "POST", path: /^\/networks\/create$/, body: (b) => { if (b.Name !== network) throw new Refused("réseau : nom interdit"); return { Name: network, Driver: "bridge", Internal: true }; } },
    { method: "GET", path: /^\/containers\/json$/ },
    { method: "GET", path: /^\/system\/df$/ },
    { method: "POST", path: /^\/containers\/create$/, body: checkSpec },
    { method: "GET", path: new RegExp(`^${session}/(json|archive)$`) },
    { method: "POST", path: new RegExp(`^(${session}|/containers/[0-9a-f]{64})/start$`) }, // au démarrage, l'identifiant vient de /create
    { method: "POST", path: new RegExp(`^${session}/stop$`) },
    { method: "DELETE", path: new RegExp(`^${session}$`) },
    { method: "POST", path: new RegExp(`^${session}/exec$`), body: (b) => only(b, ["Cmd", "AttachStdout", "AttachStderr"], "commande") },
    { method: "POST", path: /^\/exec\/[0-9a-f]{64}\/start$/, body: () => ({ Detach: false, Tty: false }) },
    { method: "GET", path: /^\/exec\/[0-9a-f]{64}\/json$/ },
  ];
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  dockerFilter(testatusRules({ network: process.env.LAB_NETWORK, systemd: /^(1|true|yes|on)$/i.test(process.env.LAB_ALLOW_SYSTEMD || "") })).listen(2375, () => console.log("Filtre Docker prêt"));
