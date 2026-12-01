"""
NetVision web console - telemetry engine
=========================================
One process-wide engine that produces one sample per device every tick
(1 sample = 1 simulated minute, accelerated so a demo shows hours of
behaviour in minutes).

The console always prefers LIVE collector telemetry: when fresh SNMP
samples arrive from Prometheus (the demo switch today, the GNS3 lab
later), the mapped device switches to live data and the console banner
leaves demo mode. Everything else falls back to the clearly-labelled
simulation.

On top of the samples the engine computes, every tick:
  - threshold alerts (the detector configuration rules from Settings)
  - Z-score rolling-baseline anomaly signals (explainable: every signal
    shows observed vs expected and why it fired)
  - R1-R4 alert correlation into incidents (root-cause hypotheses)
  - short-horizon forecasts (least squares on the recent window, with
    time-to-threshold estimates)
"""

import csv
import math
import os
import random
import threading
import time

TICK_SECONDS = 2.0          # one simulated minute every 2 seconds
MIN_MEASURED = 20           # measured points (of the last 40) needed for a
                            # per-device trend and for the aggregate forecast
WINDOW = 180                # samples kept per device (3 simulated hours)
ANOMALY_Z = 2.8             # warning threshold (Settings: detector config)
ANOMALY_Z_CRIT = 4.0        # critical threshold

# --------------------------------------------------------------------------
# REAL DATASET source: recorded public data (NAB, real AWS CloudWatch series)
# replayed through the same engine. Used when no live collector sample exists.
# --------------------------------------------------------------------------
DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "nab")


def _read_series(fname):
    out = []
    with open(os.path.join(DATA_DIR, fname), newline="") as fh:
        for row in csv.DictReader(fh):
            out.append(float(row["value"]))
    return out


def _load_dataset():
    try:
        files = sorted(os.listdir(DATA_DIR))
        cpu = [_read_series(f) for f in files if f.startswith("ec2_cpu_")]
        net = [_read_series(f) for f in files if f.startswith("ec2_network_in_")]
        if not cpu or not net:
            return None
        return dict(cpu=cpu, net=net, net_peak=[max(n) for n in net])
    except Exception:
        return None


DATASET = None if os.environ.get("NV_SOURCE", "dataset") == "demo" else _load_dataset()
NET_PEAK_MBPS = 600.0
SOURCE = "dataset" if DATASET else "demo"
SOURCE_TYPE = "REAL_DATASET" if SOURCE == "dataset" else "DEMO"
# Health score inputs: (sample field, penalty threshold, weight).
# loss uses threshold 0, so max(0, loss - 0) * 4 == loss * 4 (unchanged math).
HEALTH_RULES = (("cpu", 50, 0.5), ("mem", 60, 0.4), ("lat", 20, 0.35),
                ("loss", 0, 4.0), ("util", 60, 0.25))
# Metrics the recorded dataset does not contain (never invented)
UNAVAIL = {"mem", "lat", "loss", "tx"} if SOURCE == "dataset" else set()

# --------------------------------------------------------------------------
# Fleet inventory (demo lab: head office + branch + data centre)
# --------------------------------------------------------------------------
FLEET = [
    dict(id="core-rtr-01", name="CORE-RTR-01", ip="10.10.0.1", type="Router",
         location="Head Office – Core", protocols=["SNMP v2c", "ICMP / Ping", "NetFlow"],
         uplink=None, rx=1000, cap=2000, util=54.5, cpu=54, mem=53, lat=21),
    dict(id="dist-rtr-02", name="DIST-RTR-02", ip="10.10.0.2", type="Router",
         location="Head Office – Distribution", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="core-rtr-01", rx=432, cap=1000, util=49.5, cpu=43, mem=44, lat=23),
    dict(id="edge-rtr-03", name="EDGE-RTR-03", ip="10.40.0.1", type="Router",
         location="Branch – North", protocols=["SNMP v3", "ICMP / Ping", "NetFlow"],
         uplink="dist-rtr-02", rx=411, cap=600, util=69.8, cpu=77, mem=68, lat=50,
         climb=0.12),
    dict(id="fw-edge-01", name="FW-EDGE-01", ip="10.10.0.254", type="Firewall",
         location="Perimeter", protocols=["SNMP v2c", "Syslog", "ICMP / Ping"],
         uplink="core-rtr-01", rx=617, cap=1000, util=63.0, cpu=63, mem=66, lat=19,
         climb=0.06),
    dict(id="core-sw-01", name="CORE-SW-01", ip="10.10.1.1", type="Switch",
         location="Head Office – Core", protocols=["SNMP v2c", "Syslog", "NetFlow"],
         uplink="core-rtr-01", rx=1290, cap=10000, util=31.0, cpu=36, mem=40, lat=10,
         live=True),   # this device is the one the SNMP collector maps onto
    dict(id="dist-sw-02", name="DIST-SW-02", ip="10.10.1.2", type="Switch",
         location="Head Office – Floor 2", protocols=["SNMP v2c", "Syslog"],
         uplink="core-sw-01", rx=1100, cap=2000, util=52.0, cpu=42, mem=50, lat=17),
    dict(id="access-sw-05", name="ACCESS-SW-05", ip="10.50.0.2", type="Switch",
         location="Lab – Rack B", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="dist-sw-02", rx=215, cap=1000, util=23.0, cpu=22, mem=37, lat=12),
    dict(id="srv-dc-01", name="SRV-DC-01", ip="10.20.0.10", type="Server",
         location="Data Centre – Domain Services", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="core-sw-01", rx=308, cap=1000, util=32.0, cpu=43, mem=70, lat=12),
    dict(id="srv-web-01", name="SRV-WEB-01", ip="10.20.0.20", type="Server",
         location="Data Centre – Web Tier", protocols=["SNMP v2c", "ICMP / Ping", "NetFlow"],
         uplink="core-sw-01", rx=390, cap=1000, util=46.0, cpu=67, mem=63, lat=15,
         climb=0.04),
    dict(id="srv-db-01", name="SRV-DB-01", ip="10.20.0.30", type="Server",
         location="Data Centre – Database Tier", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="core-sw-01", rx=340, cap=1000, util=58.0, cpu=71, mem=78, lat=16,
         climb=0.1),
    dict(id="ap-floor2-01", name="AP-FLOOR2-01", ip="10.50.1.10", type="Access Point",
         location="Head Office – Floor 2", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="dist-sw-02", rx=120, cap=300, util=48.0, cpu=31, mem=42, lat=14,
         climb=0.05),
    dict(id="srv-backup-01", name="SRV-BACKUP-01", ip="10.20.0.40", type="Server",
         location="Data Centre – Backup", protocols=["SNMP v2c", "ICMP / Ping"],
         uplink="core-sw-01", rx=0, cap=1000, util=0, cpu=0, mem=0, lat=0,
         offline=True),
]

LINKS = [
    ("core-rtr-01", "dist-rtr-02"), ("dist-rtr-02", "edge-rtr-03"),
    ("core-rtr-01", "fw-edge-01"), ("core-rtr-01", "core-sw-01"),
    ("core-sw-01", "dist-sw-02"), ("dist-sw-02", "access-sw-05"),
    ("dist-sw-02", "ap-floor2-01"), ("core-sw-01", "srv-dc-01"),
    ("core-sw-01", "srv-web-01"), ("core-sw-01", "srv-db-01"),
    ("core-sw-01", "srv-backup-01"),
]

# Detector configuration (mirrors System Settings page)
RULES = [
    dict(key="utilization", label="Bandwidth utilization", unit="%",
         warn=85.0, crit=95.0, field="util"),
    dict(key="packet_loss", label="Packet loss", unit="%",
         warn=1.5, crit=4.0, field="loss"),
    dict(key="latency", label="Latency", unit="ms",
         warn=65.0, crit=130.0, field="lat"),
    dict(key="cpu", label="CPU utilization", unit="%",
         warn=80.0, crit=92.0, field="cpu"),
    dict(key="memory", label="Memory utilization", unit="%",
         warn=85.0, crit=93.0, field="mem"),
]


def _daily(t):
    """Slow sinusoidal so charts breathe (period ~ 3h of samples)."""
    return 1.0 + 0.08 * math.sin(t / 34.0)


class Device:
    def __init__(self, meta):
        self.meta = meta
        self.id = meta["id"]
        self.samples = []           # list of dicts, oldest first
        self.offline = bool(meta.get("offline")) and SOURCE != "dataset"
        self.rng = random.Random(hash(self.id) & 0xFFFF)

    def _tick_dataset(self, i):
        """Replay real recorded samples. Device k reads CPU series k mod 5 and
        network series k mod 2, each started at a different offset so devices
        do not move in lockstep. Utilization = RX as a share of that series'
        observed peak (scaled to NET_PEAK_MBPS). Memory/latency/loss/TX are not in the dataset: 0.0."""
        k = sum(ord(c) for c in self.id)
        cpus, nets = DATASET["cpu"], DATASET["net"]
        cs = cpus[k % len(cpus)]
        ni = k % len(nets)
        ns = nets[ni]
        ci = (i + k * 397) % len(cs)
        nj = (i + k * 211) % len(ns)
        cpu = cs[ci]
        # real shape, lab-link magnitude: each series is scaled linearly so its
        # recorded peak equals NET_PEAK_MBPS (EC2 NetworkIn is only ~0.1 Mbps)
        frac = ns[nj] / max(DATASET["net_peak"][ni], 1.0)
        rx = frac * NET_PEAK_MBPS
        util = min(100.0, frac * 100.0)
        s = dict(t=i, up=1, cpu=round(cpu, 1), mem=None, lat=None, loss=None,
                 rx=round(rx, 3), tx=None, util=round(util, 1),
                 ts=time.time(), source_type=SOURCE_TYPE, live_fields=[])
        self.samples.append(s)
        self.samples = self.samples[-WINDOW:]
        return s

    def tick(self, i):
        m = self.meta
        if SOURCE == "dataset" and not self.offline:
            return self._tick_dataset(i)
        if self.offline:
            s = dict(t=i, up=0, cpu=None, mem=None, lat=None, loss=None,
                     rx=None, tx=None, util=None,
                     ts=time.time(), source_type=SOURCE_TYPE, live_fields=[])
            self.samples.append(s)
            self.samples = self.samples[-WINDOW:]
            return s

        cyc = i % 50                # scripted anomaly cycle
        r = self.rng
        jitter = lambda base, pct=0.05: base * (1 + r.uniform(-pct, pct))

        util = m["util"] + m.get("climb", 0) * i
        util += 2.5 * math.sin(i / 17 + hash(self.id) % 7) + r.uniform(-1.2, 1.2)
        util = max(2.0, min(96.5, util))

        rx = m["rx"] * _daily(i) * (util / max(m["util"], 1)) ** 0.6
        rx = jitter(rx, 0.06)
        tx = rx * r.uniform(0.5, 0.62)

        cpu = max(3.0, min(99.0, jitter(m["cpu"] + 8 * math.sin(i / 23), 0.06)))
        mem = max(5.0, min(99.0, jitter(m["mem"] + 0.04 * i, 0.03)))
        lat = max(1.0, jitter(m["lat"], 0.08))
        loss = max(0.0, r.uniform(0, 0.25))

        # --- scripted anomaly events (make the demo deterministic) ---
        if self.id == "dist-sw-02" and cyc in (8, 9, 10, 11):
            lat *= 4.0                      # ~69 ms vs ~17 ms baseline
            rx *= 1.35
        if self.id == "core-sw-01" and cyc in (28, 29, 30):
            rx *= 1.16                      # mild, info-level deviation
        if self.id == "core-rtr-01" and cyc in (42, 43, 44):
            mem = min(99.0, mem + 9.5)      # memory step outside baseline
        if self.id == "edge-rtr-03" and i % 150 in (100, 101, 102, 103):
            loss = r.uniform(4.5, 6.0)      # congestion burst with loss
        if self.id == "srv-db-01" and cyc in (20, 21):
            cpu = min(99.0, cpu + 16)

        s = dict(t=i, up=1, cpu=round(cpu, 1), mem=round(mem, 1),
                 lat=round(lat, 1), loss=round(loss, 2),
                 rx=round(rx, 1), tx=round(tx, 1), util=round(util, 1),
                 ts=time.time(), source_type=SOURCE_TYPE, live_fields=[])
        self.samples.append(s)
        self.samples = self.samples[-WINDOW:]
        return s

    @property
    def cur(self):
        return self.samples[-1] if self.samples else None

    def series(self, field, n=None):
        xs = [s[field] for s in self.samples]
        return xs if n is None else xs[-n:]


class Engine:
    def __init__(self):
        self.devices = {m["id"]: Device(m) for m in FLEET}
        self.i = 0
        self.started = time.time()
        self.alerts = []              # dicts
        self._alert_seq = 0
        self._open_by_key = {}        # (device, rule) -> alert
        self.lock = threading.Lock()
        self.live = {"mode": SOURCE, "last_sample": None,
                     "rx_bps": 0.0, "tx_bps": 0.0,
                     "anomaly": 0, "forecast_bps": 0.0}
        # boot history so charts are full on first load
        for k in range(WINDOW - 40):
            self._step()
        self.alerts = []              # ignore boot-time churn
        self._open_by_key = {}

    # ------------------------------------------------------------------ core
    def _step(self):
        i = self.i
        for d in self.devices.values():
            d.tick(i)
        if i > 5:
            self._evaluate_rules()
        self.i += 1

    def run_forever(self):
        while True:
            with self.lock:
                self._step()
            time.sleep(TICK_SECONDS)

    # ---------------------------------------------------------------- alerts
    def _evaluate_rules(self):
        for d in self.devices.values():
            s = d.cur
            if not s:
                continue
            if not s["up"]:
                self._raise(d, dict(key="down", label="Availability",
                                    unit="", warn=0, crit=0), "critical",
                            0, "responding to polls",
                            "Device unreachable — no ICMP reply and SNMP "
                            "timeout on the last 3 polls.")
                continue
            self._clear(d, "down")
            for rule in RULES:
                if rule["field"] in UNAVAIL:
                    continue
                v = s[rule["field"]]
                if v is None:
                    continue
                if v >= rule["crit"]:
                    sev = "critical"
                elif v >= rule["warn"]:
                    sev = "warning"
                else:
                    self._clear(d, rule["key"])
                    continue
                self._raise(d, rule, sev, v,
                            f"< {rule['warn']} {rule['unit']}",
                            f"{rule['label']} is {v}{rule['unit']} — "
                            f"above the {rule['warn']}{rule['unit']} "
                            f"{'warning' if sev == 'warning' else str(rule['crit']) + rule['unit'] + ' critical'} "
                            f"threshold. Sustained values at this level "
                            f"degrade service quality for everything behind "
                            f"this device.")

    def _raise(self, d, rule, sev, observed, expected, why):
        key = (d.id, rule["key"])
        open_alert = self._open_by_key.get(key)
        if open_alert:
            open_alert["observed"] = observed
            open_alert["severity"] = sev
            open_alert["count"] = open_alert.get("count", 1) + 1
            return
        self._alert_seq += 1
        a = dict(id=self._alert_seq, device=d.id, device_name=d.meta["name"],
                 rule=rule["key"], rule_label=rule["label"], kind="threshold",
                 severity=sev, observed=observed, expected=expected, why=why,
                 message=f"{rule['label']} {'critical' if sev == 'critical' else 'high'} on {d.meta['name']}",
                 state="open", opened_sample=self.i, opened_at=time.time(),
                 count=1, ack_by=None)
        self.alerts.append(a)
        self._open_by_key[key] = a

    def _clear(self, d, rule_key):
        key = (d.id, rule_key)
        a = self._open_by_key.pop(key, None)
        if a and a["state"] != "resolved":
            a["state"] = "resolved"
            a["resolved_at"] = time.time()

    # ------------------------------------------------------------- anomalies
    def anomalies(self):
        """Z-score vs rolling baseline (previous 60 samples). Scans the last
        15 samples so a flagged deviation stays inspectable for a while, and
        keeps the strongest deviation per device+metric."""
        signals = []
        for d in self.devices.values():
            if len(d.samples) < 40 or d.offline:
                continue
            for field, label, unit in (("lat", "Latency", "ms"),
                                       ("rx", "Inbound traffic", "Mbps"),
                                       ("cpu", "CPU", "%"),
                                       ("mem", "Memory", "%"),
                                       ("loss", "Packet loss", "%")):
                if field in UNAVAIL:
                    continue
                hist = d.series(field)
                best = None
                start = max(31, len(hist) - 15)
                for idx in range(start, len(hist)):
                    if hist[idx] is None:
                        continue
                    # baseline = only the contiguous run of measured
                    # readings after the last gap (None) in the window
                    base = []
                    for x in hist[max(0, idx - 61):idx][-60:]:
                        if x is None:
                            base = []
                        else:
                            base.append(x)
                    if len(base) < 30:
                        continue
                    mean = sum(base) / len(base)
                    var = sum((x - mean) ** 2 for x in base) / len(base)
                    std = math.sqrt(var)
                    if std < 1e-9:
                        continue
                    z = (hist[idx] - mean) / std
                    if abs(z) >= ANOMALY_Z and (best is None
                                                or abs(z) > abs(best[0])):
                        best = (z, idx, mean)
                if not best:
                    continue
                z, idx, mean = best
                cur = hist[idx]
                sev = "critical" if abs(z) >= ANOMALY_Z_CRIT else (
                    "warning" if abs(z) >= 3.5 else "info")
                sample_i = self.i - (len(hist) - idx)
                signals.append(dict(
                    device=d.id, device_name=d.meta["name"],
                    device_type=d.meta["type"], ip=d.meta["ip"],
                    metric=label, field=field, unit=unit,
                    observed=round(cur, 2), expected=round(mean, 2),
                    z=round(abs(z), 2),
                    direction="above" if z > 0 else "below",
                    severity=sev,
                    detected_at=self._sim_time(sample_i),
                    history=[round(x, 2) if x is not None else None
                             for x in hist[max(0, idx - 39):idx + 1]],
                    context=self._context(d),
                    why=self._why(label, cur, mean, z),
                ))
        signals.sort(key=lambda s: -s["z"])
        return signals

    @staticmethod
    def _why(label, cur, mean, z):
        pct = abs(cur - mean) / max(abs(mean), 1e-9) * 100
        return (f"{label} is {pct:.0f}% {'above' if z > 0 else 'below'} its "
                f"1-hour baseline ({mean:.1f} → {cur:.1f}), a {abs(z):.1f}σ "
                f"deviation. Flagged because the rolling baseline for this "
                f"device stays within roughly ±1σ.")

    def _context(self, d):
        s = d.cur
        return dict(cpu=s["cpu"], mem=s["mem"], lat=s["lat"], loss=s["loss"],
                    rx=s["rx"], tx=s["tx"], util=s["util"])

    # ---------------------------------------------------------- correlation
    def incidents(self):
        """R1-R4 explainable correlation over currently open alerts."""
        open_alerts = [a for a in self.alerts if a["state"] == "open"]
        by_dev = {}
        for a in open_alerts:
            by_dev.setdefault(a["device"], []).append(a)
        out = []
        for dev_id, alerts in by_dev.items():
            d = self.devices[dev_id]
            names = {a["rule"] for a in alerts}
            proposals = []
            if "down" in names and len(alerts) > 1:
                proposals.append(dict(
                    rule="R1", confidence=85,
                    title="Device down — remaining alerts are symptoms",
                    evidence=[f"{len(alerts)} alerts raised on the same device "
                              f"in the same window",
                              "All other metrics stopped reporting when the "
                              "device went unreachable"],
                    checks=["Check power and physical links on the device",
                            "Console in and check for a crashed process",
                            "Verify the management VLAN is up on the uplink "
                            "switch"]))
            elif len(alerts) >= 3:
                proposals.append(dict(
                    rule="R2", confidence=70,
                    title="Device resource strain — multiple metrics breached "
                          "together",
                    evidence=[f"{len(alerts)} threshold alerts on one device: "
                              + ", ".join(sorted(names)),
                              "Breaches started within the same sampling window"],
                    checks=["Check interface error counters for CRC / input "
                            "errors",
                            "Verify duplex and speed negotiation on the "
                            "physical pair",
                            "Run a path trace to isolate the hop adding "
                            "latency",
                            "Check the upstream provider for reported "
                            "incidents"]))
            up_id = d.meta.get("uplink")
            if up_id and up_id in by_dev and "down" not in names:
                proposals.append(dict(
                    rule="R3", confidence=55,
                    title=f"Upstream cause — {self.devices[up_id].meta['name']} "
                          "is alerting too",
                    evidence=[f"Uplink device {self.devices[up_id].meta['name']} "
                              f"has {len(by_dev[up_id])} open alert(s) in the "
                              "same window",
                              "This device sits behind it on the topology"],
                    checks=["Inspect the uplink interface counters on both "
                            "ends",
                            "Compare alert start times — upstream first "
                            "points to a shared segment"]))
            flapping = [a for a in alerts if a.get("count", 1) >= 3]
            if flapping:
                proposals.append(dict(
                    rule="R4", confidence=60,
                    title="Flapping condition — the same rule keeps refiring",
                    evidence=[f"{len(flapping)} rule(s) re-triggered 3+ times: "
                              + ", ".join(a["rule_label"] for a in flapping)],
                    checks=["Look for an unstable link or negotiating optics",
                            "Check for a load balancer cycling traffic "
                            "between paths"]))
            if not proposals:
                proposals.append(dict(
                    rule="—", confidence=30,
                    title="Isolated deviation — insufficient evidence for a "
                          "definitive cause",
                    evidence=["Only one metric deviated beyond its baseline",
                              "No correlated signal on adjacent devices"],
                    checks=["Check interface error counters for CRC / input "
                            "errors",
                            "Verify duplex and speed negotiation on the "
                            "physical pair",
                            "Run a path trace to isolate the hop adding "
                            "latency",
                            "Check the upstream provider for reported "
                            "incidents"]))
            s = d.cur or {}
            out.append(dict(
                device=dev_id, device_name=d.meta["name"],
                device_type=d.meta["type"], ip=d.meta["ip"],
                state=self.device_state(d),
                interfaces="Gi0/0, Gi0/1" if d.meta["type"] in ("Router", "Switch")
                else "eth0, eth1",
                signals=len(alerts),
                cpu=s.get("cpu", 0), mem=s.get("mem", 0),
                lat=s.get("lat", 0), loss=s.get("loss", 0),
                proposals=sorted(proposals, key=lambda p: -p["confidence"]),
            ))
        out.sort(key=lambda x: -x["signals"])
        return out

    # -------------------------------------------------------------- forecast
    def forecast(self, horizon=30):
        """Least-squares on the last 40 aggregate samples + per-device
        utilization projection with time-to-threshold."""
        agg = self.agg_series("rx", 40)
        n = len(agg)
        pts = [(i, v) for i, v in enumerate(agg) if v is not None]
        # enough evidence = MIN_MEASURED measured points AND a measured
        # latest point; otherwise no forecast is produced (None, never 0)
        enough = bool(agg) and len(pts) >= MIN_MEASURED and agg[-1] is not None
        if enough:
            slope, intercept, r2, resid = _linfit(
                [i for i, _ in pts], [v for _, v in pts])
        else:
            slope = intercept = r2 = resid = 0.0   # not used, not returned
        last = pts[-1][1] if pts else None
        projections = []
        for h in (10, 20, 30):
            y = slope * (n - 1 + h) + intercept
            band = 1.96 * resid * (1 + h / 30.0)
            projections.append(dict(horizon=h, value=max(0.0, round(y, 1)),
                                    band=round(band, 1)))
        growth = slope * 60.0     # samples are minutes
        sat = []
        for d in self.devices.values():
            if d.offline or len(d.samples) < 40:
                continue
            us = d.series("util", 40)
            upts = [(i, v) for i, v in enumerate(us) if v is not None]
            if us[-1] is None or len(upts) < MIN_MEASURED:
                continue
            s2, b2, _, _ = _linfit([i for i, _ in upts],
                                   [v for _, v in upts])
            cur = us[-1]
            proj = cur + s2 * horizon
            t85 = None
            if s2 > 1e-6 and cur < 85:
                t85 = (85 - cur) / s2
            sat.append(dict(device=d.id, device_name=d.meta["name"],
                            current=round(cur, 1),
                            projected=round(proj, 1),
                            slope=round(s2, 3),
                            eta_85=round(t85, 1) if t85 else None))
        sat.sort(key=lambda x: -x["projected"])
        sel = next((p for p in projections if p["horizon"] == horizon),
                   projections[-1])
        # full series for the chart: measured + projected path
        measured = self.agg_series("rx", 40)
        proj_line = []
        for h in range(0, horizon + 1):
            proj_line.append(round(slope * (n - 1 + h) + intercept, 1))
        if not enough:
            return dict(
                status="insufficient_data", min_points=MIN_MEASURED,
                horizon=horizon, growth_mbps_h=None, projected=None,
                band=None, model_fit=None, samples=len(pts),
                last=round(last, 1) if last is not None else None,
                trend_6=None, measured=measured, projection=[],
                saturation=sat[:6], aggregate_eta_85=None)
        return dict(
            status="ok", min_points=MIN_MEASURED,
            horizon=horizon,
            growth_mbps_h=round(growth, 1),
            projected=sel["value"], band=sel["band"],
            model_fit=round(max(0.0, min(1.0, r2)) * 100),
            samples=len(pts), last=round(last, 1),
            trend_6=round(slope * 6, 1),
            measured=measured, projection=proj_line,
            saturation=sat[:6],
            aggregate_eta_85=None,
        )

    # -------------------------------------------------------------- helpers
    def agg_series(self, field, n=None):
        """Aggregate across online devices (Mbps)."""
        online = [d for d in self.devices.values() if not d.offline]
        if not online:
            return []
        m = min(len(d.samples) for d in online)
        if n:
            m = min(m, n)
        out = []
        for k in range(-m, 0):
            vals = [d.samples[k][field] for d in online
                    if d.samples[k][field] is not None]
            out.append(round(sum(vals), 1) if vals else None)
        return out

    def device_state(self, d):
        s = d.cur
        if not s or not s["up"]:
            return "offline"
        worst = "healthy"
        for a in self.alerts:
            if a["device"] == d.id and a["state"] == "open":
                if a["severity"] == "critical":
                    return "critical"
                worst = "warning"
        return worst

    @staticmethod
    def _health_penalties(s):
        return [max(0, s[f] - thr) * w
                for f, thr, w in HEALTH_RULES if s[f] is not None]

    def health(self):
        online = [d for d in self.devices.values() if not d.offline and d.cur]
        if not online:
            return None
        scores = []
        for d in online:
            parts = self._health_penalties(d.cur)
            if not parts:
                continue
            scores.append(max(5.0, 100.0 - sum(parts)))
        if not scores:
            return None
        return round(sum(scores) / len(scores))

    def _sim_time(self, sample_i):
        """Simulated clock: samples are minutes ending now."""
        return time.strftime("%-I:%M:%S %p",
                             time.localtime(time.time()
                                            - (self.i - sample_i) * 60))

    def overview(self):
        devs = list(self.devices.values())
        online = [d for d in devs if d.cur and d.cur["up"]]
        open_alerts = [a for a in self.alerts if a["state"] == "open"]
        crit = len([a for a in open_alerts if a["severity"] == "critical"])
        warn = len([a for a in open_alerts if a["severity"] == "warning"])
        rx_vals = [d.cur["rx"] for d in online if d.cur["rx"] is not None]
        tx_vals = [d.cur["tx"] for d in online if d.cur["tx"] is not None]
        rx = sum(rx_vals) if rx_vals else None
        tx = sum(tx_vals) if tx_vals else None
        window_up = sum(1 for d in devs for s in d.samples[-60:] if s["up"])
        window_total = sum(len(d.samples[-60:]) for d in devs) or 1
        per_dev_health = []
        for d in online:
            parts = self._health_penalties(d.cur)
            score = round(max(5, 100 - sum(parts))) if parts else None
            per_dev_health.append(dict(name=d.meta["name"], score=score,
                                       partial=len(parts)
                                       < len(HEALTH_RULES)))
        per_dev_health.sort(key=lambda x: (x["score"] is None,
                                           -(x["score"] or 0)))
        return dict(
            mode=self.live["mode"],
            updated=time.strftime("%-I:%M:%S %p"),
            total=len(devs), online=len(online),
            offline=len(devs) - len(online),
            interfaces=sum(3 for _ in online) + 9,
            availability=round(window_up / window_total * 100, 2),
            alerts_open=len(open_alerts), alerts_crit=crit, alerts_warn=warn,
            rx_gbps=round(rx / 1000, 2) if rx is not None else None,
            tx_gbps=round(tx / 1000, 2) if tx is not None else None,
            utilization=_avg(online, "util", 1),
            health=self.health(),
            top_devices=per_dev_health[:4],
            cpu_avg=_avg(online, "cpu"),
            lat_avg=_avg(online, "lat"),
            traffic_rx=self.agg_series("rx", 60),
            traffic_tx=self.agg_series("tx", 60),
            alerts=[a for a in self.alerts if a["state"] == "open"][-5:][::-1],
        )


def _avg(devices, field, ndigits=None):
    vals = [d.cur[field] for d in devices if d.cur[field] is not None]
    if not vals:
        return None
    avg = sum(vals) / len(vals)
    return round(avg, ndigits) if ndigits is not None else round(avg)


def _linfit(xs, ys):
    n = len(xs)
    if n < 2:
        return 0.0, ys[0] if ys else 0.0, 0.0, 0.0
    mx = sum(xs) / n
    my = sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    slope = sxy / sxx if sxx else 0.0
    intercept = my - slope * mx
    ss_tot = sum((y - my) ** 2 for y in ys)
    ss_res = sum((y - (slope * x + intercept)) ** 2 for x, y in zip(xs, ys))
    r2 = 1 - ss_res / ss_tot if ss_tot else 0.0
    resid = math.sqrt(ss_res / n)
    return slope, intercept, r2, resid
