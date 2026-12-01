import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, na, MODEI, S, usePoller } from "../util";
import { DonutLight } from "../components/Donut";

const RTABS = ["availability", "performance", "traffic", "anomalies", "incidents", "predictive"];

export default function Reports({ user }) {
  const [d, setD] = useState(null);
  const [tab, setTab] = useState(S.reportTab);
  const [samples, setSamples] = useState(S.reportSamples);
  usePoller(async () => setD(await api(`/api/reports?tab=${tab}&samples=${samples}`)), [tab, samples]);
  if (!d) return <div className="empty">Loading…</div>;

  const sd = d.status_dist || { healthy: 0, warning: 0, critical: 0, offline: 0 };
  const total = sd.healthy + sd.warning + sd.critical + sd.offline || 1;

  return (
    <>
      <div className="card no-print">
        <h3><Icon name="doc"/> Reports &amp; analytics</h3>
        <div className="sub">Built from the samples currently in the monitoring window. Export the sheet
          as a PDF file, print it, or download the underlying data as CSV.</div>
        <div className="toolbar mt">
          <button className="btn sm" onClick={() => window.print()}>⬇ Export PDF</button>
          <button className="btn ghost sm"
                  onClick={() => window.location.assign(`/api/reports.csv?tab=${tab}&samples=${samples}`)}>▦ Export CSV</button>
          <button className="btn ghost sm" onClick={() => window.print()}>⎙ Print</button>
          <span style={{ flex: 1 }}></span>
          <div className="seg">
            {RTABS.map(t => (
              <button key={t} className={tab === t ? "on" : ""}
                      onClick={() => { S.reportTab = t; setTab(t); }}>
                {t[0].toUpperCase() + t.slice(1)}</button>
            ))}
          </div>
        </div>
        <div className="toolbar mt">
          <div className="seg">
            {[20, 40, 60].map(n => (
              <button key={n} className={samples === n ? "on" : ""}
                      onClick={() => { S.reportSamples = n; setSamples(n); }}>{n} samples</button>
            ))}
          </div>
          <span style={{ flex: 1 }}></span>
          <span className="sub" style={{ fontSize: "11px" }}>window: {d.window} · {d.mode} data</span>
        </div>
      </div>
      <div className="paper mt">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: "15px" }}>▪ NetVision</div>
            <h2 style={{ marginTop: "8px" }}>{d.tab[0].toUpperCase() + d.tab.slice(1)} report</h2>
            <div className="p-meta">Generated {d.generated} · window {d.window}</div>
          </div>
          <div style={{ textAlign: "right", fontSize: "11px", color: "#8a6d1d" }}>
            <b>DATA SOURCE: {MODEI(d.mode).src}</b><br/>
            {d.samples} samples · 1 min interval<br/>Operator: {user.username}@netvision.local
          </div>
        </div>
        <div className="p-stats">
          <div className="p-stat"><div className="l">DEVICES</div><div className="v">{d.devices}</div></div>
          <div className="p-stat"><div className="l">ONLINE</div><div className="v">{d.online}</div></div>
          <div className="p-stat"><div className="l">AVAILABILITY</div><div className="v">{d.availability}%</div></div>
          <div className="p-stat"><div className="l">HEALTH SCORE</div><div className="v">{na(d.health)}</div></div>
          <div className="p-stat"><div className="l">OPEN ALERTS</div><div className="v">{d.open_alerts}</div></div>
          <div className="p-stat"><div className="l">ANOMALIES</div><div className="v">{d.anomalies}</div></div>
        </div>
        {d.tab === "availability" && (
          <>
            <b>Device status distribution</b>
            <div style={{ display: "flex", gap: "40px", alignItems: "center", marginTop: "10px" }}>
              <DonutLight style={{ width: "300px" }} parts={[
                { value: sd.healthy, color: "#2563eb" }, { value: sd.warning, color: "#16a34a" },
                { value: sd.critical, color: "#dc2626" }, { value: sd.offline, color: "#ea8600" }]}/>
              <div style={{ fontSize: "12.5px", lineHeight: "2.1" }}>
                <span style={{ color: "#2563eb" }}>■</span> Healthy · {Math.round(sd.healthy / total * 100)}%<br/>
                <span style={{ color: "#16a34a" }}>■</span> Warning · {Math.round(sd.warning / total * 100)}%<br/>
                <span style={{ color: "#dc2626" }}>■</span> Critical · {Math.round(sd.critical / total * 100)}%<br/>
                <span style={{ color: "#ea8600" }}>■</span> Offline · {Math.round(sd.offline / total * 100)}%
              </div>
            </div>
          </>
        )}
        {d.tab === "performance" && (
          <>
            <b>Average load per device over the window</b>
            <div className="tbl-scroll"><table>
              <thead><tr><th>DEVICE</th><th>CPU %</th><th>MEMORY %</th><th>LATENCY ms</th><th>LOSS %</th></tr></thead>
              <tbody>{d.rows.map(r => <tr key={r.name}><td>{r.name}</td><td>{na(r.cpu)}</td><td>{na(r.mem)}</td><td>{na(r.lat)}</td><td>{na(r.loss)}</td></tr>)}</tbody>
            </table></div>
          </>
        )}
        {d.tab === "traffic" && (
          <>
            <b>Average and peak throughput per device</b>
            <div className="tbl-scroll"><table>
              <thead><tr><th>DEVICE</th><th>RX AVG Mbps</th><th>TX AVG Mbps</th><th>RX PEAK Mbps</th><th>UTIL AVG %</th></tr></thead>
              <tbody>{d.rows.map(r => <tr key={r.name}><td>{r.name}</td><td>{na(r.rx)}</td><td>{na(r.tx)}</td><td>{na(r.peak)}</td><td>{na(r.util)}</td></tr>)}</tbody>
            </table></div>
          </>
        )}
        {d.tab === "anomalies" && (
          <>
            <b>Z-score signals against each device's rolling baseline</b>
            <div className="tbl-scroll"><table>
              <thead><tr><th>DEVICE</th><th>METRIC</th><th>OBSERVED</th><th>BASELINE</th><th>DEVIATION</th><th>SEVERITY</th></tr></thead>
              <tbody>
                {d.signals.length ? d.signals.map((s, i) => (
                  <tr key={i}><td>{s.device_name}</td><td>{s.metric}</td><td>{s.observed} {s.unit}</td>
                    <td>{s.expected} {s.unit}</td><td>{s.z}σ</td><td>{s.severity}</td></tr>
                )) : <tr><td colSpan="6">No signals in the window.</td></tr>}
              </tbody>
            </table></div>
          </>
        )}
        {d.tab === "incidents" && (
          <>
            <b>Correlated incidents (rules R1–R4)</b>
            <div className="tbl-scroll"><table>
              <thead><tr><th>DEVICE</th><th>SIGNALS</th><th>TOP HYPOTHESIS</th><th>RULE</th><th>CONFIDENCE</th></tr></thead>
              <tbody>
                {d.incidents.length ? d.incidents.map((x, i) => (
                  <tr key={i}><td>{x.device_name}</td><td>{x.signals}</td>
                    <td>{x.proposals[0].title}</td><td>{x.proposals[0].rule}</td>
                    <td>{x.proposals[0].confidence}%</td></tr>
                )) : <tr><td colSpan="5">No open incidents.</td></tr>}
              </tbody>
            </table></div>
          </>
        )}
        {d.tab === "predictive" && (
          <>
            <b>Short-horizon forecast (least squares on {d.forecast.samples} measured samples)</b>
            <p style={{ fontSize: "12px", color: "#5b6b85" }}>Single forecast at the actual horizon (+{d.forecast.horizon} min). This report does not show several horizons.</p>
            <div className="tbl-scroll"><table>
              <thead><tr><th>HORIZON</th><th>PROJECTED AGGREGATE RX</th><th>95% BAND</th></tr></thead>
              <tbody>
                <tr><td>+{d.forecast.horizon} min</td><td>{fmtMbps(d.forecast.projected)}</td><td>{d.forecast.band == null ? "N/A" : "± " + Math.round(d.forecast.band) + " Mbps"}</td></tr>
              </tbody>
            </table></div>
            <p style={{ fontSize: "12px", marginTop: "10px", color: "#5b6b85" }}>Growth rate {d.forecast.growth_mbps_h == null ? "N/A" : (d.forecast.growth_mbps_h >= 0 ? "+" : "") + d.forecast.growth_mbps_h + " Mbps/h"} ·
              model fit {na(d.forecast.model_fit, "%")}{d.forecast.status !== "ok" && " · forecast unavailable (insufficient measured data)"}</p>
            <b style={{ display: "block", marginTop: "16px" }}>Device utilization projection</b>
            <div className="tbl-scroll"><table>
              <thead><tr><th>DEVICE</th><th>CURRENT %</th><th>PROJECTED % (+{d.forecast.horizon}m)</th><th>ETA TO 85%</th></tr></thead>
              <tbody>
                {d.forecast.saturation.map(s => (
                  <tr key={s.device_name}><td>{s.device_name}</td><td>{s.current}</td>
                    <td>{s.projected}</td><td>{s.eta_85 ? "~" + Math.round(s.eta_85) + " min" : "not in horizon"}</td></tr>
                ))}
              </tbody>
            </table></div>
          </>
        )}
      </div>
    </>
  );
}
