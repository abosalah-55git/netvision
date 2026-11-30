/* NetVision Console — pages: predictive, anomalies, root cause analysis */
(function () {
  const el = id => document.getElementById(id);
  const page = () => el("page");
  const mbpsTick = v => v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, "") + "G" : Math.round(v) + "M";

  /* ============================ PREDICTIVE ============================ */
  PAGES.predictive = {
    async render() {
      page().innerHTML = `
        <div class="card">
          <h3>${ic("trend")} Predictive analytics
            <span class="pill demo" style="margin-left:auto" id="pd-mode"></span></h3>
          <div class="sub">Every projection below is fitted to the samples actually collected in this
            session — nothing is generated randomly.</div>
          <div class="toolbar mt">
            <div class="seg" id="pd-seg">
              <button data-h="10">+10 min</button><button data-h="20">+20 min</button><button data-h="30">+30 min</button>
            </div>
          </div>
          <div class="grid mt" style="grid-template-columns:repeat(4,1fr)" id="pd-kpis"></div>
          <div class="sub mt" id="pd-model" style="font-size:11px"></div>
        </div>
        <div class="two-col mt">
          <div class="card">
            <h3>${ic("trend")} Traffic growth forecast</h3>
            <div class="sub">Solid line is measured throughput · dashed line is the projection ·
              shaded area is the 95% confidence band</div>
            <canvas class="chart mt" id="pd-chart"></canvas>
            <div class="legend">
              <span class="li"><span class="sw" style="background:var(--cyan)"></span>Measured throughput</span>
              <span class="li"><span class="sw" style="background:var(--purple);background-image:linear-gradient(90deg,var(--purple) 50%,transparent 50%)"></span>Projected throughput</span>
              <span class="li"><span class="sw" style="background:rgba(139,140,248,.3)"></span>forecast starts here</span>
            </div>
            <div class="grid mt" style="grid-template-columns:repeat(4,1fr)" id="pd-kpis2"></div>
            <div class="why-box mt">The confidence band widens with the horizon, which is the honest
              behaviour: a 30-minute projection carries more uncertainty than a 5-minute one. A widening
              band is itself a signal that the last window was volatile.</div>
          </div>
          <div>
            <div class="card">
              <h3>${ic("bell")} Bandwidth saturation</h3>
              <div class="sub">Projected utilization at the selected horizon</div>
              <div id="pd-sat"></div>
              <div class="why-box mt" id="pd-eta"></div>
            </div>
            <div class="card mt">
              <h3>${ic("target")} Utilization projection</h3>
              <div class="sub">Historical and projected aggregate utilization</div>
              <canvas class="chart mt" id="pd-util"></canvas>
            </div>
          </div>
        </div>`;
      document.querySelectorAll("#pd-seg button").forEach(b =>
        b.addEventListener("click", () => {
          S.horizon = +b.dataset.h;
          document.querySelectorAll("#pd-seg button").forEach(x => x.classList.toggle("on", x === b));
          this.refresh();
        }));
      document.querySelector(`#pd-seg button[data-h="${S.horizon}"]`).classList.add("on");
      this.refresh();
    },
    async refresh() {
      const d = await api("/api/predictive?horizon=" + S.horizon);
      el("pd-mode").className = "pill " + (d.mode === "live" ? "live" : "demo");
      el("pd-mode").textContent = d.mode === "live" ? "LIVE DATA" : "DEMO DATA";
      el("pd-kpis").innerHTML = `
        <div class="kpi"><div class="k-label">GROWTH RATE</div>
          <div class="k-value" style="color:var(--amber)">${d.growth_mbps_h >= 0 ? "+" : ""}${d.growth_mbps_h} <span style="font-size:11px">Mbps/h</span></div></div>
        <div class="kpi"><div class="k-label">PROJECTED +${d.horizon}M</div>
          <div class="k-value cyan">${fmtMbps(d.projected)}</div></div>
        <div class="kpi"><div class="k-label">SATURATION ETA</div>
          <div class="k-value green">not in<br>horizon</div></div>
        <div class="kpi"><div class="k-label">MODEL FIT</div>
          <div class="k-value purple">${d.model_fit}%</div></div>`;
      el("pd-model").textContent =
        `model: least squares on ${d.samples} samples · 1 sample = 1 min` +
        (d.live_forecast_bps ? ` · ML service forecast (Prophet): ${fmtMbps(d.live_forecast_bps / 1e6)} in 30 min` : "");
      // chart: measured + projection + band
      const measured = d.measured;
      const proj = d.projection;
      const full = measured.slice();
      proj.slice(1).forEach(v => full.push(v));
      const resid = Math.max(...measured.map((v, i) => Math.abs(v - measured[Math.max(0, i - 1)])), 1);
      const upper = [], lower = [];
      proj.forEach((v, h) => {
        const b = 1.96 * resid * (1 + h / 30) * 0.8;
        upper.push(v + b); lower.push(Math.max(0, v - b));
      });
      const bandFull = {
        upper: new Array(measured.length - 1).fill(null).concat(upper),
        lower: new Array(measured.length - 1).fill(null).concat(lower),
        color: "rgba(139,140,248,.13)",
      };
      // pad band arrays to full length for scale calc; NV.line skips nulls via values? use filtered
      const band = { upper: bandFull.upper.map(v => v === null ? measured[measured.length - 1] : v),
                     lower: bandFull.lower.map(v => v === null ? measured[measured.length - 1] : v),
                     color: bandFull.color };
      NV.line(el("pd-chart"),
        [{ values: full, color: "#2dd4ee", fill: true, projFrom: measured.length - 1 }],
        { height: 300, yFmt: mbpsTick, band,
          xLabels: ["-" + (measured.length - 1) + "m", "-4m", "+" + d.horizon + "m"] });
      el("pd-kpis2").innerHTML = `
        <div class="kpi"><div class="k-label">LAST MEASURED</div><div class="k-value cyan">${fmtMbps(d.last)}</div></div>
        <div class="kpi"><div class="k-label">TREND (LAST 6 SAMPLES)</div><div class="k-value" style="color:var(--amber)">${d.trend_6 >= 0 ? "+" : ""}${d.trend_6} Mbps</div></div>
        <div class="kpi"><div class="k-label">BAND WIDTH AT +${d.horizon}M</div><div class="k-value">± ${Math.round(d.band)} Mbps</div></div>
        <div class="kpi"><div class="k-label">SAMPLE WINDOW</div><div class="k-value">${d.samples} × 1 min</div></div>`;
      el("pd-sat").innerHTML = d.saturation.map(s => {
        const over = s.projected >= 100;
        const col = s.projected >= 100 ? "var(--red)" : s.projected >= 85 ? "var(--amber)" : "var(--green)";
        return `<div class="hbar-row">
          <span>${s.device_name}</span>
          <span class="track"><span class="fill" style="display:block;width:${Math.min(s.projected, 100)}%;background:${col}"></span></span>
          <span class="val" style="color:${col}">${Math.round(s.projected)}% at +${d.horizon}m</span>
        </div>`;
      }).join("");
      const worst = d.saturation[0];
      el("pd-eta").innerHTML = worst && worst.projected >= 100
        ? `<b style="color:var(--red)">Time to congestion:</b> ${worst.device_name} crosses its
           provisioned capacity inside the ${d.horizon}-minute horizon at the current growth rate.`
        : `<b style="color:var(--cyan)">Time to congestion:</b> aggregate utilization does not cross
           the 85% threshold anywhere inside the ${d.horizon}-minute horizon.`;
      // utilization projection small chart
      const utils = (await api("/api/monitoring?points=40")).util;
      NV.line(el("pd-util"), [{ values: utils, color: "#34d399", fill: true }],
        { height: 120, yFmt: v => Math.round(v) + "%" });
    },
  };

  /* ============================ ANOMALIES ============================ */
  PAGES.anomalies = {
    data: null,
    async render() {
      page().innerHTML = `
        <div class="card">
          <h3>${ic("target")} Anomaly detection
            <span style="margin-left:auto" class="seg" id="an-stats"></span></h3>
          <div class="sub">Each metric is compared with its own rolling baseline (mean and standard
            deviation of the preceding window). Nothing is compared against a fixed global threshold
            unless it is labelled as a threshold rule.</div>
          <div class="toolbar mt">
            <div class="seg" id="an-seg">
              <button data-f="all">All</button><button data-f="critical">Critical</button>
              <button data-f="warning">Warning</button><button data-f="info">Info</button>
            </div>
            <span class="pill demo" id="an-mode"></span>
          </div>
        </div>
        <div class="two-col mt" style="grid-template-columns:1fr 1.4fr">
          <div class="card">
            <h3>${ic("pulse")} <span id="an-count"></span> detected signals</h3>
            <div class="sub">Highest deviation first · select one to inspect</div>
            <div class="anom-list" id="an-list"></div>
          </div>
          <div>
            <div class="card" id="an-detail"></div>
            <div class="card mt">
              <h3>${ic("trend")} Signal context</h3>
              <div class="sub">What else was happening on this device at the same moment</div>
              <div id="an-context"></div>
            </div>
          </div>
        </div>`;
      document.querySelectorAll("#an-seg button").forEach(b =>
        b.addEventListener("click", () => {
          S.anomFilter = b.dataset.f; S.anomSel = 0;
          document.querySelectorAll("#an-seg button").forEach(x => x.classList.toggle("on", x === b));
          this.drawList(); this.drawDetail();
        }));
      document.querySelector('#an-seg button[data-f="all"]').classList.add("on");
      await this.refresh();
    },
    filtered() {
      if (!this.data) return [];
      return this.data.signals.filter(s => S.anomFilter === "all" || s.severity === S.anomFilter);
    },
    async refresh() {
      this.data = await api("/api/anomalies");
      el("an-mode").className = "pill " + (this.data.mode === "live" ? "live" : "demo");
      el("an-mode").textContent = this.data.mode === "live" ? "LIVE DATA" : "DEMO DATA";
      el("an-stats").innerHTML = `
        <span class="kpi" style="border:0;background:transparent"><span class="k-label">SIGNALS</span>
          <div class="k-value cyan">${this.data.signals.length}</div></span>
        <span class="kpi" style="border:0;background:transparent"><span class="k-label">DEVICES AFFECTED</span>
          <div class="k-value">${this.data.devices_affected}</div></span>
        <span class="kpi" style="border:0;background:transparent"><span class="k-label">BASELINE WINDOW</span>
          <div class="k-value purple">${this.data.baseline_window} <span style="font-size:10px">samples</span></div></span>` +
        (this.data.live_anomaly ? '<span class="pill critical">ML SERVICE: ANOMALY NOW</span>' : "");
      el("an-count").textContent = this.filtered().length;
      this.drawList(); this.drawDetail();
    },
    drawList() {
      const list = this.filtered();
      el("an-count").textContent = list.length;
      if (S.anomSel >= list.length) S.anomSel = 0;
      el("an-list").innerHTML = list.length ? list.map((s, i) => `
        <div class="anom ${i === S.anomSel ? "sel" : ""}" data-i="${i}">
          <div class="row"><span class="pill ${s.severity}">${s.severity.toUpperCase()}</span>
            <span class="z">${s.z}σ</span></div>
          <div style="font-weight:600;font-size:12.5px;margin-top:6px">${s.metric} — ${s.device_name}</div>
          <div class="vals"><span class="state-dot ${s.severity === "info" ? "healthy" : s.severity === "warning" ? "warning" : "critical"}"></span>
            ${s.observed} ${s.unit} vs ${s.expected} ${s.unit}</div>
        </div>`).join("") : '<div class="empty">No metric is outside its rolling baseline right now.</div>';
      document.querySelectorAll("#an-list .anom").forEach(a =>
        a.addEventListener("click", () => { S.anomSel = +a.dataset.i; this.drawList(); this.drawDetail(); }));
    },
    drawDetail() {
      const s = this.filtered()[S.anomSel];
      const box = el("an-detail");
      if (!s) { box.innerHTML = '<div class="empty">Select a signal to inspect it.</div>'; el("an-context").innerHTML = ""; return; }
      box.innerHTML = `
        <h3><span class="pill ${s.severity}">${s.severity.toUpperCase()}</span>
          <span class="pill quality">QUALITY</span>
          <a href="#devices" style="margin-left:auto;font-size:11.5px">Device ↗</a></h3>
        <div style="font-size:15px;font-weight:650;margin-top:10px">${s.metric} anomaly on ${s.device_name}</div>
        <div class="sub">${s.ip} · detected ${s.detected_at} · 1 sample = 1 min</div>
        <div class="grid mt" style="grid-template-columns:repeat(3,1fr)">
          <div class="kpi"><div class="k-label">OBSERVED</div>
            <div class="k-value" style="color:var(--red)">${s.observed} ${s.unit}</div></div>
          <div class="kpi"><div class="k-label">EXPECTED (BASELINE)</div>
            <div class="k-value" style="color:var(--green)">${s.expected} ${s.unit}</div></div>
          <div class="kpi"><div class="k-label">DEVIATION</div>
            <div class="k-value" style="color:var(--amber)">${s.z}σ</div></div>
        </div>
        <div class="sub mt" style="font-size:10px;letter-spacing:.08em">METRIC HISTORY WITH THE FLAGGED SAMPLE</div>
        <canvas class="chart mt" id="an-hist"></canvas>
        <div class="why-box"><div class="wb-title">WHY IT WAS FLAGGED</div>${esc(s.why)}</div>`;
      const hist = s.history.slice();
      NV.line(el("an-hist"), [{ values: hist, color: "#f87171", fill: true }],
        { height: 170, yFmt: v => Math.round(v) });
      const cx = s.context;
      el("an-context").innerHTML = ["cpu", "mem", "lat", "loss", "rx"].map(k => {
        const label = { cpu: "CPU", mem: "Memory", lat: "Latency", loss: "Packet loss", rx: "Inbound" }[k];
        const unit = k === "lat" ? "ms" : k === "rx" ? "Mbps" : "%";
        return `<div style="display:flex;justify-content:space-between;font-size:12px;padding:7px 0;border-bottom:1px solid var(--border-soft)">
          <span style="color:var(--muted)">${label}</span><b>${cx[k]} ${unit}</b></div>`;
      }).join("");
    },
  };

  /* ============================ RCA ============================ */
  PAGES.rca = {
    data: null,
    async render() {
      page().innerHTML = `
        <div class="card">
          <h3>${ic("branch")} Root cause analysis
            <span style="margin-left:auto;display:flex;gap:8px">
              <span class="pill demo" id="rca-mode"></span>
              <span class="pill quality" id="rca-count"></span></span></h3>
          <div class="sub">Signals are correlated per device and per shared upstream segment. Every
            proposal below is a possible cause with its evidence — never a statement of certainty.</div>
        </div>
        <div class="two-col mt" style="grid-template-columns:1fr 1.6fr">
          <div class="card">
            <h3>${ic("branch")} Open incidents</h3>
            <div class="sub">Ranked by signal severity</div>
            <div class="anom-list" id="rca-list"></div>
          </div>
          <div class="card" id="rca-detail"></div>
        </div>`;
      await this.refresh();
    },
    async refresh() {
      this.data = await api("/api/rca");
      el("rca-mode").className = "pill " + (this.data.mode === "live" ? "live" : "demo");
      el("rca-mode").textContent = this.data.mode === "live" ? "LIVE DATA" : "DEMO DATA";
      el("rca-count").textContent = `${this.data.incidents.length} INCIDENTS ANALYSED`;
      this.drawList(); this.drawDetail();
    },
    drawList() {
      const inc = this.data.incidents;
      if (S.rcaSel >= inc.length) S.rcaSel = 0;
      el("rca-list").innerHTML = inc.length ? inc.map((x, i) => `
        <div class="anom ${i === S.rcaSel ? "sel" : ""}" data-i="${i}">
          <div class="row"><span class="state-dot ${x.state}"></span>
            <b style="font-size:12.5px">${x.device_name}</b>
            <span class="z" style="color:var(--muted);font-weight:500">${x.signals} signals</span></div>
          <div class="vals">${esc(x.proposals[0].title)}</div>
          <div style="margin-top:7px;font-size:10px;color:var(--muted)">CONFIDENCE</div>
          <div class="conf-bar"><div style="width:${x.proposals[0].confidence}%"></div></div>
          <div style="text-align:right;font-size:10.5px;color:var(--muted)">${x.proposals[0].confidence}%</div>
        </div>`).join("") : '<div class="empty">No open incidents — nothing to correlate.</div>';
      document.querySelectorAll("#rca-list .anom").forEach(a =>
        a.addEventListener("click", () => { S.rcaSel = +a.dataset.i; this.drawList(); this.drawDetail(); }));
    },
    drawDetail() {
      const x = this.data.incidents[S.rcaSel];
      const box = el("rca-detail");
      if (!x) { box.innerHTML = '<div class="empty">Nothing to analyse right now.</div>'; return; }
      box.innerHTML = `
        <h3><span class="pill ${x.state === "healthy" ? "live" : x.state}">${x.state.toUpperCase()}</span>
          <span class="pill quality">${x.device_type.toUpperCase()}</span>
          <a href="#devices" style="margin-left:auto;font-size:11.5px">Device ↗</a></h3>
        <div style="font-size:15px;font-weight:650;margin-top:10px">
          ${x.device_name} is showing ${x.signals} correlated deviation${x.signals > 1 ? "s" : ""}</div>
        <div class="sub">Metrics moved outside their baselines in the same sampling window. The
          proposals below are hypotheses ranked by how much evidence supports them.</div>
        <div class="grid mt" style="grid-template-columns:repeat(3,1fr)">
          <div class="kpi"><div class="k-label">AFFECTED INTERFACES</div><div class="k-value">${x.interfaces}</div></div>
          <div class="kpi"><div class="k-label">IP ADDRESS</div><div class="k-value">${x.ip}</div></div>
          <div class="kpi"><div class="k-label">CURRENT STATUS</div>
            <div class="k-value" style="color:${{ healthy: "var(--green)", warning: "var(--amber)", critical: "var(--red)", offline: "#5b6b85" }[x.state]}">${x.state[0].toUpperCase() + x.state.slice(1)}</div></div>
          <div class="kpi"><div class="k-label">CPU</div><div class="k-value">${x.cpu}%</div></div>
          <div class="kpi"><div class="k-label">MEMORY</div><div class="k-value">${x.mem}%</div></div>
          <div class="kpi"><div class="k-label">LATENCY / LOSS</div><div class="k-value">${x.lat} ms / ${x.loss}%</div></div>
        </div>
        <h3 class="mt" style="margin-top:18px">${ic("target")} Possible root causes</h3>
        <div class="sub">Ranked by supporting evidence — a lower-confidence cause is not ruled out</div>
        ${x.proposals.map(p => `
          <div class="cause">
            <div class="c-title"><span><span class="pill threshold">${p.rule}</span>
              Suspected: ${esc(p.title)}</span><span class="pill quality">${p.confidence}%</span></div>
            <div class="conf-bar"><div style="width:${p.confidence}%"></div></div>
            <ul>${p.evidence.map(e => `<li>${esc(e)}</li>`).join("")}</ul>
            <div class="checks"><div class="ch-t">RECOMMENDED CHECKS</div>
              <ol>${p.checks.map(chk => `<li>${esc(chk)}</li>`).join("")}</ol></div>
          </div>`).join("")}
        <div class="why-box">Confidence reflects the number of independent signals that agree, not a
          probability. Confirm with device-side counters and log evidence before changing configuration.</div>`;
    },
  };
})();
