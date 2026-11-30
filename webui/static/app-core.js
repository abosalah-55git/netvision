/* NetVision Console — core shell, router, helpers */
const S = {
  page: "overview", user: null, timer: null,
  horizon: 30, points: 60,
  reportTab: "availability", reportSamples: 60,
  alertState: "open", alertSev: "any",
  devSearch: "", devType: "All", devState: "Any state",
  anomSel: 0, anomFilter: "all", rcaSel: 0, topoSel: null,
};

const NAV = [
  ["overview", "Overview Dashboard", "grid"],
  ["monitoring", "Live Monitoring", "pulse"],
  ["topology", "Network Topology", "share"],
  ["devices", "Devices", "server"],
  ["predictive", "Predictive Analytics", "trend"],
  ["anomalies", "Anomaly Detection", "target"],
  ["rca", "Root Cause Analysis", "branch"],
  ["alerts", "Alerts & Incidents", "bell"],
  ["reports", "Reports", "doc"],
  ["settings", "System Settings", "gear"],
];
const TITLES = {
  overview: "Overview Dashboard", monitoring: "Live Monitoring",
  topology: "Network Topology", devices: "Devices",
  predictive: "Predictive Analytics", anomalies: "Anomaly Detection",
  rca: "Root Cause Analysis", alerts: "Alerts & Incidents",
  reports: "Reports", settings: "System Settings",
};

const ICONS = {
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8 7.5l3 8M16 7.5l-3 8M8.5 6h7"/></svg>',
  server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/><circle cx="7.5" cy="16.5" r="1" fill="currentColor"/></svg>',
  trend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 17l5-6 4 3 6-8 3 4"/><path d="M17 6h4v4"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  branch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="6" cy="5" r="2.3"/><circle cx="6" cy="19" r="2.3"/><circle cx="18" cy="12" r="2.3"/><path d="M6 7.3v9.4M8 6l7.7 4.8M8 18l7.7-4.8"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 9a6 6 0 10-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 004 0"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 12h7M9 16h7"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2.2 2.2M17.3 17.3l2.2 2.2M19.5 4.5l-2.2 2.2M6.7 17.3l-2.2 2.2"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 9a15 15 0 0120 0M5.5 12.5a10 10 0 0113 0M9 16a5 5 0 016 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z"/></svg>',
};
function ic(name) { return ICONS[name] || ICONS.grid; }

function fmtMbps(m) {
  if (m >= 1000) return (m / 1000).toFixed(2) + " Gbps";
  return Math.round(m) + " Mbps";
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

async function api(path) {
  const r = await fetch(path);
  if (r.status === 401) { location = "/login"; throw new Error("auth"); }
  return r.json();
}

const MODES = {
  live:    { cls: "live", pill: "LIVE", data: "LIVE DATA", stream: "LIVE STREAM", word: "live",
             samples: "Live samples", src: "LIVE COLLECTOR", name: "Live collector" },
  dataset: { cls: "demo", pill: "REAL DATASET", data: "REAL DATASET", stream: "REAL DATASET REPLAY", word: "recorded",
             samples: "Replayed real samples", src: "REAL DATASET (NAB, AWS CloudWatch)", name: "Real recorded dataset" },
  demo:    { cls: "demo", pill: "DEMO MODE", data: "DEMO DATA", stream: "DEMO STREAM", word: "demo",
             samples: "Simulated samples", src: "DEMO SIMULATION", name: "Demo simulation" },
};
function MODEI(m) { return MODES[m] || MODES.demo; }
function modePill(mode) {
  const m = MODEI(mode);
  return `<span class="demo-pill ${mode === "live" ? "live" : ""}"><span class="dot"></span>${m.pill}</span>`;
}

/* ---------- shell ---------- */
function buildShell() {
  document.getElementById("nav").innerHTML = NAV.map(([id, label, icn]) =>
    `<div class="nav-item" data-nav="${id}">${ic(icn)}<span>${label}</span>` +
    (id === "alerts" ? '<span class="badge" id="alert-badge" style="display:none"></span>' : "") +
    "</div>").join("");
  document.querySelectorAll("[data-nav]").forEach(el =>
    el.addEventListener("click", () => { location.hash = el.dataset.nav; }));
  document.getElementById("user-chip").addEventListener("click", async () => {
    if (confirm("Log out of NetVision?")) {
      await fetch("/api/logout", { method: "POST" });
      location = "/login";
    }
  });
}

function setActiveNav() {
  document.querySelectorAll("[data-nav]").forEach(el =>
    el.classList.toggle("active", el.dataset.nav === S.page));
  document.getElementById("page-title").innerHTML =
    `${ic({ overview: "grid", monitoring: "pulse", topology: "share", devices: "server", predictive: "trend", anomalies: "target", rca: "branch", alerts: "bell", reports: "doc", settings: "gear" }[S.page])} <span style="vertical-align:3px">${TITLES[S.page]}</span> <span class="crumb">/ netvision</span>`;
}

async function refreshBadges() {
  try {
    const a = await api("/api/alerts");
    const b = document.getElementById("alert-badge");
    const bellN = document.getElementById("bell-count");
    if (a.unresolved > 0) { b.style.display = ""; b.textContent = a.unresolved; }
    else b.style.display = "none";
    if (bellN) bellN.textContent = a.critical || a.unresolved || "";
    document.getElementById("topbar-mode").innerHTML = modePill(a.mode);
    const ds = document.getElementById("ds-mode");
    if (ds) ds.innerHTML = modePill(a.mode);
  } catch (e) { /* auth redirect handled in api() */ }
}

const PAGES = {};   // filled by pages-*.js

function route() {
  const h = (location.hash || "#overview").replace("#", "");
  S.page = PAGES[h] ? h : "overview";
  setActiveNav();
  if (S.timer) { clearInterval(S.timer); S.timer = null; }
  const p = PAGES[S.page];
  p.render();
  S.timer = setInterval(() => { p.refresh && p.refresh(); refreshBadges(); }, 4000);
}

async function boot() {
  try {
    S.user = await api("/api/me");
  } catch (e) { return; }  // api() redirects to /login
  buildShell();
  document.getElementById("u-name").textContent = S.user.username;
  document.getElementById("u-mail").textContent = S.user.username + "@netvision.local";
  document.getElementById("u-role").textContent = S.user.role;
  document.getElementById("u-avatar").textContent = S.user.username[0].toUpperCase();
  document.getElementById("bell-btn").addEventListener("click", () => { location.hash = "alerts"; });
  window.addEventListener("hashchange", route);
  route();
}
boot();
