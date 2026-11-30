/* NetVision Console — pages: overview, monitoring, topology, devices */
(function () {
  const el = id => document.getElementById(id);
  const page = () => el("page");
  const mbpsTick = v => v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "G" : Math.round(v) + "M";

  /* ============================ OVERVIEW ============================ */
  PAGES.overview = {
    async render() {
      page().innerHTML = `
        <div class="banner">
          <span class="red-dot"></span>
          <div style="flex:1">
            <div class="b-title" id="ov-banner-title"></div>
            <div class="b-sub" id="ov-banner-sub"></div>
          </div>
          <span id="ov-mode"></span>
          <a class="btn ghost sm" href="#monitoring">Live monitoring ↗</a>
        </div>
        <div class="stat-grid mt" id="ov-stats"></div>
        <div class="two-col mt">
          <div class="card">
            <h3>${ic("pulse")} Live network traffic
              <span style="margin-left:auto;color:var(--cyan);font-size:13px" id="ov-util"></span></h3>
            <div class="sub" id="ov-traffic-sub"></div>
            <canvas class="chart mt" id="ov-traffic"></canvas>
            <div class="legend">
              <span class="li"><span class="sw" style="background:var(--cyan)"></span>RX inbound</span>
              <span class="li"><span class="sw" style="background:var(--purple)"></span>TX outbound</span>
            </div>
            <div class="grid mt" style="grid-template-columns:1fr 1fr 1fr" id="ov-peaks"></div>
          </div>
          <div class="card">
            <h3>${ic("target")} Network health score</h3>
            <div class="sub">Weighted from CPU, memory, latency, loss and utilization</div>
            <canvas class="chart mt" id="ov-health"></canvas>
            <div id="ov-topdev"></div>
            <div class="grid mt" style="grid-template-columns:1fr 1fr" id="ov-mini"></div>
          </div>
        </div>
        <div class="two-col mt">
          <div class="card">
            <h3>${ic("share")} Network topology</h3>
            <div class="sub">Click a device to open its monitoring detail</div>
            <div class="empty" style="padding:26px 0">
              The live map with animated links is on the topology page.
              <div class="mt"><a class="btn ghost sm" href="#topology">Full map ↗</a></div>
            </div>
          </div>
          <div class="card">
            <h3>${ic("bell")} Active alerts
              <a href="#alerts" style="margin-left:auto;font-size:11.5px">All alerts ↗</a></h3>
            <div class="sub" id="ov-alerts-sub"></div>
            <div id="ov-alerts"></div>
          </div>
        </div>`;
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/overview");
      el("ov-mode").innerHTML = modePill(d.mode);
      el("ov-banner-title").textContent =
        `${d.alerts_crit} critical conditions requiring attention`;
      el("ov-banner-sub").textContent =
        `${d.mode === "live" ? "live stream" : "demo stream"} · accelerated 1 sample = 1 minute · updated ${d.updated}`;
      el("ov-stats").innerHTML = `
        <div class="stat"><div class="s-label">TOTAL DEVICES ${ic("server")}</div>
          <div class="s-value">${d.total}</div><div class="s-sub">${d.total} in inventory</div></div>
        <div class="stat good"><div class="s-label">ONLINE ${ic("wifi")}</div>
          <div class="s-value">${d.online}</div><div class="s-sub">responding to polls</div></div>
        <div class="stat bad"><div class="s-label">OFFLINE</div>
          <div class="s-value">${d.offline}</div><div class="s-sub">management plane down</div></div>
        <div class="stat"><div class="s-label">ACTIVE INTERFACES ${ic("share")}</div>
          <div class="s-value">${d.interfaces}</div><div class="s-sub">up &amp; forwarding</div></div>
        <div class="stat"><div class="s-label">AVAILABILITY ${ic("shield")}</div>
          <div class="s-value">${d.availability}%</div><div class="s-sub">rolling polled window</div></div>
        <div class="stat bad"><div class="s-label">ACTIVE ALERTS</div>
          <div class="s-value">${d.alerts_open}</div><div class="s-sub">${d.alerts_crit} critical · ${d.alerts_warn} warning</div></div>`;
      el("ov-util").innerHTML = `${d.utilization}% <span style="color:var(--muted);font-size:10px">UTILIZATION</span>`;
      el("ov-traffic-sub").textContent =
        `Aggregate across ${d.online} online devices · RX ${d.rx_gbps} Gbps / TX ${d.tx_gbps} Gbps`;
      NV.line(el("ov-traffic"), [
        { values: d.traffic_rx, color: "#2dd4ee", fill: true },
        { values: d.traffic_tx, color: "#8b8cf8", fill: true },
      ], { height: 240, yFmt: mbpsTick });
      const peakRx = Math.max(...d.traffic_rx, 0), peakTx = Math.max(...d.traffic_tx, 0);
      el("ov-peaks").innerHTML = `
        <div class="kpi"><div class="k-label">PEAK RX</div><div class="k-value cyan">${fmtMbps(peakRx)}</div></div>
        <div class="kpi"><div class="k-label">PEAK TX</div><div class="k-value purple">${fmtMbps(peakTx)}</div></div>
        <div class="kpi"><div class="k-label">SATURATION ETA</div><div class="k-value green">not projected</div></div>`;
      NV.donut(el("ov-health"), d.health, "#34d399", String(d.health), "HEALTH");
      el("ov-topdev").innerHTML = d.top_devices.map(t => `
        <div style="display:flex;align-items:center;gap:8px;font-size:12px;margin-top:9px">
          <span class="state-dot ${t.score > 80 ? "healthy" : t.score > 60 ? "warning" : "critical"}"></span>
          <span>${t.name}</span><span style="margin-left:auto;color:var(--muted)">${t.score}</span>
        </div>`).join("");
      el("ov-mini").innerHTML = `
        <div class="kpi"><div class="k-label">CPU LOAD AVG</div><div class="k-value purple">${d.cpu_avg}%</div></div>
        <div class="kpi"><div class="k-label">AVG LATENCY</div><div class="k-value" style="color:var(--cyan)">${d.lat_avg} ms</div></div>`;
      el("ov-alerts-sub").textContent = `${d.alerts_open} open across ${d.total} devices`;
      el("ov-alerts").innerHTML = d.alerts.length ? d.alerts.map(a => `
        <div class="anom" style="cursor:default">
          <div class="row">
            <span class="pill ${a.severity}">${a.severity.toUpperCase()}</span>
            <span class="pill threshold">${a.kind.toUpperCase()}</span>
            <span class="z">${a.severity === "critical" ? "" : ""}</span>
          </div>
          <div style="font-weight:600;font-size:12.5px;margin-top:7px">${esc(a.message)}</div>
          <div class="vals">${esc(a.device_name)} · observed <b style="color:var(--text)">${a.observed}</b> · expected ${esc(a.expected)}</div>
        </div>`).join("") : '<div class="empty">No open alerts — the network is quiet.</div>';
    },
  };

  /* ============================ MONITORING ============================ */
  PAGES.monitoring = {
    async render() {
      page().innerHTML = `
        <div class="card">
          <div id="mon-strip" style="display:flex;gap:22px;flex-wrap:wrap;font-size:12px"></div>
          <div class="stat-grid mt" style="grid-template-columns:repeat(4,1fr)" id="mon-kpis"></div>
        </div>
        <div class="two-col mt">
          <div class="card">
            <h3>${ic("pulse")} RX / TX throughput
              <span style="margin-left:auto" class="seg" id="mon-seg">
                <button data-p="20">20</button><button data-p="40">40</button><button data-p="60">60</button>
              </span></h3>
            <div class="sub" id="mon-sub"></div>
            <canvas class="chart mt" id="mon-chart"></canvas>
            <div class="legend">
              <span class="li"><span class="sw" style="background:var(--cyan)"></span>RX inbound</span>
              <span class="li"><span class="sw" style="background:var(--purple)"></span>TX outbound</span>
            </div>
          </div>
          <div>
            <div class="card">
              <h3>${ic("target")} Bandwidth utilization</h3>
              <div class="sub">Aggregate share of provisioned capacity</div>
              <canvas class="chart mt" id="mon-util"></canvas>
              <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:6px">
                <span>85% warning threshold</span><span id="mon-util-now" style="color:var(--green)"></span>
              </div>
            </div>
            <div class="card mt">
              <h3>${ic("trend")} Forecast checkpoint</h3>
              <div class="sub">Projected 30 minutes ahead from the same series</div>
              <div class="grid mt" style="grid-template-columns:1fr 1fr" id="mon-fc"></div>
              <a class="btn ghost sm mt" style="display:inline-block" href="#predictive">Open predictive analytics</a>
            </div>
          </div>
        </div>
        <div class="card mt">
          <h3>${ic("server")} Interface statistics</h3>
          <div class="sub">Highest utilization first · per monitored interface</div>
          <table class="dtable mt"><thead><tr>
            <th>DEVICE</th><th>INTERFACE</th><th>SPEED</th><th>STATE</th><th>UTILIZATION</th><th>RATE</th><th>ERRORS</th>
          </tr></thead><tbody id="mon-ifs"></tbody></table>
        </div>`;
      document.querySelectorAll("#mon-seg button").forEach(b =>
        b.addEventListener("click", () => {
          S.points = +b.dataset.p;
          document.querySelectorAll("#mon-seg button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelector(`#mon-seg button[data-p="${S.points}"]`).classList.add("on");
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/monitoring?points=" + S.points);
      el("mon-strip").innerHTML =
        `<span class="pill ${d.mode === "live" ? "live" : "demo"}">${d.mode === "live" ? "LIVE STREAM" : "DEMO STREAM"}</span>` +
        d.strip.map(s => `<span><span class="state-dot ${s.util >= 85 ? "critical" : s.util >= 65 ? "warning" : "healthy"}"></span>
          ${s.name} <b>${s.util}%</b> <span style="color:var(--muted)">${fmtMbps(s.rx)}</span></span>`).join("");
      el("mon-kpis").innerHTML = `
        <div class="stat"><div class="s-label">INBOUND (RX)</div><div class="s-value" style="color:var(--cyan)">${d.rx_now} Gbps</div></div>
        <div class="stat"><div class="s-label">OUTBOUND (TX)</div><div class="s-value" style="color:var(--purple)">${d.tx_now} Gbps</div></div>
        <div class="stat"><div class="s-label">TOTAL THROUGHPUT</div><div class="s-value" style="color:var(--green)">${(d.rx_now + d.tx_now).toFixed(2)} Gbps</div></div>
        <div class="stat"><div class="s-label">BANDWIDTH UTILIZATION</div><div class="s-value">${d.util_now}%</div></div>`;
      el("mon-sub").textContent =
        `${d.mode === "live" ? "Live samples" : "Simulated samples"}, 1 sample = 1 min · ${d.rx.length} points`;
      NV.line(el("mon-chart"), [
        { values: d.rx, color: "#2dd4ee", fill: true },
        { values: d.tx, color: "#8b8cf8", fill: true },
      ], { height: 300, yFmt: mbpsTick });
      NV.line(el("mon-util"), [{ values: d.util, color: "#34d399", fill: true }],
        { height: 130, yFmt: v => Math.round(v) + "%" });
      el("mon-util-now").textContent = d.util_now + "% now";
      el("mon-fc").innerHTML = `
        <div class="kpi"><div class="k-label">PROJECTED THROUGHPUT</div>
          <div class="k-value cyan">${fmtMbps(d.forecast.projected)}</div></div>
        <div class="kpi"><div class="k-label">TIME TO SATURATION</div>
          <div class="k-value green">not projected</div></div>`;
      el("mon-ifs").innerHTML = d.interfaces.map(r => `
        <tr><td>${r.device}</td><td>${r.iface}</td><td>${r.speed}</td>
          <td><span class="pill ${r.state === "Congested" ? "warning" : "live"}">${r.state}</span></td>
          <td>${r.util}%</td><td>${fmtMbps(r.rate)}</td><td>${r.errors}</td></tr>`).join("");
    },
  };

  /* ============================ TOPOLOGY ============================ */
  const TOPO_POS = {
    "core-rtr-01": [210, 70], "dist-rtr-02": [390, 100], "edge-rtr-03": [570, 70],
    "fw-edge-01": [90, 160], "core-sw-01": [210, 210], "dist-sw-02": [430, 225],
    "access-sw-05": [640, 225], "srv-dc-01": [130, 350], "srv-web-01": [280, 360],
    "srv-db-01": [420, 360], "srv-backup-01": [540, 355], "ap-floor2-01": [680, 330],
  };
  const STATE_COLOR = { healthy: "#34d399", warning: "#fbbf24", critical: "#f87171", offline: "#5b6b85" };
  PAGES.topology = {
    data: null,
    async render() {
      page().innerHTML = `
        <div class="two-col" style="grid-template-columns:2.2fr 1fr">
          <div class="card">
            <h3>${ic("share")} Interactive network topology
              <span class="pill quality" style="margin-left:auto" id="topo-counts"></span></h3>
            <div class="sub">Animated links carry the live traffic direction · click any node to inspect it</div>
            <div class="topo-wrap mt"><svg id="topo-svg" viewBox="0 0 780 440"></svg></div>
            <div style="display:flex;gap:18px;font-size:11px;color:var(--muted);margin-top:10px">
              <span><span class="state-dot healthy"></span>Healthy</span>
              <span><span class="state-dot warning"></span>Warning</span>
              <span><span class="state-dot critical"></span>Critical</span>
              <span><span class="state-dot offline"></span>Offline</span>
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:10px">
              ⟡ link thickness = utilization &nbsp; ⠿ dashed animation = active flow<br>
              Flow intensity reflects the downstream device's current load
            </div>
          </div>
          <div>
            <div class="card">
              <h3>${ic("server")} Device inspector</h3>
              <div class="sub">Select a node on the map</div>
              <div id="topo-inspector" class="mt"></div>
            </div>
            <div class="card mt">
              <h3>${ic("share")} Node inventory</h3>
              <div class="sub">Colour reflects live status</div>
              <div class="node-inv mt" id="topo-inv"></div>
            </div>
          </div>
        </div>`;
      await this.refresh();
    },
    drawMap() {
      const d = this.data;
      const byId = {}; d.nodes.forEach(n => byId[n.id] = n);
      let svg = "";
      d.links.forEach(l => {
        const A = TOPO_POS[l.a], B = TOPO_POS[l.b];
        const down = byId[l.b] || byId[l.a];
        const col = STATE_COLOR[(down || {}).state || "healthy"];
        const wdt = 1 + Math.min(3.5, (l.util || 0) / 25);
        svg += `<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}"
          stroke="${col}" stroke-opacity=".55" stroke-width="${wdt}"
          stroke-dasharray="5 6" class="flow"/>`;
      });
      d.nodes.forEach(n => {
        const P = TOPO_POS[n.id]; const col = STATE_COLOR[n.state];
        svg += `<g data-node="${n.id}" style="cursor:pointer">
          <circle cx="${P[0]}" cy="${P[1]}" r="17" fill="#0c1425" stroke="${col}" stroke-width="2"/>
          <circle cx="${P[0]}" cy="${P[1]}" r="5" fill="${col}"/>
          <text x="${P[0]}" y="${P[1] + 32}" text-anchor="middle" font-size="9.5"
            fill="#aebbd2" font-family="Inter,system-ui">${n.name}</text>
          <text x="${P[0]}" y="${P[1] + 43}" text-anchor="middle" font-size="8"
            fill="#5b6b85" font-family="Inter,system-ui">${n.ip}</text>
        </g>`;
      });
      const svgEl = el("topo-svg");
      svgEl.innerHTML = svg + `<style>.flow{animation:dash 1.4s linear infinite}
        @keyframes dash{to{stroke-dashoffset:-22}}</style>`;
      svgEl.querySelectorAll("[data-node]").forEach(g =>
        g.addEventListener("click", () => { S.topoSel = g.dataset.node; this.drawInspector(); }));
    },
    drawInspector() {
      const box = el("topo-inspector");
      const n = (this.data.nodes || []).find(x => x.id === S.topoSel);
      if (!n) {
        box.innerHTML = `<div class="empty" style="padding:34px 0">
          <div style="font-size:26px;margin-bottom:10px">⬡</div>
          <b>Nothing selected</b><br><br>
          <span style="font-size:12px">Tap a router, switch, server or access point<br>to see its live counters and relationships.</span></div>`;
        return;
      }
      const up = (this.data.nodes || []).find(x => x.id === n.uplink);
      box.innerHTML = `
        <div style="display:flex;align-items:center;gap:9px">
          <span class="state-dot ${n.state}"></span><b>${n.name}</b>
          <span class="pill neutral" style="margin-left:auto">${n.type.toUpperCase()}</span></div>
        <div class="sub">${n.location} · ${n.ip}</div>
        <div class="grid mt" style="grid-template-columns:1fr 1fr">
          <div class="kpi"><div class="k-label">CPU</div><div class="k-value">${n.cpu}%</div></div>
          <div class="kpi"><div class="k-label">MEMORY</div><div class="k-value">${n.mem}%</div></div>
          <div class="kpi"><div class="k-label">LATENCY / LOSS</div><div class="k-value">${n.lat} ms / ${n.loss}%</div></div>
          <div class="kpi"><div class="k-label">RX / TX</div><div class="k-value cyan">${fmtMbps(n.rx)} / ${fmtMbps(n.tx)}</div></div>
        </div>
        <div class="mt" style="font-size:12px;color:var(--muted)">
          Uplink: <b style="color:var(--text)">${up ? up.name : "—"}</b></div>
        <div class="dev-protos">${n.protocols.map(p => `<span class="tag">${p}</span>`).join("")}</div>`;
    },
    async refresh() {
      this.data = await api("/api/topology");
      el("topo-counts").textContent = `${this.data.nodes.length} NODES · ${this.data.links.length} LINKS`;
      this.drawMap();
      this.drawInspector();
      el("topo-inv").innerHTML = this.data.nodes.map(n => `
        <div class="inv-row"><span class="state-dot ${n.state}"></span>${n.name}
          <span class="pct">${Math.round(n.util)}%</span></div>`).join("");
    },
  };

  /* ============================ DEVICES ============================ */
  PAGES.devices = {
    async render() {
      page().innerHTML = `
        <div class="card">
          <h3>${ic("server")} Device inventory</h3>
          <div class="sub" id="dev-sub"></div>
          <div class="toolbar mt">
            <input type="search" id="dev-search" placeholder="Search name, IP or location"
              value="${esc(S.devSearch)}">
            <div class="seg" id="dev-type">
              ${["All", "Router", "Switch", "Firewall", "Server", "Access Point"].map(t =>
                `<button data-t="${t}" class="${S.devType === t ? "on" : ""}">${t}</button>`).join("")}
            </div>
            <button class="btn" id="dev-add">+ Add device</button>
          </div>
          <div class="toolbar mt">
            <div class="seg" id="dev-state">
              ${["Any state", "Healthy", "Warning", "Critical", "Offline"].map(t =>
                `<button data-s="${t}" class="${S.devState === t ? "on" : ""}">${t}</button>`).join("")}
            </div>
          </div>
        </div>
        <div class="dev-grid mt" id="dev-grid"></div>`;
      el("dev-search").addEventListener("input", e => { S.devSearch = e.target.value; this.refresh(); });
      document.querySelectorAll("#dev-type button").forEach(b =>
        b.addEventListener("click", () => {
          S.devType = b.dataset.t;
          document.querySelectorAll("#dev-type button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelectorAll("#dev-state button").forEach(b =>
        b.addEventListener("click", () => {
          S.devState = b.dataset.s;
          document.querySelectorAll("#dev-state button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      el("dev-add").addEventListener("click", () =>
        alert("To monitor a real device: enable SNMP on it, add its IP under the 'snmp' job targets in prometheus/prometheus.yml, then run docker compose up -d again. The console picks it up automatically."));
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/devices");
      el("dev-sub").textContent =
        `${d.devices.length} monitored devices · credentials are held by the collector, never by this console`;
      const q = S.devSearch.trim().toLowerCase();
      const list = d.devices.filter(x =>
        (!q || (x.name + x.ip + x.location).toLowerCase().includes(q)) &&
        (S.devType === "All" || x.type === S.devType) &&
        (S.devState === "Any state" || x.state === S.devState.toLowerCase()));
      el("dev-grid").innerHTML = list.length ? list.map(x => `
        <div class="dev-card">
          <div class="d-head">
            <span class="state-dot ${x.state}"></span>
            <div><div class="d-name">${x.name}${x.live ? ' <span class="pill live">LIVE</span>' : ""}</div>
              <div class="d-ip">${x.ip} · ${x.type}</div></div>
          </div>
          <div class="d-state"><span style="color:${{ healthy: "var(--green)", warning: "var(--amber)", critical: "var(--red)", offline: "#5b6b85" }[x.state]}">${x.state[0].toUpperCase() + x.state.slice(1)}</span>
            <span class="d-loc"> · ${x.location}</span></div>
          <div class="dev-metrics">
            <div class="m"><div class="l">CPU</div><div class="v">${x.cpu}%</div></div>
            <div class="m"><div class="l">MEM</div><div class="v">${x.mem}%</div></div>
            <div class="m"><div class="l">LAT</div><div class="v">${x.lat}ms</div></div>
            <div class="m"><div class="l">RX</div><div class="v">${fmtMbps(x.rx)}</div></div>
          </div>
          <div class="dev-protos">${x.protocols.map(p => `<span class="tag">${p}</span>`).join("")}
            ${x.uplink ? `<span class="tag" style="background:#101a30;color:var(--muted)">uplink: ${x.uplink}</span>` : ""}</div>
        </div>`).join("") : '<div class="empty">No devices match the current filters.</div>';
    },
  };
})();
