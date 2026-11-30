/* NetVision Console — pages: alerts, reports, settings */
(function () {
  const el = id => document.getElementById(id);
  const page = () => el("page");

  /* ============================ ALERTS ============================ */
  PAGES.alerts = {
    async render() {
      page().innerHTML = `
        <div class="card">
          <h3>${ic("bell")} Alert center
            <span style="margin-left:auto;display:flex;gap:16px" id="al-stats"></span></h3>
          <div class="sub">Every alert carries the observation, the expected value and why it was
            raised. Acknowledge to claim it, resolve when the condition clears.</div>
          <div class="toolbar mt">
            <div class="seg" id="al-state">
              <button data-s="open">Open</button><button data-s="acknowledged">Acknowledged</button>
              <button data-s="resolved">Resolved</button><button data-s="all">All</button>
            </div>
            <div class="seg" id="al-sev">
              <button data-v="any">Any</button><button data-v="critical">Critical</button>
              <button data-v="warning">Warning</button><button data-v="info">Info</button>
            </div>
            <span class="pill demo" id="al-mode"></span>
          </div>
          <div class="sub mt" style="font-size:11px">Acknowledgement state is stored per operator account.</div>
        </div>
        <div id="al-list"></div>`;
      document.querySelectorAll("#al-state button").forEach(b =>
        b.addEventListener("click", () => {
          S.alertState = b.dataset.s;
          document.querySelectorAll("#al-state button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelectorAll("#al-sev button").forEach(b =>
        b.addEventListener("click", () => {
          S.alertSev = b.dataset.v;
          document.querySelectorAll("#al-sev button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelector('#al-state button[data-s="open"]').classList.add("on");
      document.querySelector('#al-sev button[data-v="any"]').classList.add("on");
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/alerts");
      el("al-mode").className = "pill " + MODEI(d.mode).cls;
      el("al-mode").textContent = MODEI(d.mode).data;
      el("al-stats").innerHTML = `
        <span style="font-size:11px;color:var(--muted)">UNRESOLVED<br><b style="color:var(--amber);font-size:16px">${d.unresolved}</b></span>
        <span style="font-size:11px;color:var(--muted)">CRITICAL<br><b style="color:var(--red);font-size:16px">${d.critical}</b></span>
        <span style="font-size:11px;color:var(--muted)">RESOLVED<br><b style="color:var(--green);font-size:16px">${d.resolved}</b></span>`;
      const list = d.alerts.filter(a =>
        (S.alertState === "all" || a.state === S.alertState) &&
        (S.alertSev === "any" || a.severity === S.alertSev));
      const admin = S.user && S.user.role === "admin";
      el("al-list").innerHTML = list.length ? list.map(a => `
        <div class="alert-card ${a.severity} ${a.state === "resolved" ? "resolved" : ""}">
          <div class="a-head">
            <span class="pill ${a.severity}">${a.severity.toUpperCase()}</span>
            <span class="pill threshold">${a.kind.toUpperCase()}</span>
            <span style="color:var(--muted);font-size:11px">⏱ live · rule: ${esc(a.rule_label)}</span>
            <span class="a-actions">
              ${a.state === "open" && admin ? `<button class="btn ghost sm" data-ack="${a.id}">✓ Acknowledge</button>
                <button class="btn sm" data-res="${a.id}">✓ Resolve</button>` : ""}
              ${a.state === "acknowledged" ? `<span class="pill info">ACK BY ${esc(a.ack_by || "")}</span>
                ${admin ? `<button class="btn sm" data-res="${a.id}">✓ Resolve</button>` : ""}` : ""}
              ${a.state === "resolved" ? '<span class="pill live">RESOLVED</span>' : ""}
            </span>
          </div>
          <div class="a-title">${esc(a.message)}</div>
          <div class="a-obs">● <b>${esc(a.device_name)}</b> observed <b>${a.observed}</b> · expected ${esc(a.expected)}
            ${a.count > 1 ? ` · refired ${a.count}×` : ""}</div>
          <div class="a-why-toggle" data-why="${a.id}">Why this fired ▾</div>
          <div class="a-why" id="why-${a.id}" style="display:none">${esc(a.why)}</div>
        </div>`).join("") : '<div class="empty">No alerts match the current filters.</div>';
      document.querySelectorAll("[data-ack]").forEach(b =>
        b.addEventListener("click", async () => {
          await fetch(`/api/alerts/${b.dataset.ack}/ack`, { method: "POST" });
          this.refresh();
        }));
      document.querySelectorAll("[data-res]").forEach(b =>
        b.addEventListener("click", async () => {
          await fetch(`/api/alerts/${b.dataset.res}/resolve`, { method: "POST" });
          this.refresh();
        }));
      document.querySelectorAll("[data-why]").forEach(b =>
        b.addEventListener("click", () => {
          const w = el("why-" + b.dataset.why);
          w.style.display = w.style.display === "none" ? "" : "none";
        }));
    },
  };

  /* ============================ REPORTS ============================ */
  const RTABS = ["availability", "performance", "traffic", "anomalies", "incidents", "predictive"];
  PAGES.reports = {
    async render() {
      page().innerHTML = `
        <div class="card no-print">
          <h3>${ic("doc")} Reports &amp; analytics</h3>
          <div class="sub">Built from the samples currently in the monitoring window. Export the sheet
            as a PDF file, print it, or download the underlying data as CSV.</div>
          <div class="toolbar mt">
            <button class="btn sm" id="rp-pdf">⬇ Export PDF</button>
            <button class="btn ghost sm" id="rp-csv">▦ Export CSV</button>
            <button class="btn ghost sm" id="rp-print">⎙ Print</button>
            <span style="flex:1"></span>
            <div class="seg" id="rp-tabs">
              ${RTABS.map(t => `<button data-t="${t}" class="${S.reportTab === t ? "on" : ""}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("")}
            </div>
          </div>
          <div class="toolbar mt">
            <div class="seg" id="rp-samples">
              ${[20, 40, 60].map(n => `<button data-n="${n}" class="${S.reportSamples === n ? "on" : ""}">${n} samples</button>`).join("")}
            </div>
            <span style="flex:1"></span>
            <span class="sub" id="rp-window" style="font-size:11px"></span>
          </div>
        </div>
        <div class="paper mt" id="rp-paper"></div>`;
      el("rp-pdf").addEventListener("click", () => window.print());
      el("rp-print").addEventListener("click", () => window.print());
      el("rp-csv").addEventListener("click", () => {
        location = `/api/reports.csv?tab=${S.reportTab}&samples=${S.reportSamples}`;
      });
      document.querySelectorAll("#rp-tabs button").forEach(b =>
        b.addEventListener("click", () => {
          S.reportTab = b.dataset.t;
          document.querySelectorAll("#rp-tabs button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelectorAll("#rp-samples button").forEach(b =>
        b.addEventListener("click", () => {
          S.reportSamples = +b.dataset.n;
          document.querySelectorAll("#rp-samples button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      this.refresh();
    },
    async refresh() {
      const d = await api(`/api/reports?tab=${S.reportTab}&samples=${S.reportSamples}`);
      el("rp-window").textContent = `window: ${d.window} · ${d.mode} data`;
      const head = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <div><div style="font-weight:700;font-size:15px">▪ NetVision</div>
            <h2 style="margin-top:8px">${d.tab[0].toUpperCase() + d.tab.slice(1)} report</h2>
            <div class="p-meta">Generated ${d.generated} · window ${d.window}</div></div>
          <div style="text-align:right;font-size:11px;color:#8a6d1d">
            <b>DATA SOURCE: ${MODEI(d.mode).src}</b><br>
            ${d.samples} samples · 1 min interval<br>Operator: ${esc(S.user.username)}@netvision.local</div>
        </div>
        <div class="p-stats">
          <div class="p-stat"><div class="l">DEVICES</div><div class="v">${d.devices}</div></div>
          <div class="p-stat"><div class="l">ONLINE</div><div class="v">${d.online}</div></div>
          <div class="p-stat"><div class="l">AVAILABILITY</div><div class="v">${d.availability}%</div></div>
          <div class="p-stat"><div class="l">HEALTH SCORE</div><div class="v">${d.health}</div></div>
          <div class="p-stat"><div class="l">OPEN ALERTS</div><div class="v">${d.open_alerts}</div></div>
          <div class="p-stat"><div class="l">ANOMALIES</div><div class="v">${d.anomalies}</div></div>
        </div>`;
      let body = "";
      if (d.tab === "availability") {
        const sd = d.status_dist;
        const total = sd.healthy + sd.warning + sd.critical + sd.offline || 1;
        body = `<b>Device status distribution</b>
          <div style="display:flex;gap:40px;align-items:center;margin-top:10px">
            <canvas id="rp-donut" style="width:300px"></canvas>
            <div style="font-size:12.5px;line-height:2.1">
              <span style="color:#2563eb">■</span> Healthy · ${Math.round(sd.healthy / total * 100)}%<br>
              <span style="color:#16a34a">■</span> Warning · ${Math.round(sd.warning / total * 100)}%<br>
              <span style="color:#dc2626">■</span> Critical · ${Math.round(sd.critical / total * 100)}%<br>
              <span style="color:#ea8600">■</span> Offline · ${Math.round(sd.offline / total * 100)}%
            </div></div>`;
      } else if (d.tab === "performance") {
        body = `<b>Average load per device over the window</b><table>
          <tr><th>DEVICE</th><th>CPU %</th><th>MEMORY %</th><th>LATENCY ms</th><th>LOSS %</th></tr>
          ${d.rows.map(r => `<tr><td>${r.name}</td><td>${r.cpu}</td><td>${r.mem}</td><td>${r.lat}</td><td>${r.loss}</td></tr>`).join("")}
          </table>`;
      } else if (d.tab === "traffic") {
        body = `<b>Average and peak throughput per device</b><table>
          <tr><th>DEVICE</th><th>RX AVG Mbps</th><th>TX AVG Mbps</th><th>RX PEAK Mbps</th><th>UTIL AVG %</th></tr>
          ${d.rows.map(r => `<tr><td>${r.name}</td><td>${r.rx}</td><td>${r.tx}</td><td>${r.peak}</td><td>${r.util}</td></tr>`).join("")}
          </table>`;
      } else if (d.tab === "anomalies") {
        body = `<b>Z-score signals against each device's rolling baseline</b><table>
          <tr><th>DEVICE</th><th>METRIC</th><th>OBSERVED</th><th>BASELINE</th><th>DEVIATION</th><th>SEVERITY</th></tr>
          ${d.signals.map(s => `<tr><td>${s.device_name}</td><td>${s.metric}</td><td>${s.observed} ${s.unit}</td>
            <td>${s.expected} ${s.unit}</td><td>${s.z}σ</td><td>${s.severity}</td></tr>`).join("") || '<tr><td colspan="6">No signals in the window.</td></tr>'}
          </table>`;
      } else if (d.tab === "incidents") {
        body = `<b>Correlated incidents (rules R1–R4)</b><table>
          <tr><th>DEVICE</th><th>SIGNALS</th><th>TOP HYPOTHESIS</th><th>RULE</th><th>CONFIDENCE</th></tr>
          ${d.incidents.map(x => `<tr><td>${x.device_name}</td><td>${x.signals}</td>
            <td>${esc(x.proposals[0].title)}</td><td>${x.proposals[0].rule}</td>
            <td>${x.proposals[0].confidence}%</td></tr>`).join("") || '<tr><td colspan="5">No open incidents.</td></tr>'}
          </table>`;
      } else if (d.tab === "predictive") {
        const f = d.forecast;
        body = `<b>Short-horizon forecast (least squares on ${f.samples} samples)</b><table>
          <tr><th>HORIZON</th><th>PROJECTED AGGREGATE RX</th><th>95% BAND</th></tr>
          <tr><td>+10 min</td><td>${fmtMbps(f.projected)}</td><td>± ${Math.round(f.band)} Mbps</td></tr>
          <tr><td>+30 min</td><td>${fmtMbps(f.projected)}</td><td>± ${Math.round(f.band)} Mbps</td></tr>
          </table>
          <p style="font-size:12px;margin-top:10px;color:#5b6b85">Growth rate +${f.growth_mbps_h} Mbps/h ·
            model fit ${f.model_fit}%</p>
          <b style="display:block;margin-top:16px">Device utilization projection</b><table>
          <tr><th>DEVICE</th><th>CURRENT %</th><th>PROJECTED % (+${f.horizon}m)</th><th>ETA TO 85%</th></tr>
          ${f.saturation.map(s => `<tr><td>${s.device_name}</td><td>${s.current}</td>
            <td>${s.projected}</td><td>${s.eta_85 ? "~" + Math.round(s.eta_85) + " min" : "not in horizon"}</td></tr>`).join("")}
          </table>`;
      }
      el("rp-paper").innerHTML = head + body;
      if (d.tab === "availability") {
        const sd = d.status_dist;
        NV.donutLight(el("rp-donut"), [
          { value: sd.healthy, color: "#2563eb" }, { value: sd.warning, color: "#16a34a" },
          { value: sd.critical, color: "#dc2626" }, { value: sd.offline, color: "#ea8600" }]);
      }
    },
  };

  /* ============================ SETTINGS ============================ */
  PAGES.settings = {
    async render() {
      page().innerHTML = `
        <div class="grid" style="grid-template-columns:1fr 1fr">
          <div>
            <div class="card">
              <h3>${ic("pulse")} Data source <span style="margin-left:auto" id="st-mode"></span></h3>
              <div class="sub">The console prefers collected telemetry and only falls back to the demo
                stream when nothing has arrived.</div>
              <div class="grid mt" style="grid-template-columns:1fr 1fr" id="st-source"></div>
              <div class="why-box mt" id="st-note"></div>
            </div>
            <div class="card mt">
              <h3>${ic("server")} Supported monitoring protocols</h3>
              <div class="sub">Configured on the collector, reflected per device</div>
              <div class="mt" style="font-size:12.5px;line-height:1.8">
                <b>SNMP v2c</b><br><span style="color:var(--muted);font-size:12px">Interface counters
                (ifHCInOctets / ifHCOutOctets), CPU and memory OIDs, interface error counters.</span><br><br>
                <b>SNMP v3</b><br><span style="color:var(--muted);font-size:12px">The same OIDs over an
                authenticated, encrypted session — preferred where the device supports it.</span><br><br>
                <b>ICMP / Ping</b><br><span style="color:var(--muted);font-size:12px">Reachability,
                round-trip latency and packet loss per device, and the availability timeline.</span>
              </div>
            </div>
            <div class="card mt">
              <h3>${ic("shield")} Accounts &amp; roles</h3>
              <div class="sub">JWT-issued sessions · admin can acknowledge and resolve, viewer is read-only</div>
              <table class="dtable mt"><thead><tr><th>USERNAME</th><th>ROLE</th></tr></thead>
                <tbody id="st-users"></tbody></table>
            </div>
          </div>
          <div>
            <div class="card">
              <h3>${ic("doc")} Collector payload contract
                <button class="btn ghost sm" style="margin-left:auto" id="st-copy">⧉ Copy</button></h3>
              <div class="sub">What the polling collector should expose for each device, every interval</div>
              <pre class="contract mt" id="st-contract">{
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
}</pre>
              <ol class="steps mt">
                <li>Point the collector at Prometheus (SNMP exporter) — one scrape per device per interval.</li>
                <li>Send the device name exactly as it appears in the inventory, or its management IP —
                  the console matches either.</li>
                <li>Keep SNMP community strings and v3 credentials in the collector only. They are never
                  sent here and never displayed.</li>
              </ol>
            </div>
            <div class="card mt">
              <h3>${ic("gear")} Detector configuration</h3>
              <div class="sub">Active rules used by the anomaly detector and the alert engine</div>
              <table class="dtable mt"><thead><tr><th>RULE</th><th>WARNING</th><th>CRITICAL</th></tr></thead>
                <tbody id="st-rules"></tbody></table>
            </div>
          </div>
        </div>`;
      el("st-copy").addEventListener("click", () => {
        navigator.clipboard.writeText(el("st-contract").textContent);
        el("st-copy").textContent = "✓ Copied";
        setTimeout(() => el("st-copy").textContent = "⧉ Copy", 1500);
      });
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/settings");
      el("st-mode").innerHTML = modePill(d.mode);
      el("st-source").innerHTML = `
        <div class="kpi"><div class="k-label">MODE</div>
          <div class="k-value">${MODEI(d.mode).name}</div></div>
        <div class="kpi"><div class="k-label">LAST COLLECTOR SAMPLE</div>
          <div class="k-value" style="font-size:12px">${d.last_sample}</div></div>
        <div class="kpi"><div class="k-label">SAMPLE INTERVAL</div>
          <div class="k-value" style="font-size:12px">${d.sample_interval}</div></div>
        <div class="kpi"><div class="k-label">DEVICES MONITORED</div>
          <div class="k-value">${d.devices_monitored}</div></div>`;
      el("st-note").textContent = d.mode === "dataset"
        ? "No live collector sample has arrived, so the console replays REAL recorded data: public NAB series (real AWS CloudWatch EC2 CPU utilization and network-in) assigned to the inventory devices with different start offsets. This is recorded data, not live. Not in the dataset, so not shown: " + (d.unavailable || []).join(", ") + ". Network-in keeps its real shape but is scaled linearly so each series' recorded peak equals 600 Mbps (raw EC2 values are only ~0.1 Mbps); utilization is RX as a share of that peak. CPU is unscaled. Live SNMP samples from the GNS3 lab replace it automatically."
        : d.mode === "live"
        ? "Live collector samples are arriving, so the console is showing real telemetry from your SNMP devices (GNS3 lab or physical gear)."
        : "No collector sample has arrived in the last five minutes, so the console is showing a clearly-labelled simulation. The moment real samples arrive, the demo stream stops being displayed.";
      el("st-rules").innerHTML = d.rules.map(r => `
        <tr><td>${r.label}</td><td>${r.warn} ${r.unit}</td><td>${r.crit} ${r.unit}</td></tr>`).join("") +
        `<tr><td>Anomaly deviation</td><td>2.8σ warning</td><td>4.0σ critical</td></tr>`;
      el("st-users").innerHTML = d.users.map(u =>
        `<tr><td>${esc(u.username)}</td><td><span class="pill ${u.role === "admin" ? "info" : "neutral"}">${u.role}</span></td></tr>`).join("");
    },
  };
})();
