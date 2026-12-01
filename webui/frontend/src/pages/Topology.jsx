import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, na, STATE_COLOR, S, usePoller } from "../util";

const TOPO_POS = {
  "core-rtr-01": [210, 70], "dist-rtr-02": [390, 100], "edge-rtr-03": [570, 70],
  "fw-edge-01": [90, 160], "core-sw-01": [210, 210], "dist-sw-02": [430, 225],
  "access-sw-05": [640, 225], "srv-dc-01": [130, 350], "srv-web-01": [280, 360],
  "srv-db-01": [420, 360], "srv-backup-01": [540, 355], "ap-floor2-01": [680, 330],
};

export default function Topology() {
  const [d, setD] = useState(null);
  const [sel, setSel] = useState(S.topoSel);
  usePoller(async () => setD(await api("/api/topology")));
  if (!d) return <div className="empty">Loading…</div>;

  const byId = {};
  d.nodes.forEach(n => { byId[n.id] = n; });
  const pick = id => { S.topoSel = id; setSel(id); };
  const n = sel ? byId[sel] : null;
  const up = n && n.uplink ? byId[n.uplink] : null;

  return (
    <div className="two-col">
      <div className="card">
        <h3><Icon name="share"/> Interactive network topology
          <span className="pill quality" style={{ marginLeft: "auto" }}>{d.nodes.length} NODES · {d.links.length} LINKS</span></h3>
        <div className="sub">Animated links carry the live traffic direction · click any node to inspect it</div>
        <div className="topo-wrap mt">
          <svg viewBox="0 0 780 440">
            {d.links.map(l => {
              const A = TOPO_POS[l.a], B = TOPO_POS[l.b];
              if (!A || !B) return null;
              const down = byId[l.b] || byId[l.a];
              const col = STATE_COLOR[(down || {}).state || "healthy"];
              const wdt = 1 + Math.min(3.5, (l.util || 0) / 25);
              return <line key={l.a + "-" + l.b} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]}
                           stroke={col} strokeOpacity=".55" strokeWidth={wdt}
                           strokeDasharray="5 6" className="flow"/>;
            })}
            {d.nodes.map(nd => {
              const P = TOPO_POS[nd.id];
              if (!P) return null;
              const col = STATE_COLOR[nd.state];
              return (
                <g key={nd.id} style={{ cursor: "pointer" }} onClick={() => pick(nd.id)}>
                  <circle cx={P[0]} cy={P[1]} r="17" fill="#0c1425" stroke={col} strokeWidth="2"/>
                  <circle cx={P[0]} cy={P[1]} r="5" fill={col}/>
                  <text x={P[0]} y={P[1] + 32} textAnchor="middle" fontSize="9.5"
                        fill="#aebbd2" fontFamily="Inter,system-ui">{nd.name}</text>
                  <text x={P[0]} y={P[1] + 43} textAnchor="middle" fontSize="8"
                        fill="#5b6b85" fontFamily="Inter,system-ui">{nd.ip}</text>
                </g>
              );
            })}
          </svg>
        </div>
        <div style={{ display: "flex", gap: "18px", fontSize: "11px", color: "var(--muted)", marginTop: "10px" }}>
          <span><span className="state-dot healthy"></span>Healthy</span>
          <span><span className="state-dot warning"></span>Warning</span>
          <span><span className="state-dot critical"></span>Critical</span>
          <span><span className="state-dot offline"></span>Offline</span>
        </div>
        <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "10px" }}>
          ⟡ link thickness = utilization &nbsp; ⠿ dashed animation = active flow<br/>
          Flow intensity reflects the downstream device's current load
        </div>
      </div>
      <div>
        <div className="card">
          <h3><Icon name="server"/> Device inspector</h3>
          <div className="sub">Select a node on the map</div>
          <div className="mt">
            {!n ? (
              <div className="empty" style={{ padding: "34px 0" }}>
                <div style={{ fontSize: "26px", marginBottom: "10px" }}>⬡</div>
                <b>Nothing selected</b><br/><br/>
                <span style={{ fontSize: "12px" }}>Tap a router, switch, server or access point<br/>to see its live counters and relationships.</span>
              </div>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                  <span className={"state-dot " + n.state}></span><b>{n.name}</b>
                  <span className="pill neutral" style={{ marginLeft: "auto" }}>{n.type.toUpperCase()}</span>
                </div>
                <div className="sub">{n.location} · {n.ip}</div>
                <div className="grid mt g2">
                  <div className="kpi"><div className="k-label">CPU</div><div className="k-value">{na(n.cpu, "%")}</div></div>
                  <div className="kpi"><div className="k-label">MEMORY</div><div className="k-value">{na(n.mem, "%")}</div></div>
                  <div className="kpi"><div className="k-label">LATENCY / LOSS</div><div className="k-value">{(n.lat == null && n.loss == null) ? "N/A" : na(n.lat, " ms") + " / " + na(n.loss, "%")}</div></div>
                  <div className="kpi"><div className="k-label">RX / TX</div><div className="k-value cyan">{fmtMbps(n.rx)} / {fmtMbps(n.tx)}</div></div>
                </div>
                <div className="mt" style={{ fontSize: "12px", color: "var(--muted)" }}>
                  Uplink: <b style={{ color: "var(--text)" }}>{up ? up.name : "—"}</b>
                </div>
                <div className="dev-protos">{n.protocols.map(p => <span className="tag" key={p}>{p}</span>)}</div>
              </>
            )}
          </div>
        </div>
        <div className="card mt">
          <h3><Icon name="share"/> Node inventory</h3>
          <div className="sub">Colour reflects live status</div>
          <div className="node-inv mt">
            {d.nodes.map(nd => (
              <div className="inv-row" key={nd.id}><span className={"state-dot " + nd.state}></span>{nd.name}
                <span className="pct">{na(nd.util == null ? null : Math.round(nd.util), "%")}</span></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
