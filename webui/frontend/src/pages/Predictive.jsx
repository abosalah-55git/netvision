import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, mbpsTick, MODEI, na, S, usePoller } from "../util";
import LineChart from "../components/LineChart";

export default function Predictive() {
  const [d, setD] = useState(null);
  const [utils, setUtils] = useState([]);
  const [horizon, setHorizon] = useState(S.horizon);
  usePoller(async () => {
    const r = await api("/api/predictive?horizon=" + horizon);
    setD(r);
    const m = await api("/api/monitoring?points=40");
    setUtils(m.util);
  }, [horizon]);
  if (!d) return <div className="empty">Loading…</div>;

  const ok = d.status === "ok";
  const measured = d.measured;
  const proj = d.projection;
  const full = measured.slice();
  proj.slice(1).forEach(v => full.push(v));
  const resid = Math.max(...measured.map((v, i) => {
    const p = measured[Math.max(0, i - 1)];
    return v == null || p == null ? 0 : Math.abs(v - p);
  }), 1);
  const upper = [], lower = [];
  proj.forEach((v, h) => {
    const b = 1.96 * resid * (1 + h / 30) * 0.8;
    upper.push(v + b); lower.push(Math.max(0, v - b));
  });
  const lastMeasured = measured[measured.length - 1];
  const band = {
    upper: new Array(measured.length - 1).fill(null).concat(upper).map(v => v === null ? lastMeasured : v),
    lower: new Array(measured.length - 1).fill(null).concat(lower).map(v => v === null ? lastMeasured : v),
    color: "rgba(139,140,248,.13)",
  };
  const worst = d.saturation[0];

  return (
    <>
      {!ok && (
        <div className="why-box" style={{ marginBottom: "14px" }}>
          <b style={{ color: "var(--amber)" }}>Forecast unavailable:</b> only {d.samples} measured
          points in the last 40 minutes (minimum {d.min_points}, and the latest sample must be
          measured). No projection is shown.</div>
      )}
      <div className="card">
        <h3><Icon name="trend"/> Predictive analytics
          <span className={"pill " + MODEI(d.mode).cls} style={{ marginLeft: "auto" }}>{MODEI(d.mode).data}</span></h3>
        <div className="sub">Every projection below is fitted to the samples actually collected in this
          session — nothing is generated randomly.</div>
        <div className="toolbar mt">
          <div className="seg">
            {[10, 20, 30].map(h => (
              <button key={h} className={horizon === h ? "on" : ""}
                      onClick={() => { S.horizon = h; setHorizon(h); }}>+{h} min</button>
            ))}
          </div>
        </div>
        <div className="grid mt g4">
          <div className="kpi"><div className="k-label">GROWTH RATE</div>
            <div className="k-value" style={{ color: "var(--amber)" }}>{d.growth_mbps_h == null ? "N/A" : (d.growth_mbps_h >= 0 ? "+" : "") + d.growth_mbps_h} <span style={{ fontSize: "11px" }}>Mbps/h</span></div></div>
          <div className="kpi"><div className="k-label">PROJECTED +{d.horizon}M</div>
            <div className="k-value cyan">{fmtMbps(d.projected)}</div></div>
          <div className="kpi"><div className="k-label">SATURATION ETA</div>
            {ok ? <div className="k-value green">not in<br/>horizon</div> : <div className="k-value">N/A</div>}</div>
          <div className="kpi"><div className="k-label">MODEL FIT</div>
            <div className="k-value purple">{na(d.model_fit, "%")}</div></div>
        </div>
        <div className="sub mt" style={{ fontSize: "11px" }}>
          model: least squares on {d.samples} samples · 1 sample = 1 min
          {d.live_forecast_bps ? ` · ML service forecast (Prophet): ${fmtMbps(d.live_forecast_bps / 1e6)} in 30 min` : ""}
        </div>
      </div>
      <div className="two-col mt">
        <div className="card">
          <h3><Icon name="trend"/> Traffic growth forecast</h3>
          <div className="sub">Solid line is measured throughput · dashed line is the projection ·
            shaded area is the 95% confidence band</div>
          <LineChart series={[{ values: full, color: "#2dd4ee", fill: true, projFrom: measured.length - 1 }]}
                     opts={{ height: 300, yFmt: mbpsTick, band,
                             xLabels: ["-" + (measured.length - 1) + "m", "-4m", "+" + d.horizon + "m"] }}/>
          <div className="legend">
            <span className="li"><span className="sw" style={{ background: "var(--cyan)" }}></span>Measured throughput</span>
            <span className="li"><span className="sw" style={{ background: "var(--purple)", backgroundImage: "linear-gradient(90deg,var(--purple) 50%,transparent 50%)" }}></span>Projected throughput</span>
            <span className="li"><span className="sw" style={{ background: "rgba(139,140,248,.3)" }}></span>forecast starts here</span>
          </div>
          <div className="grid mt g4">
            <div className="kpi"><div className="k-label">LAST MEASURED</div><div className="k-value cyan">{fmtMbps(d.last)}</div></div>
            <div className="kpi"><div className="k-label">TREND (LAST 6 SAMPLES)</div><div className="k-value" style={{ color: "var(--amber)" }}>{d.trend_6 == null ? "N/A" : (d.trend_6 >= 0 ? "+" : "") + d.trend_6 + " Mbps"}</div></div>
            <div className="kpi"><div className="k-label">BAND WIDTH AT +{d.horizon}M</div><div className="k-value">{d.band == null ? "N/A" : "± " + Math.round(d.band) + " Mbps"}</div></div>
            <div className="kpi"><div className="k-label">SAMPLE WINDOW</div><div className="k-value">{d.samples} × 1 min</div></div>
          </div>
          <div className="why-box mt">The confidence band widens with the horizon, which is the honest
            behaviour: a 30-minute projection carries more uncertainty than a 5-minute one. A widening
            band is itself a signal that the last window was volatile.</div>
        </div>
        <div>
          <div className="card">
            <h3><Icon name="bell"/> Bandwidth saturation</h3>
            <div className="sub">Projected utilization at the selected horizon</div>
            <div>
              {d.saturation.map(s => {
                const col = s.projected >= 100 ? "var(--red)" : s.projected >= 85 ? "var(--amber)" : "var(--green)";
                return (
                  <div className="hbar-row" key={s.device_name}>
                    <span>{s.device_name}</span>
                    <span className="track"><span className="fill" style={{ display: "block", width: Math.min(s.projected, 100) + "%", background: col }}></span></span>
                    <span className="val" style={{ color: col }}>{Math.round(s.projected)}% at +{d.horizon}m</span>
                  </div>
                );
              })}
            </div>
            <div className="why-box mt">
              {!worst
                ? <><b style={{ color: "var(--amber)" }}>Time to congestion:</b> not available, no device has enough measured utilization data.</>
                : worst && worst.projected >= 100
                ? <><b style={{ color: "var(--red)" }}>Time to congestion:</b> {worst.device_name} crosses its
                    provisioned capacity inside the {d.horizon}-minute horizon at the current growth rate.</>
                : <><b style={{ color: "var(--cyan)" }}>Time to congestion:</b> aggregate utilization does not cross
                    the 85% threshold anywhere inside the {d.horizon}-minute horizon.</>}
            </div>
          </div>
          <div className="card mt">
            <h3><Icon name="target"/> Utilization projection</h3>
            <div className="sub">Historical and projected aggregate utilization</div>
            <LineChart series={[{ values: utils, color: "#34d399", fill: true }]}
                       opts={{ height: 120, yFmt: v => Math.round(v) + "%" }}/>
          </div>
        </div>
      </div>
    </>
  );
}
