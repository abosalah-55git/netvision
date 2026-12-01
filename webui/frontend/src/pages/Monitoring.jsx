import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, mbpsTick, na, MODEI, S, usePoller } from "../util";
import LineChart from "../components/LineChart";

export default function Monitoring() {
  const [d, setD] = useState(null);
  const [points, setPoints] = useState(S.points);
  usePoller(async () => setD(await api("/api/monitoring?points=" + points)), [points]);
  if (!d) return <div className="empty">Loading…</div>;

  return (
    <>
      <div className="card">
        <div style={{ display: "flex", gap: "22px", flexWrap: "wrap", fontSize: "12px" }}>
          <span className={"pill " + MODEI(d.mode).cls}>{MODEI(d.mode).stream}</span>
          {d.strip.map(s => (
            <span key={s.name}>
              <span className={"state-dot " + (s.util >= 85 ? "critical" : s.util >= 65 ? "warning" : "healthy")}></span>
              {s.name} <b>{s.util}%</b> <span style={{ color: "var(--muted)" }}>{fmtMbps(s.rx)}</span>
            </span>
          ))}
        </div>
        <div className="grid mt g4">
          <div className="stat"><div className="s-label">INBOUND (RX)</div><div className="s-value" style={{ color: "var(--cyan)" }}>{na(d.rx_now, " Gbps")}</div></div>
          <div className="stat"><div className="s-label">OUTBOUND (TX)</div><div className="s-value" style={{ color: "var(--purple)" }}>{na(d.tx_now, " Gbps")}</div></div>
          <div className="stat"><div className="s-label">TOTAL THROUGHPUT</div><div className="s-value" style={{ color: "var(--green)" }}>{(d.rx_now == null || d.tx_now == null) ? "N/A" : (d.rx_now + d.tx_now).toFixed(2) + " Gbps"}</div></div>
          <div className="stat"><div className="s-label">BANDWIDTH UTILIZATION</div><div className="s-value">{na(d.util_now, "%")}</div></div>
        </div>
      </div>
      <div className="two-col mt">
        <div className="card">
          <h3><Icon name="pulse"/> RX / TX throughput
            <span style={{ marginLeft: "auto" }} className="seg">
              {[20, 40, 60].map(p => (
                <button key={p} className={points === p ? "on" : ""}
                        onClick={() => { S.points = p; setPoints(p); }}>{p}</button>
              ))}
            </span></h3>
          <div className="sub">{MODEI(d.mode).samples}, 1 sample = 1 min · {d.rx.length} points</div>
          <LineChart series={[
            { values: d.rx, color: "#2dd4ee", fill: true },
            { values: d.tx, color: "#8b8cf8", fill: true },
          ]} opts={{ height: 300, yFmt: mbpsTick }}/>
          <div className="legend">
            <span className="li"><span className="sw" style={{ background: "var(--cyan)" }}></span>RX inbound</span>
            <span className="li"><span className="sw" style={{ background: "var(--purple)" }}></span>TX outbound</span>
          </div>
        </div>
        <div>
          <div className="card">
            <h3><Icon name="target"/> Bandwidth utilization</h3>
            <div className="sub">Aggregate share of provisioned capacity</div>
            <LineChart series={[{ values: d.util, color: "#34d399", fill: true }]}
                       opts={{ height: 130, yFmt: v => Math.round(v) + "%" }}/>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--muted)", marginTop: "6px" }}>
              <span>85% warning threshold</span><span style={{ color: "var(--green)" }}>{na(d.util_now, "%")} now</span>
            </div>
          </div>
          <div className="card mt">
            <h3><Icon name="trend"/> Forecast checkpoint</h3>
            <div className="sub">Projected 30 minutes ahead from the same series</div>
            <div className="grid mt g2">
              <div className="kpi"><div className="k-label">PROJECTED THROUGHPUT</div>
                <div className="k-value cyan">{fmtMbps(d.forecast.projected)}</div>
                {d.forecast.status !== "ok" && <div className="sub">insufficient measured data</div>}</div>
              <div className="kpi"><div className="k-label">TIME TO SATURATION</div>
                {d.forecast.status === "ok"
                  ? <div className="k-value green">not projected</div>
                  : <><div className="k-value">N/A</div><div className="sub">insufficient measured data</div></>}</div>
            </div>
            <a className="btn ghost sm mt" style={{ display: "inline-block" }} href="#predictive">Open predictive analytics</a>
          </div>
        </div>
      </div>
      <div className="card mt">
        <h3><Icon name="server"/> Interface statistics</h3>
        <div className="sub">Highest utilization first · per monitored interface</div>
        <div className="tbl-scroll"><table className="dtable mt"><thead><tr>
          <th>DEVICE</th><th>INTERFACE</th><th>SPEED</th><th>STATE</th><th>UTILIZATION</th><th>RATE</th><th>ERRORS</th>
        </tr></thead><tbody>
          {d.interfaces.map(r => (
            <tr key={r.device + r.iface}><td>{r.device}</td><td>{r.iface}</td><td>{r.speed}</td>
              <td><span className={"pill " + (r.state === "Congested" ? "warning" : "live")}>{r.state}</span></td>
              <td>{na(r.util, "%")}</td><td>{fmtMbps(r.rate)}</td><td>{r.errors}</td></tr>
          ))}
        </tbody></table></div>
      </div>
    </>
  );
}
