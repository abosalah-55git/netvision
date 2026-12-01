import React, { useEffect } from "react";

/* UI state that survives page switches (same fields as the legacy app) */
export const S = {
  horizon: 30, points: 60,
  reportTab: "availability", reportSamples: 60,
  alertState: "open", alertSev: "any",
  devSearch: "", devType: "All", devState: "Any state",
  anomSel: 0, anomFilter: "all", rcaSel: 0, topoSel: null,
};

export const NAV = [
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

export const TITLES = {
  overview: "Overview Dashboard", monitoring: "Live Monitoring",
  topology: "Network Topology", devices: "Devices",
  predictive: "Predictive Analytics", anomalies: "Anomaly Detection",
  rca: "Root Cause Analysis", alerts: "Alerts & Incidents",
  reports: "Reports", settings: "System Settings",
};

export const NAV_ICON = {
  overview: "grid", monitoring: "pulse", topology: "share", devices: "server",
  predictive: "trend", anomalies: "target", rca: "branch", alerts: "bell",
  reports: "doc", settings: "gear",
};

export function fmtMbps(m) {
  if (m == null) return "N/A";
  if (m >= 1000) return (m / 1000).toFixed(2) + " Gbps";
  return Math.round(m) + " Mbps";
}

/* Real 0 stays "0"; only null/undefined becomes N/A */
export const na = (v, suffix = "") => v == null ? "N/A" : v + suffix;

export const mbpsTick = v =>
  v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "G" : Math.round(v) + "M";

export const MODES = {
  live:    { cls: "live", pill: "LIVE", data: "LIVE DATA", stream: "LIVE STREAM", word: "live",
             samples: "Live samples", src: "LIVE COLLECTOR", name: "Live collector" },
  dataset: { cls: "demo", pill: "REAL DATASET", data: "REAL DATASET", stream: "REAL DATASET REPLAY", word: "recorded",
             samples: "Replayed real samples", src: "REAL DATASET (NAB, AWS CloudWatch)", name: "Real recorded dataset" },
  demo:    { cls: "demo", pill: "DEMO MODE", data: "DEMO DATA", stream: "DEMO STREAM", word: "demo",
             samples: "Simulated samples", src: "DEMO SIMULATION", name: "Demo simulation" },
};
export const MODEI = m => MODES[m] || MODES.demo;

export function ModePill({ mode }) {
  return (
    <span className={"demo-pill" + (mode === "live" ? " live" : "")}>
      <span className="dot"></span>{MODEI(mode).pill}
    </span>
  );
}

/* fetch immediately, then every 4s; cleaned up when the page unmounts */
export function usePoller(fn, deps = []) {
  useEffect(() => {
    let alive = true;
    const run = async () => { try { await fn(alive); } catch (e) { /* auth redirect handled in api() */ } };
    run();
    const t = setInterval(run, 4000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export const STATE_COLOR = { healthy: "#34d399", warning: "#fbbf24", critical: "#f87171", offline: "#5b6b85" };
