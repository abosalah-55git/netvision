import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { MODEI, S, usePoller } from "../util";
import LineChart from "../components/LineChart";

const CTX = [["cpu", "CPU", "%"], ["mem", "Memory", "%"], ["lat", "Latency", "ms"],
             ["loss", "Packet loss", "%"], ["rx", "Inbound", "Mbps"]];

export default function Anomalies() {
  const [d, setD] = useState(null);
  const [filter, setFilter] = useState(S.anomFilter);
  const [sel, setSel] = useState(S.anomSel);
  usePoller(async () => setD(await api("/api/anomalies")));
  if (!d) return <div className="empty">Loading…</div>;

  const list = d.signals.filter(s => filter === "all" || s.severity === filter);
  const cur = list[Math.min(sel, Math.max(list.length - 1, 0))];

  return (
    <>
      <div className="card">
        <h3><Icon name="target"/> Anomaly detection
          <span style={{ marginLeft: "auto" }} className="seg">
            <span className="kpi" style={{ border: 0, background: "transparent" }}><span className="k-label">SIGNALS</span>
              <div className="k-value cyan">{d.signals.length}</div></span>
            <span className="kpi" style={{ border: 0, background: "transparent" }}><span className="k-label">DEVICES AFFECTED</span>
              <div className="k-value">{d.devices_affected}</div></span>
            <span className="kpi" style={{ border: 0, background: "transparent" }}><span className="k-label">BASELINE WINDOW</span>
              <div className="k-value purple">{d.baseline_window} <span style={{ fontSize: "10px" }}>samples</span></div></span>
            {d.live_anomaly ? <span className="pill critical">ML SERVICE: ANOMALY NOW</span> : null}
          </span></h3>
        <div className="sub">Each metric is compared with its own rolling baseline (mean and standard
          deviation of the preceding window). Nothing is compared against a fixed global threshold
          unless it is labelled as a threshold rule.</div>
        <div className="toolbar mt">
          <div className="seg">
            {["all", "critical", "warning", "info"].map(f => (
              <button key={f} className={filter === f ? "on" : ""}
                      onClick={() => { S.anomFilter = f; setFilter(f); S.anomSel = 0; setSel(0); }}>
                {f[0].toUpperCase() + f.slice(1)}</button>
            ))}
          </div>
          <span className={"pill " + MODEI(d.mode).cls}>{MODEI(d.mode).data}</span>
        </div>
      </div>
      <div className="two-col mt" style={{ gridTemplateColumns: "1fr 1.4fr" }}>
        <div className="card">
          <h3><Icon name="pulse"/> {list.length} detected signals</h3>
          <div className="sub">Highest deviation first · select one to inspect</div>
          <div className="anom-list">
            {list.length ? list.map((s, i) => (
              <div className={"anom" + (i === sel ? " sel" : "")} key={i}
                   onClick={() => { S.anomSel = i; setSel(i); }}>
                <div className="row"><span className={"pill " + s.severity}>{s.severity.toUpperCase()}</span>
                  <span className="z">{s.z}σ</span></div>
                <div style={{ fontWeight: 600, fontSize: "12.5px", marginTop: "6px" }}>{s.metric} — {s.device_name}</div>
                <div className="vals"><span className={"state-dot " + (s.severity === "info" ? "healthy" : s.severity === "warning" ? "warning" : "critical")}></span>
                  {s.observed} {s.unit} vs {s.expected} {s.unit}</div>
              </div>
            )) : <div className="empty">No metric is outside its rolling baseline right now.</div>}
          </div>
        </div>
        <div>
          <div className="card">
            {!cur ? <div className="empty">Select a signal to inspect it.</div> : (
              <>
                <h3><span className={"pill " + cur.severity}>{cur.severity.toUpperCase()}</span>
                  <span className="pill quality">QUALITY</span>
                  <a href="#devices" style={{ marginLeft: "auto", fontSize: "11.5px" }}>Device ↗</a></h3>
                <div style={{ fontSize: "15px", fontWeight: 650, marginTop: "10px" }}>{cur.metric} anomaly on {cur.device_name}</div>
                <div className="sub">{cur.ip} · detected {cur.detected_at} · 1 sample = 1 min</div>
                <div className="grid mt" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
                  <div className="kpi"><div className="k-label">OBSERVED</div>
                    <div className="k-value" style={{ color: "var(--red)" }}>{cur.observed} {cur.unit}</div></div>
                  <div className="kpi"><div className="k-label">EXPECTED (BASELINE)</div>
                    <div className="k-value" style={{ color: "var(--green)" }}>{cur.expected} {cur.unit}</div></div>
                  <div className="kpi"><div className="k-label">DEVIATION</div>
                    <div className="k-value" style={{ color: "var(--amber)" }}>{cur.z}σ</div></div>
                </div>
                <div className="sub mt" style={{ fontSize: "10px", letterSpacing: ".08em" }}>METRIC HISTORY WITH THE FLAGGED SAMPLE</div>
                <LineChart series={[{ values: cur.history.slice(), color: "#f87171", fill: true }]}
                           opts={{ height: 170, yFmt: v => Math.round(v) }}/>
                <div className="why-box"><div className="wb-title">WHY IT WAS FLAGGED</div>{cur.why}</div>
              </>
            )}
          </div>
          <div className="card mt">
            <h3><Icon name="trend"/> Signal context</h3>
            <div className="sub">What else was happening on this device at the same moment</div>
            <div>
              {cur && CTX.map(([k, label, unit]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", padding: "7px 0", borderBottom: "1px solid var(--border-soft)" }}>
                  <span style={{ color: "var(--muted)" }}>{label}</span><b>{cur.context[k]} {unit}</b>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
