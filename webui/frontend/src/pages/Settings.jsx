import React, { useRef, useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { MODEI, ModePill, usePoller } from "../util";

const CONTRACT = `{
  "device": "CORE-RTR-01",
  "ip": "10.10.0.1",
  "cpu": 34.2,
  "mem": 51.8,
  "latency": 6.4,
  "loss": 0.0,
  "rx_mbps": 812.4,
  "tx_mbps": 402.1,
  "errors": 0,
  "timestamp": "2026-01-01T12:00:00Z"
}`;

export default function Settings() {
  const [d, setD] = useState(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  usePoller(async () => setD(await api("/api/settings")));
  if (!d) return <div className="empty">Loading…</div>;

  const copy = () => {
    navigator.clipboard.writeText(CONTRACT);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  const note = d.mode === "dataset"
    ? "No live collector sample has arrived, so the console replays REAL recorded data: public NAB series (real AWS CloudWatch EC2 CPU utilization and network-in) assigned to the inventory devices with different start offsets. This is recorded data, not live. Not in the dataset, so not shown: " + (d.unavailable || []).join(", ") + ". Network-in keeps its real shape but is scaled linearly so each series' recorded peak equals 600 Mbps (raw EC2 values are only ~0.1 Mbps); utilization is RX as a share of that peak. CPU is unscaled. Live SNMP samples from the GNS3 lab replace it automatically."
    : d.mode === "live"
    ? "Live collector samples are arriving, so the console is showing real telemetry from your SNMP devices (GNS3 lab or physical gear)."
    : "No collector sample has arrived in the last five minutes, so the console is showing a clearly-labelled simulation. The moment real samples arrive, the demo stream stops being displayed.";

  return (
    <div className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
      <div>
        <div className="card">
          <h3><Icon name="pulse"/> Data source <span style={{ marginLeft: "auto" }}><ModePill mode={d.mode}/></span></h3>
          <div className="sub">The console prefers collected telemetry and only falls back to the demo
            stream when nothing has arrived.</div>
          <div className="grid mt" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div className="kpi"><div className="k-label">MODE</div>
              <div className="k-value">{MODEI(d.mode).name}</div></div>
            <div className="kpi"><div className="k-label">LAST COLLECTOR SAMPLE</div>
              <div className="k-value" style={{ fontSize: "12px" }}>{d.last_sample}</div></div>
            <div className="kpi"><div className="k-label">SAMPLE INTERVAL</div>
              <div className="k-value" style={{ fontSize: "12px" }}>{d.sample_interval}</div></div>
            <div className="kpi"><div className="k-label">DEVICES MONITORED</div>
              <div className="k-value">{d.devices_monitored}</div></div>
          </div>
          <div className="why-box mt">{note}</div>
        </div>
        <div className="card mt">
          <h3><Icon name="server"/> Supported monitoring protocols</h3>
          <div className="sub">Configured on the collector, reflected per device</div>
          <div className="mt" style={{ fontSize: "12.5px", lineHeight: "1.8" }}>
            <b>SNMP v2c</b><br/><span style={{ color: "var(--muted)", fontSize: "12px" }}>Interface counters
            (ifHCInOctets / ifHCOutOctets), CPU and memory OIDs, interface error counters.</span><br/><br/>
            <b>SNMP v3</b><br/><span style={{ color: "var(--muted)", fontSize: "12px" }}>The same OIDs over an
            authenticated, encrypted session — preferred where the device supports it.</span><br/><br/>
            <b>ICMP / Ping</b><br/><span style={{ color: "var(--muted)", fontSize: "12px" }}>Reachability,
            round-trip latency and packet loss per device, and the availability timeline.</span>
          </div>
        </div>
        <div className="card mt">
          <h3><Icon name="shield"/> Accounts &amp; roles</h3>
          <div className="sub">JWT-issued sessions · admin can acknowledge and resolve, viewer is read-only</div>
          <table className="dtable mt"><thead><tr><th>USERNAME</th><th>ROLE</th></tr></thead>
            <tbody>
              {d.users.map(u => (
                <tr key={u.username}><td>{u.username}</td>
                  <td><span className={"pill " + (u.role === "admin" ? "info" : "neutral")}>{u.role}</span></td></tr>
              ))}
            </tbody></table>
        </div>
      </div>
      <div>
        <div className="card">
          <h3><Icon name="doc"/> Collector payload contract
            <button className="btn ghost sm" style={{ marginLeft: "auto" }} onClick={copy}>
              {copied ? "✓ Copied" : "⧉ Copy"}</button></h3>
          <div className="sub">What the polling collector should expose for each device, every interval</div>
          <pre className="contract mt">{CONTRACT}</pre>
          <ol className="steps mt">
            <li>Point the collector at Prometheus (SNMP exporter) — one scrape per device per interval.</li>
            <li>Send the device name exactly as it appears in the inventory, or its management IP —
              the console matches either.</li>
            <li>Keep SNMP community strings and v3 credentials in the collector only. They are never
              sent here and never displayed.</li>
          </ol>
        </div>
        <div className="card mt">
          <h3><Icon name="gear"/> Detector configuration</h3>
          <div className="sub">Active rules used by the anomaly detector and the alert engine</div>
          <table className="dtable mt"><thead><tr><th>RULE</th><th>WARNING</th><th>CRITICAL</th></tr></thead>
            <tbody>
              {d.rules.map(r => (
                <tr key={r.label}><td>{r.label}</td><td>{r.warn} {r.unit}</td><td>{r.crit} {r.unit}</td></tr>
              ))}
              <tr><td>Anomaly deviation</td><td>2.8σ warning</td><td>4.0σ critical</td></tr>
            </tbody></table>
        </div>
      </div>
    </div>
  );
}
