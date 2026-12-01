import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, mbpsTick, na, MODEI, ModePill, usePoller } from "../util";
import LineChart from "../components/LineChart";
import { Donut } from "../components/Donut";

export default function Overview() {
  const [d, setD] = useState(null);
  usePoller(async () => setD(await api("/api/overview")));
  if (!d) return <div className="empty">Loading…</div>;

  const nums = a => a.filter(v => typeof v === "number");
  const rxN = nums(d.traffic_rx), txN = nums(d.traffic_tx);
  const peakRx = rxN.length ? Math.max(...rxN) : null;
  const peakTx = txN.length ? Math.max(...txN) : null;
  return (
    <>
      <div className="banner">
        <span className="red-dot"></span>
        <div style={{ flex: 1 }}>
          <div className="b-title">{d.alerts_crit} critical conditions requiring attention</div>
          <div className="b-sub">{MODEI(d.mode).word} stream · accelerated 1 sample = 1 minute · updated {d.updated}</div>
        </div>
        <ModePill mode={d.mode}/>
        <a className="btn ghost sm" href="#monitoring">Live monitoring ↗</a>
      </div>
      <div className="stat-grid mt">
        <div className="stat"><div className="s-label">TOTAL DEVICES <Icon name="server"/></div>
          <div className="s-value">{d.total}</div><div className="s-sub">{d.total} in inventory</div></div>
        <div className="stat good"><div className="s-label">ONLINE <Icon name="wifi"/></div>
          <div className="s-value">{d.online}</div><div className="s-sub">responding to polls</div></div>
        <div className="stat bad"><div className="s-label">OFFLINE</div>
          <div className="s-value">{d.offline}</div><div className="s-sub">management plane down</div></div>
        <div className="stat"><div className="s-label">ACTIVE INTERFACES <Icon name="share"/></div>
          <div className="s-value">{d.interfaces}</div><div className="s-sub">up &amp; forwarding</div></div>
        <div className="stat"><div className="s-label">AVAILABILITY <Icon name="shield"/></div>
          <div className="s-value">{d.availability}%</div><div className="s-sub">rolling polled window</div></div>
        <div className="stat bad"><div className="s-label">ACTIVE ALERTS</div>
          <div className="s-value">{d.alerts_open}</div><div className="s-sub">{d.alerts_crit} critical · {d.alerts_warn} warning</div></div>
      </div>
      <div className="two-col mt">
        <div className="card">
          <h3><Icon name="pulse"/> Live network traffic
            <span style={{ marginLeft: "auto", color: "var(--cyan)", fontSize: "13px" }}>
              {na(d.utilization, "%")} <span style={{ color: "var(--muted)", fontSize: "10px" }}>UTILIZATION</span>
            </span></h3>
          <div className="sub">Aggregate across {d.online} online devices · RX {na(d.rx_gbps, " Gbps")} / TX {na(d.tx_gbps, " Gbps")}</div>
          <LineChart series={[
            { values: d.traffic_rx, color: "#2dd4ee", fill: true },
            { values: d.traffic_tx, color: "#8b8cf8", fill: true },
          ]} opts={{ height: 240, yFmt: mbpsTick }}/>
          <div className="legend">
            <span className="li"><span className="sw" style={{ background: "var(--cyan)" }}></span>RX inbound</span>
            <span className="li"><span className="sw" style={{ background: "var(--purple)" }}></span>TX outbound</span>
          </div>
          <div className="grid mt g3">
            <div className="kpi"><div className="k-label">PEAK RX</div><div className="k-value cyan">{fmtMbps(peakRx)}</div></div>
            <div className="kpi"><div className="k-label">PEAK TX</div><div className="k-value purple">{fmtMbps(peakTx)}</div></div>
            <div className="kpi"><div className="k-label">SATURATION ETA</div><div className="k-value green">not projected</div></div>
          </div>
        </div>
        <div className="card">
          <h3><Icon name="target"/> Network health score</h3>
          <div className="sub">Weighted from CPU, memory, latency, loss and utilization</div>
          <Donut pct={d.health} color="#34d399" label={d.health == null ? "N/A" : String(d.health)} sub="HEALTH"/>
          <div>
            {d.top_devices.map(t => (
              <div key={t.name} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", marginTop: "9px" }}>
                <span className={"state-dot " + (t.score == null ? "offline" : t.score > 80 ? "healthy" : t.score > 60 ? "warning" : "critical")}></span>
                <span>{t.name}{t.partial ? <> <span className="pill neutral" title="Score built from partial measurements">PARTIAL</span></> : null}</span>
                <span style={{ marginLeft: "auto", color: "var(--muted)" }}>{na(t.score)}</span>
              </div>
            ))}
          </div>
          <div className="grid mt g2">
            <div className="kpi"><div className="k-label">CPU LOAD AVG</div><div className="k-value purple">{na(d.cpu_avg, "%")}</div></div>
            <div className="kpi"><div className="k-label">AVG LATENCY</div><div className="k-value" style={{ color: "var(--cyan)" }}>{na(d.lat_avg, " ms")}</div></div>
          </div>
        </div>
      </div>
      <div className="two-col mt">
        <div className="card">
          <h3><Icon name="share"/> Network topology</h3>
          <div className="sub">Click a device to open its monitoring detail</div>
          <div className="empty" style={{ padding: "26px 0" }}>
            The live map with animated links is on the topology page.
            <div className="mt"><a className="btn ghost sm" href="#topology">Full map ↗</a></div>
          </div>
        </div>
        <div className="card">
          <h3><Icon name="bell"/> Active alerts
            <a href="#alerts" style={{ marginLeft: "auto", fontSize: "11.5px" }}>All alerts ↗</a></h3>
          <div className="sub">{d.alerts_open} open across {d.total} devices</div>
          <div>
            {d.alerts.length ? d.alerts.map(a => (
              <div className="anom" style={{ cursor: "default" }} key={a.id || a.message}>
                <div className="row">
                  <span className={"pill " + a.severity}>{a.severity.toUpperCase()}</span>
                  <span className="pill threshold">{a.kind.toUpperCase()}</span>
                  <span className="z"></span>
                </div>
                <div style={{ fontWeight: 600, fontSize: "12.5px", marginTop: "7px" }}>{a.message}</div>
                <div className="vals">{a.device_name} · observed <b style={{ color: "var(--text)" }}>{a.observed}</b> · expected {a.expected}</div>
              </div>
            )) : <div className="empty">No open alerts — the network is quiet.</div>}
          </div>
        </div>
      </div>
    </>
  );
}
