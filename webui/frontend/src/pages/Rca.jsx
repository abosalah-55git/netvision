import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { MODEI, S, usePoller } from "../util";

const STATE_TXT = { healthy: "var(--green)", warning: "var(--amber)", critical: "var(--red)", offline: "#5b6b85" };

export default function Rca() {
  const [d, setD] = useState(null);
  const [sel, setSel] = useState(S.rcaSel);
  usePoller(async () => setD(await api("/api/rca")));
  if (!d) return <div className="empty">Loading…</div>;

  const inc = d.incidents;
  const x = inc[Math.min(sel, Math.max(inc.length - 1, 0))];

  return (
    <>
      <div className="card">
        <h3><Icon name="branch"/> Root cause analysis
          <span style={{ marginLeft: "auto", display: "flex", gap: "8px" }}>
            <span className={"pill " + MODEI(d.mode).cls}>{MODEI(d.mode).data}</span>
            <span className="pill quality">{inc.length} INCIDENTS ANALYSED</span></span></h3>
        <div className="sub">Signals are correlated per device and per shared upstream segment. Every
          proposal below is a possible cause with its evidence — never a statement of certainty.</div>
      </div>
      <div className="two-col mt" style={{ gridTemplateColumns: "1fr 1.6fr" }}>
        <div className="card">
          <h3><Icon name="branch"/> Open incidents</h3>
          <div className="sub">Ranked by signal severity</div>
          <div className="anom-list">
            {inc.length ? inc.map((it, i) => (
              <div className={"anom" + (i === sel ? " sel" : "")} key={i}
                   onClick={() => { S.rcaSel = i; setSel(i); }}>
                <div className="row"><span className={"state-dot " + it.state}></span>
                  <b style={{ fontSize: "12.5px" }}>{it.device_name}</b>
                  <span className="z" style={{ color: "var(--muted)", fontWeight: 500 }}>{it.signals} signals</span></div>
                <div className="vals">{it.proposals[0].title}</div>
                <div style={{ marginTop: "7px", fontSize: "10px", color: "var(--muted)" }}>CONFIDENCE</div>
                <div className="conf-bar"><div style={{ width: it.proposals[0].confidence + "%" }}></div></div>
                <div style={{ textAlign: "right", fontSize: "10.5px", color: "var(--muted)" }}>{it.proposals[0].confidence}%</div>
              </div>
            )) : <div className="empty">No open incidents — nothing to correlate.</div>}
          </div>
        </div>
        <div className="card">
          {!x ? <div className="empty">Nothing to analyse right now.</div> : (
            <>
              <h3><span className={"pill " + (x.state === "healthy" ? "live" : x.state)}>{x.state.toUpperCase()}</span>
                <span className="pill quality">{x.device_type.toUpperCase()}</span>
                <a href="#devices" style={{ marginLeft: "auto", fontSize: "11.5px" }}>Device ↗</a></h3>
              <div style={{ fontSize: "15px", fontWeight: 650, marginTop: "10px" }}>
                {x.device_name} is showing {x.signals} correlated deviation{x.signals > 1 ? "s" : ""}</div>
              <div className="sub">Metrics moved outside their baselines in the same sampling window. The
                proposals below are hypotheses ranked by how much evidence supports them.</div>
              <div className="grid mt" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
                <div className="kpi"><div className="k-label">AFFECTED INTERFACES</div><div className="k-value">{x.interfaces}</div></div>
                <div className="kpi"><div className="k-label">IP ADDRESS</div><div className="k-value">{x.ip}</div></div>
                <div className="kpi"><div className="k-label">CURRENT STATUS</div>
                  <div className="k-value" style={{ color: STATE_TXT[x.state] }}>{x.state[0].toUpperCase() + x.state.slice(1)}</div></div>
                <div className="kpi"><div className="k-label">CPU</div><div className="k-value">{x.cpu}%</div></div>
                <div className="kpi"><div className="k-label">MEMORY</div><div className="k-value">{x.mem}%</div></div>
                <div className="kpi"><div className="k-label">LATENCY / LOSS</div><div className="k-value">{x.lat} ms / {x.loss}%</div></div>
              </div>
              <h3 className="mt" style={{ marginTop: "18px" }}><Icon name="target"/> Possible root causes</h3>
              <div className="sub">Ranked by supporting evidence — a lower-confidence cause is not ruled out</div>
              {x.proposals.map(p => (
                <div className="cause" key={p.rule}>
                  <div className="c-title"><span><span className="pill threshold">{p.rule}</span>
                    Suspected: {p.title}</span><span className="pill quality">{p.confidence}%</span></div>
                  <div className="conf-bar"><div style={{ width: p.confidence + "%" }}></div></div>
                  <ul>{p.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul>
                  <div className="checks"><div className="ch-t">RECOMMENDED CHECKS</div>
                    <ol>{p.checks.map((chk, i) => <li key={i}>{chk}</li>)}</ol></div>
                </div>
              ))}
              <div className="why-box">Confidence reflects the number of independent signals that agree, not a
                probability. Confirm with device-side counters and log evidence before changing configuration.</div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
