import React, { useEffect, useState } from "react";
import { api } from "./api";
import { Icon } from "./icons";
import { ModePill, NAV, TITLES, NAV_ICON } from "./util";
import Overview from "./pages/Overview";
import Monitoring from "./pages/Monitoring";
import Topology from "./pages/Topology";
import Devices from "./pages/Devices";
import Predictive from "./pages/Predictive";
import Anomalies from "./pages/Anomalies";
import Rca from "./pages/Rca";
import Alerts from "./pages/Alerts";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

const PAGES = {
  overview: Overview, monitoring: Monitoring, topology: Topology,
  devices: Devices, predictive: Predictive, anomalies: Anomalies,
  rca: Rca, alerts: Alerts, reports: Reports, settings: Settings,
};

function hashRoute() {
  const h = (window.location.hash || "#overview").replace("#", "");
  return PAGES[h] ? h : "overview";
}

export default function App() {
  const [user, setUser] = useState(null);
  const [route, setRoute] = useState(hashRoute());
  const [badges, setBadges] = useState({ unresolved: 0, critical: 0, mode: "demo" });
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    api("/api/me").then(setUser).catch(() => {});
    const onHash = () => setRoute(hashRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      try {
        const a = await api("/api/alerts");
        if (!stop) setBadges({ unresolved: a.unresolved, critical: a.critical, mode: a.mode });
      } catch (e) { /* auth redirect handled in api() */ }
    };
    poll();
    const t = setInterval(poll, 4000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  useEffect(() => { setNavOpen(false); }, [route]);

  if (!user) return null;

  const Page = PAGES[route];
  const logout = async () => {
    if (!window.confirm("Sign out of NetVision?")) return;
    try {
      const r = await fetch("/api/logout", { method: "POST" });
      if (!r.ok) throw new Error("sign-out failed");
      window.location = "/login";
    } catch (e) {
      window.alert("Sign-out failed. Check the connection and try again.");
    }
  };

  return (
    <>
      <div className={"nav-backdrop" + (navOpen ? " show" : "")} onClick={() => setNavOpen(false)}></div>
      <aside className={"sidebar" + (navOpen ? " open" : "")}>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 34 34">
            <rect x="1.5" y="1.5" width="31" height="31" rx="9" fill="#0d2233" stroke="#2dd4ee" strokeWidth="1.6"/>
            <path d="M9 22V12l8 7 8-10v13" fill="none" stroke="#2dd4ee" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <div>
            <div className="brand-name">NetVision</div>
            <div className="brand-sub">NETWORK INTELLIGENCE</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map(([id, label, icn]) => (
            <div key={id} className={"nav-item" + (route === id ? " active" : "")}
                 onClick={() => { window.location.hash = id; }}>
              <Icon name={icn}/><span>{label}</span>
              {id === "alerts" && badges.unresolved > 0 &&
                <span className="badge">{badges.unresolved}</span>}
            </div>
          ))}
        </nav>
        <div className="datasource">
          <div className="ds-head"><span>DATA SOURCE</span><ModePill mode={badges.mode}/></div>
          The console prefers live collector samples. With none, it replays real recorded data
          (REAL DATASET: NAB / AWS CloudWatch CPU and network-in). Memory, latency, packet loss and TX
          are not in that dataset and show N/A.
        </div>
        <div className="user-chip" title="Sign out" onClick={logout}>
          <div className="avatar">{user.username[0].toUpperCase()}</div>
          <div>
            <div className="u-name">{user.username}</div>
            <div className="u-mail">{user.username}@netvision.local</div>
          </div>
          <span className="u-role">{user.role}</span>
        </div>
      </aside>
      <div className="main">
        <div className="topbar no-print">
          <button className="icon-btn menu-btn" title="Menu" aria-label="Open navigation"
                  onClick={() => setNavOpen(v => !v)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16"/>
            </svg>
          </button>
          <div className="page-title">
            <Icon name={NAV_ICON[route]}/>{" "}
            <span style={{ verticalAlign: "3px" }}>{TITLES[route]}</span>{" "}
            <span className="crumb">/ netvision</span>
          </div>
          <div className="spacer"></div>
          <ModePill mode={badges.mode}/>
          <button className="icon-btn" title="Alerts"
                  onClick={() => { window.location.hash = "alerts"; }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M18 9a6 6 0 10-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9z"/><path d="M10 20a2.2 2.2 0 004 0"/>
            </svg>
            <span className="n">{badges.critical || badges.unresolved || ""}</span>
          </button>
          <button className="signout-btn" title="Sign out" aria-label="Sign out"
                  onClick={logout}>
            <Icon name="logout"/><span>Sign out</span>
          </button>
        </div>
        <div className="page"><Page key={route} user={user}/></div>
      </div>
    </>
  );
}
