import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { MODEI, S, usePoller } from "../util";

const STATE_OPTS = ["open", "acknowledged", "resolved", "all"];
const SEV_OPTS = ["any", "critical", "warning", "info"];

export default function Alerts({ user }) {
  const [d, setD] = useState(null);
  const [stateF, setStateF] = useState(S.alertState);
  const [sevF, setSevF] = useState(S.alertSev);
  const [openWhy, setOpenWhy] = useState({});
  usePoller(async () => setD(await api("/api/alerts")));
  if (!d) return <div className="empty">Loading…</div>;

  const admin = user && user.role === "admin";
  const list = d.alerts.filter(a =>
    (stateF === "all" || a.state === stateF) &&
    (sevF === "any" || a.severity === sevF));

  const act = async (id, what) => {
    await fetch(`/api/alerts/${id}/${what}`, { method: "POST" });
    setD(await api("/api/alerts"));
  };

  return (
    <>
      <div className="card">
        <h3><Icon name="bell"/> Alert center
          <span style={{ marginLeft: "auto", display: "flex", gap: "16px" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)" }}>UNRESOLVED<br/><b style={{ color: "var(--amber)", fontSize: "16px" }}>{d.unresolved}</b></span>
            <span style={{ fontSize: "11px", color: "var(--muted)" }}>CRITICAL<br/><b style={{ color: "var(--red)", fontSize: "16px" }}>{d.critical}</b></span>
            <span style={{ fontSize: "11px", color: "var(--muted)" }}>RESOLVED<br/><b style={{ color: "var(--green)", fontSize: "16px" }}>{d.resolved}</b></span>
          </span></h3>
        <div className="sub">Every alert carries the observation, the expected value and why it was
          raised. Acknowledge to claim it, resolve when the condition clears.</div>
        <div className="toolbar mt">
          <div className="seg">
            {STATE_OPTS.map(s => (
              <button key={s} className={stateF === s ? "on" : ""}
                      onClick={() => { S.alertState = s; setStateF(s); }}>
                {s[0].toUpperCase() + s.slice(1)}</button>
            ))}
          </div>
          <div className="seg">
            {SEV_OPTS.map(v => (
              <button key={v} className={sevF === v ? "on" : ""}
                      onClick={() => { S.alertSev = v; setSevF(v); }}>
                {v[0].toUpperCase() + v.slice(1)}</button>
            ))}
          </div>
          <span className={"pill " + MODEI(d.mode).cls}>{MODEI(d.mode).data}</span>
        </div>
        <div className="sub mt" style={{ fontSize: "11px" }}>Acknowledgement state is stored per operator account.</div>
      </div>
      <div>
        {list.length ? list.map(a => (
          <div className={"alert-card " + a.severity + (a.state === "resolved" ? " resolved" : "")} key={a.id}>
            <div className="a-head">
              <span className={"pill " + a.severity}>{a.severity.toUpperCase()}</span>
              <span className="pill threshold">{a.kind.toUpperCase()}</span>
              <span style={{ color: "var(--muted)", fontSize: "11px" }}>⏱ live · rule: {a.rule_label}</span>
              <span className="a-actions">
                {a.state === "open" && admin ? (<>
                  <button className="btn ghost sm" onClick={() => act(a.id, "ack")}>✓ Acknowledge</button>
                  <button className="btn sm" onClick={() => act(a.id, "resolve")}>✓ Resolve</button>
                </>) : null}
                {a.state === "acknowledged" ? (<>
                  <span className="pill info">ACK BY {a.ack_by || ""}</span>
                  {admin ? <button className="btn sm" onClick={() => act(a.id, "resolve")}>✓ Resolve</button> : null}
                </>) : null}
                {a.state === "resolved" ? <span className="pill live">RESOLVED</span> : null}
              </span>
            </div>
            <div className="a-title">{a.message}</div>
            <div className="a-obs">● <b>{a.device_name}</b> observed <b>{a.observed}</b> · expected {a.expected}
              {a.count > 1 ? ` · refired ${a.count}×` : ""}</div>
            <div className="a-why-toggle"
                 onClick={() => setOpenWhy(o => ({ ...o, [a.id]: !o[a.id] }))}>Why this fired ▾</div>
            <div className="a-why" style={{ display: openWhy[a.id] ? "" : "none" }}>{a.why}</div>
          </div>
        )) : <div className="empty">No alerts match the current filters.</div>}
      </div>
    </>
  );
}
