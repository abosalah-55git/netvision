import React, { useState } from "react";
import { api } from "../api";
import { Icon } from "../icons";
import { fmtMbps, na, S, usePoller } from "../util";

const TYPES = ["All", "Router", "Switch", "Firewall", "Server", "Access Point"];
const STATES = ["Any state", "Healthy", "Warning", "Critical", "Offline"];
const STATE_TXT = { healthy: "var(--green)", warning: "var(--amber)", critical: "var(--red)", offline: "#5b6b85" };

export default function Devices() {
  const [d, setD] = useState(null);
  const [search, setSearch] = useState(S.devSearch);
  const [type, setType] = useState(S.devType);
  const [state, setState] = useState(S.devState);
  usePoller(async () => setD(await api("/api/devices")));

  const addDevice = () =>
    window.alert("To monitor a real device: enable SNMP on it, add its IP under the 'snmp' job targets in prometheus/prometheus.yml, then run docker compose up -d again. The console picks it up automatically.");

  if (!d) return <div className="empty">Loading…</div>;
  const q = search.trim().toLowerCase();
  const list = d.devices.filter(x =>
    (!q || (x.name + x.ip + x.location).toLowerCase().includes(q)) &&
    (type === "All" || x.type === type) &&
    (state === "Any state" || x.state === state.toLowerCase()));

  return (
    <>
      <div className="card">
        <h3><Icon name="server"/> Device inventory</h3>
        <div className="sub">{d.devices.length} monitored devices · credentials are held by the collector, never by this console</div>
        <div className="toolbar mt">
          <input type="search" placeholder="Search name, IP or location" value={search}
                 onChange={e => { S.devSearch = e.target.value; setSearch(e.target.value); }}/>
          <div className="seg">
            {TYPES.map(t => (
              <button key={t} className={type === t ? "on" : ""}
                      onClick={() => { S.devType = t; setType(t); }}>{t}</button>
            ))}
          </div>
          <button className="btn" onClick={addDevice}>+ Add device</button>
        </div>
        <div className="toolbar mt">
          <div className="seg">
            {STATES.map(t => (
              <button key={t} className={state === t ? "on" : ""}
                      onClick={() => { S.devState = t; setState(t); }}>{t}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="dev-grid mt">
        {list.length ? list.map(x => (
          <div className="dev-card" key={x.id}>
            <div className="d-head">
              <span className={"state-dot " + x.state}></span>
              <div>
                <div className="d-name">{x.name}{x.live ? <> <span className="pill live">LIVE</span></> : null}</div>
                <div className="d-ip">{x.ip} · {x.type}</div>
              </div>
            </div>
            <div className="d-state">
              <span style={{ color: STATE_TXT[x.state] }}>{x.state[0].toUpperCase() + x.state.slice(1)}</span>
              <span className="d-loc"> · {x.location}</span>
            </div>
            <div className="dev-metrics">
              <div className="m"><div className="l">CPU</div><div className="v">{na(x.cpu, "%")}</div></div>
              <div className="m"><div className="l">MEM</div><div className="v">{na(x.mem, "%")}</div></div>
              <div className="m"><div className="l">LAT</div><div className="v">{na(x.lat, "ms")}</div></div>
              <div className="m"><div className="l">RX</div><div className="v">{fmtMbps(x.rx)}</div></div>
            </div>
            <div className="dev-protos">
              {x.protocols.map(p => <span className="tag" key={p}>{p}</span>)}
              {x.uplink ? <span className="tag" style={{ background: "#101a30", color: "var(--muted)" }}>uplink: {x.uplink}</span> : null}
            </div>
          </div>
        )) : <div className="empty">No devices match the current filters.</div>}
      </div>
    </>
  );
}
